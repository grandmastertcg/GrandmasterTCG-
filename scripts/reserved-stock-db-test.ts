import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new (options?: { extensions?: Record<string, unknown> }) => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const seller = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const buyer = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const other = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const third = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const listing = "11111111-1111-4111-8111-111111111111";
const secondListing = "11111111-1111-4111-8111-111111111112";
const first = "22222222-2222-4222-8222-222222222222";
const second = "33333333-3333-4333-8333-333333333333";
const thirdOffer = "44444444-4444-4444-8444-444444444444";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function main() {
  const { pgcrypto } = require("C:/Users/james/AppData/Local/Temp/gm-pglite/node_modules/@electric-sql/pglite/dist/contrib/pgcrypto.cjs") as { pgcrypto: unknown };
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create extension if not exists pgcrypto;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create table public.products (
      id uuid primary key,
      seller_id uuid,
      name text not null default 'Card',
      game text not null default 'Pokemon',
      set_name text,
      card_number text,
      rarity text,
      condition text not null default 'Near Mint (NM)',
      grader text,
      grade text,
      cert_number text,
      price_pence integer not null,
      image_url text,
      back_image_url text,
      stock integer not null,
      description text,
      seller_name text,
      seller_business boolean,
      language text,
      postage_size text,
      bundle_size integer,
      catalogue_id uuid,
      active boolean not null default true,
      paused boolean not null default false,
      created_at timestamptz not null default now()
    );
    create table public.catalogue_cards (
      id uuid primary key,
      slug text,
      name text,
      set_name text,
      card_number text,
      set_code text,
      rarity text,
      finish text,
      edition text,
      product_type text,
      language text,
      image_url text
    );
    alter table public.products enable row level security;
    grant select, insert, update on public.products to service_role;
    create schema if not exists extensions;
    create or replace function extensions.similarity(text, text) returns real language sql as $$ select 0::real $$;
  `);
  await db.exec(readFileSync(`${root}/supabase/seller-tools.sql`, "utf8"));
  const searchSql = readFileSync(`${root}/supabase/seller-tools-search.sql`, "utf8").replace(/do \$extension\$[\s\S]*?\$extension\$;/, "");
  await db.exec(searchSql);
  await db.exec(readFileSync(`${root}/supabase/offers.sql`, "utf8"));
  await db.exec(readFileSync(`${root}/supabase/market-available-stock.sql`, "utf8"));
  await db.exec(`
    insert into public.products (id, seller_id, name, set_name, price_pence, stock, language)
    values
      ('${listing}', '${seller}', 'Yanma', 'Destined Rivals', 99, 3, 'English'),
      ('${secondListing}', '${seller}', 'Numel', 'Ascended Heroes', 99, 1, 'English');
    insert into public.listing_offer_settings (listing_id, seller_id, enabled, minimum_pence, auto_accept_pence, expiry_hours)
      values
        ('${listing}', '${seller}', true, 50, 80, 48),
        ('${secondListing}', '${seller}', true, 50, 80, 48);
    insert into public.offers (id, listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn)
      values
        ('${first}', '${listing}', '${seller}', '${buyer}', 'pending', 90, 99, now() + interval '2 days', 'seller'),
        ('${second}', '${listing}', '${seller}', '${other}', 'pending', 80, 99, now() + interval '2 days', 'seller'),
        ('${thirdOffer}', '${listing}', '${seller}', '${third}', 'pending', 70, 99, now() + interval '2 days', 'seller');
  `);

  const before = await db.query<{ stock: number }>(`select public.market_available_stock('${listing}', stock) as stock from public.products where id = '${listing}'`);
  assert(Number(before.rows[0].stock) === 3, "A pending offer does not reduce the copies a buyer can see.");
  const accepted = await db.query<{ offer_try_accept: string }>(`
    select public.offer_try_accept('${first}', 48) as offer_try_accept
  `);
  const also = await db.query<{ offer_try_accept: string }>(`select public.offer_try_accept('${second}', 48) as offer_try_accept`);
  assert(accepted.rows[0].offer_try_accept === "accepted" && also.rows[0].offer_try_accept === "accepted", "Two of the three copies can be reserved.");
  const held = await db.query<{ stock: number }>(`select public.market_available_stock('${listing}', stock) as stock from public.products where id = '${listing}'`);
  assert(Number(held.rows[0].stock) === 1, "Two reservations leave one copy on the market.");

  const searched = await db.query<{ market_search: { totalListings: number; groups: { stock: number; listings: number; product: { name: string } }[] } }>(
    `select public.market_search('{}'::jsonb) as market_search`
  );
  const groups = searched.rows[0].market_search.groups;
  const yanma = groups.find((group) => group.product.name === "Yanma");
  assert(Number(searched.rows[0].market_search.totalListings) === 2 && yanma?.stock === 1 && yanma.listings === 1, "Search shows the free Yanma copy and the separate listing.");

  const freeBuyer = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${listing}', 1, null) as take_listing_stock`);
  assert(freeBuyer.rows[0].take_listing_stock, "A buyer can purchase the one copy that is not reserved.");
  const blocked = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${listing}', 1, null) as take_listing_stock`);
  assert(!blocked.rows[0].take_listing_stock, "Another buyer cannot take a copy that is still reserved.");
  const payer = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${listing}', 1, '${first}') as take_listing_stock`);
  assert(payer.rows[0].take_listing_stock, "The buyer holding the accepted offer can purchase that copy.");
  await db.exec(`update public.offers set status = 'paid' where id = '${first}'`);
  const secondPayer = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${listing}', 1, '${second}') as take_listing_stock`);
  assert(secondPayer.rows[0].take_listing_stock, "The second reserved buyer can purchase their own copy.");
  await db.exec(`update public.offers set status = 'paid' where id = '${second}'`);
  const lastCopy = await db.query<{ stock: number }>(`select public.market_available_stock('${listing}', stock) as stock from public.products where id = '${listing}'`);
  assert(Number(lastCopy.rows[0].stock) === 0, "No copy remains after the free copy and both reserved copies are purchased.");

  await db.exec(`
    update public.products set stock = 1 where id = '${secondListing}';
    insert into public.offers (id, listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn)
      values ('55555555-5555-4555-8555-555555555555', '${secondListing}', '${seller}', '${buyer}', 'accepted', 90, 99, now() + interval '1 day', 'none');
  `);
  const begun = await db.query<{ offer_begin_payment: string }>(`select public.offer_begin_payment('55555555-5555-4555-8555-555555555555', '${buyer}') as offer_begin_payment`);
  assert(begun.rows[0].offer_begin_payment === "ready", "The reserved buyer can start payment.");
  await db.exec(`select public.offer_release_payment('55555555-5555-4555-8555-555555555555')`);
  const afterFailure = await db.query<{ stock: number }>(`select public.market_available_stock('${secondListing}', stock) as stock from public.products where id = '${secondListing}'`);
  const stranger = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${secondListing}', 1, null) as take_listing_stock`);
  assert(Number(afterFailure.rows[0].stock) === 0 && stranger.rows[0].take_listing_stock === false, "A failed payment releases the checkout, and the accepted offer still holds the copy.");
  await db.exec(`update public.products set stock = 1 where id = '${secondListing}'`);
  const reservedBuyer = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${secondListing}', 1, '55555555-5555-4555-8555-555555555555') as take_listing_stock`);
  assert(reservedBuyer.rows[0].take_listing_stock, "The reserved buyer can pay after the failed checkout is released.");
  await db.exec(`update public.products set stock = 1 where id = '${secondListing}'`);
  await db.exec(`
    update public.offers set expires_at = now() - interval '1 minute' where id = '55555555-5555-4555-8555-555555555555';
    update public.offer_checkouts set released_at = null, hold_until = now() + interval '30 minutes', session_id = 'cs_test_delayed' where offer_id = '55555555-5555-4555-8555-555555555555';
  `);
  const delayed = await db.query<{ stock: number; take_listing_stock: boolean }>(`
    select public.market_available_stock('${secondListing}', stock) as stock,
           public.take_listing_stock('${secondListing}', 1, null) as take_listing_stock
    from public.products where id = '${secondListing}'
  `);
  assert(Number(delayed.rows[0].stock) === 0 && delayed.rows[0].take_listing_stock === false, "A delayed webhook keeps the checkout hold after the offer deadline.");
  await db.exec(`update public.products set stock = 1 where id = '${secondListing}'`);
  const delayedBuyer = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${secondListing}', 1, '55555555-5555-4555-8555-555555555555') as take_listing_stock`);
  assert(delayedBuyer.rows[0].take_listing_stock, "The buyer whose checkout is still open can complete that payment.");
  await db.exec(`
    update public.products set stock = 2 where id = '${secondListing}';
    update public.offers set status = 'expired', expires_at = now() - interval '1 minute' where id = '55555555-5555-4555-8555-555555555555';
    update public.offer_checkouts set released_at = now(), hold_until = now() where offer_id = '55555555-5555-4555-8555-555555555555';
  `);
  const expired = await db.query<{ stock: number; take_listing_stock: boolean }>(`
    select public.market_available_stock('${secondListing}', stock) as stock,
           public.take_listing_stock('${secondListing}', 1, null) as take_listing_stock
    from public.products where id = '${secondListing}'
  `);
  assert(Number(expired.rows[0].stock) === 2 && expired.rows[0].take_listing_stock, "An expired reservation puts the copies back on sale.");

  const releaseListing = "11111111-1111-4111-8111-111111111113";
  const expiredOffer = "66666666-6666-4666-8666-666666666661";
  const paidOffer = "66666666-6666-4666-8666-666666666662";
  await db.exec(`
    create table public.orders (
      id uuid primary key,
      status text not null,
      paid_at timestamptz,
      stripe_session_id text
    );
    insert into public.products (id, seller_id, name, price_pence, stock, language)
      values ('${releaseListing}', '${seller}', 'Release', 99, 1, 'English');
    insert into public.offers (id, listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn)
      values
        ('${expiredOffer}', '${releaseListing}', '${seller}', '${buyer}', 'accepted', 90, 99, now() - interval '1 minute', 'none'),
        ('${paidOffer}', '${releaseListing}', '${seller}', '${other}', 'paid', 90, 99, now() - interval '1 minute', 'none');
    insert into public.offer_checkouts (offer_id, session_id, hold_until)
      values
        ('${expiredOffer}', 'cs_expired', now() + interval '30 minutes'),
        ('${paidOffer}', 'cs_paid_late', now() + interval '30 minutes');
    insert into public.orders (id, status, paid_at, stripe_session_id)
      values
        ('77777777-7777-4777-8777-777777777771', 'pending', null, 'cs_expired'),
        ('77777777-7777-4777-8777-777777777772', 'paid', '2026-12-06 15:04:05+00', 'cs_paid_late');
  `);
  const heldCopy = await db.query<{ stock: number; stored: number }>(`
    select public.market_available_stock('${releaseListing}', stock) as stock, stock as stored
    from public.products where id = '${releaseListing}'
  `);
  assert(Number(heldCopy.rows[0].stock) === 0 && Number(heldCopy.rows[0].stored) === 1, "An open checkout hold keeps the copy reserved without reducing stored stock.");
  await db.exec(`select public.offer_release_session('cs_expired')`);
  await db.exec(`select public.offer_release_session('cs_paid_late')`);
  const released = await db.query<{ available: number; stored: number; offer_status: string; order_status: string; paid_at: string | null }>(`
    select public.market_available_stock(p.id, p.stock) as available,
           p.stock as stored,
           o.status as offer_status,
           ord.status as order_status,
           ord.paid_at::text as paid_at
    from public.products p
    join public.offers o on o.listing_id = p.id and o.id = '${expiredOffer}'
    join public.orders ord on ord.stripe_session_id = 'cs_expired'
    where p.id = '${releaseListing}'
  `);
  assert(Number(released.rows[0].available) === 1 && Number(released.rows[0].stored) === 1, "An expired checkout releases the reservation and leaves the stored stock unchanged.");
  assert(released.rows[0].offer_status === "accepted" && released.rows[0].order_status === "pending" && released.rows[0].paid_at == null, "An expired checkout does not cancel the pending order or mark it paid.");
  const late = await db.query<{ offer_status: string; order_status: string; paid_at: string; released_at: string | null; stored: number }>(`
    select o.status as offer_status,
           ord.status as order_status,
           ord.paid_at::text as paid_at,
           c.released_at::text as released_at,
           p.stock as stored
    from public.offers o
    join public.offer_checkouts c on c.offer_id = o.id
    join public.orders ord on ord.stripe_session_id = c.session_id
    join public.products p on p.id = o.listing_id
    where o.id = '${paidOffer}'
  `);
  assert(late.rows[0].offer_status === "paid" && late.rows[0].order_status === "paid" && late.rows[0].paid_at.startsWith("2026-12-06") && late.rows[0].released_at == null && Number(late.rows[0].stored) === 1, "A late expiry does not release a paid checkout or change its payment time.");

  const rights = await db.query<{ prosecdef: boolean; anon: boolean; authenticated: boolean; service_role: boolean }>(`
    select p.prosecdef,
      has_function_privilege('anon', 'public.market_available_stock(uuid, integer)', 'execute') as anon,
      has_function_privilege('authenticated', 'public.market_available_stock(uuid, integer)', 'execute') as authenticated,
      has_function_privilege('service_role', 'public.market_available_stock(uuid, integer)', 'execute') as service_role
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'market_available_stock'
  `);
  assert(rights.rows[0].prosecdef === false, "The helper does not run as security definer.");
  assert(rights.rows[0].anon === false && rights.rows[0].authenticated === false && rights.rows[0].service_role === true, "Only the server role can execute the helper.");

  const live = readFileSync(`${root}/supabase/seller-tools-search.sql`, "utf8");
  const forward = readFileSync(`${root}/supabase/market-available-stock.sql`, "utf8");
  const rollback = readFileSync(`${root}/supabase/market-available-stock-rollback.sql`, "utf8");
  assert(!live.includes("market_available_stock"), "The already-applied search file stays unchanged until this SQL is approved.");
  assert(forward.includes("market_available_stock") && rollback.includes("drop function if exists public.market_available_stock"), "The forward SQL and the rollback are both present.");
  await db.close();
  console.log("Reserved stock checks passed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
