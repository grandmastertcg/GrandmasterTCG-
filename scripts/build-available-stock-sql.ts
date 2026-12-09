import { readFileSync, writeFileSync } from "fs";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const source = readFileSync(`${root}/supabase/seller-tools-search.sql`, "utf8");
const names = ["market_search", "market_text_ids", "market_offer", "market_facets", "market_rails"];

function extract(name: string) {
  const marker = `create or replace function public.${name}`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Missing ${name}`);
  const nextFunction = source.indexOf("\ncreate or replace function ", start + marker.length);
  const revoke = source.indexOf("\nrevoke all on function", start + marker.length);
  const next = nextFunction > 0 ? nextFunction : revoke;
  if (next < 0) throw new Error(`No end for ${name}`);
  return source.slice(start, next).trim();
}

function buyerStock(sql: string) {
  return sql
    .replace(
      "join public.products p on p.id = wanted.id and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id)\n",
      "join public.products p on p.id = wanted.id and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and public.market_available_stock(p.id, p.stock) > 0\n"
    )
    .replaceAll("p.price_pence, p.stock,", "p.price_pence, public.market_available_stock(p.id, p.stock) as stock,")
    .replace(/p\.price_pence,\r?\n(\s*)p\.stock,/g, "p.price_pence,\n$1public.market_available_stock(p.id, p.stock) as stock,")
    .replaceAll("and p.stock > 0", "and public.market_available_stock(p.id, p.stock) > 0")
    .replaceAll("and stock > 0", "and public.market_available_stock(id, stock) > 0")
    .replaceAll("'stock', p.stock,", "'stock', public.market_available_stock(p.id, p.stock),");
}

const original = names.map(extract);
const patched = original.map((sql, index) => {
  const next = buyerStock(sql);
  if (names[index] !== "market_search") return next;
  return next
    .replace(
      "  with filtered as materialized (\n    select\n      p.id,\n      p.price_pence,\n      public.market_available_stock(p.id, p.stock) as stock,",
      "  with hold_counts as materialized (\n    select * from public.market_hold_counts()\n  ),\n  filtered as materialized (\n    select\n      p.id,\n      p.price_pence,\n      greatest(0, p.stock - coalesce(h.holds, 0)) as stock,"
    )
    .replace(
      "    from public.products p\n    left join public.catalogue_cards c on c.id = p.catalogue_id\n    where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id)\n      and public.market_available_stock(p.id, p.stock) > 0",
      "    from public.products p\n    left join public.catalogue_cards c on c.id = p.catalogue_id\n    left join hold_counts h on h.listing_id = p.id\n    where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id)\n      and greatest(0, p.stock - coalesce(h.holds, 0)) > 0"
    );
});
const stripped = patched.join("\n")
  .replace(/public\.market_available_stock\((?:p\.)?id, (?:p\.)?stock\)/g, "")
  .replace(/greatest\(0, p\.stock - coalesce\(h\.holds, 0\)\)/g, "");
if (/\bp\.stock\b|\bstock > 0\b/.test(stripped)) {
  throw new Error("A buyer-facing stock read was not rewritten.");
}
if (!patched[0].includes("hold_counts as materialized")) {
  throw new Error("The market page scan does not use the shared hold count.");
}
if (!patched.join("\n").includes("market_available_stock(p.id, p.stock) as stock")) {
  throw new Error("Grouped stock was not rewritten.");
}

const helper = `create or replace function public.market_hold_counts()
returns table(listing_id uuid, holds integer)
language sql
stable
security invoker
set search_path = public
as $$
  select o.listing_id, count(*)::integer
  from public.offers o
  where public.offer_is_reserved(o.id)
  group by o.listing_id;
$$;

create or replace function public.market_available_stock(p_listing uuid, p_stock integer)
returns integer
language sql
stable
security invoker
set search_path = public
as $$
  select greatest(0, coalesce(p_stock, 0) - coalesce(public.offer_reserved_count(p_listing, null), 0));
$$;

revoke all on function public.market_hold_counts() from public, anon, authenticated;
revoke all on function public.market_available_stock(uuid, integer) from public, anon, authenticated;
grant execute on function public.market_hold_counts() to service_role;
grant execute on function public.market_available_stock(uuid, integer) to service_role;`;

const forward = `-- Not applied to production.
-- Shows buyers the copies that are not held by an accepted offer.
-- Stored stock is unchanged. Seller inventory still reads products.stock.
-- The reserved buyer still pays through take_listing_stock, which ignores that buyer's own offer.
-- The market page joins one hold count for the whole search. A per-listing call stays on the offers in that page.
-- security invoker is enough. market_search is already invoker and only service_role can execute it.
-- service_role can read offers. security definer would keep that access even if execute were later granted to a public role.
-- Apply once, after supabase/offers.sql and supabase/seller-tools-search.sql, as one transaction.
-- Do not run this until it is approved.

begin;

do $guard$
begin
  if to_regprocedure('public.offer_reserved_count(uuid, uuid)') is null
     or to_regprocedure('public.market_search(jsonb)') is null then
    raise exception 'Apply offers and the current market search before this file.';
  end if;
end
$guard$;

${helper}

${patched.join("\n\n")}

commit;
`;

const rollback = `-- Not applied to production.
-- Restores the buyer-facing stock reads from supabase/seller-tools-search.sql and drops the helper.
-- Run this only to undo supabase/market-available-stock.sql. It does not change listings, offers, prices, or payouts.
-- Deploy the previous application first if that application expects stored stock from search.

begin;

${original.join("\n\n")}

drop function if exists public.market_available_stock(uuid, integer);
drop function if exists public.market_hold_counts();

commit;
`;

writeFileSync(`${root}/supabase/market-available-stock.sql`, forward);
writeFileSync(`${root}/supabase/market-available-stock-rollback.sql`, rollback);
console.log(`available stock sql ready functions=${names.length}`);
