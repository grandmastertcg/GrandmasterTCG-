import { readFileSync, writeFileSync } from "fs";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const src = readFileSync(`${root}/supabase/market-search.sql`, "utf8");
const functions = src
  .replace(/drop index[\s\S]*?;\r?\n/g, "")
  .replace(/create index[\s\S]*?;\r?\n/g, "");
const offered = functions
  .replace(/p\.active = true/g, "p.active = true and public.listing_offered(p.active, p.paused, p.seller_id)")
  .replace(/active = true and stock > 0/g, "active = true and stock > 0 and public.listing_offered(active, paused, seller_id)");
const header = `-- Search visibility for paused listings and shops on vacation.
-- Run once, after supabase/seller-tools.sql, as one transaction.
-- This replaces the search functions. It does not recreate indexes and it does not change listings.

begin;

do $guard$
begin
  if to_regprocedure('public.listing_offered(boolean, boolean, uuid)') is null then
    raise exception 'Apply supabase/seller-tools.sql before this file.';
  end if;
end
$guard$;

`;
writeFileSync(`${root}/supabase/seller-tools-search.sql`, `${header}${offered.trim()}\n\ncommit;\n`);
writeFileSync(`${root}/supabase/seller-tools-search-rollback.sql`, `-- Restore the search functions from before pause and vacation.
-- Run this only when removing Phase 7, and only before dropping products.paused.
-- Deploy the previous application first. This does not change listings.

begin;

${functions.trim()}

commit;
`);
const written = readFileSync(`${root}/supabase/seller-tools-search.sql`, "utf8");
const count = written.split("listing_offered").length - 1;
const indexes = (written.slice(written.indexOf("begin;")).match(/\ncreate index/gi) ?? []).length;
const bare = (written.match(/active = true and stock > 0(?! and public\.listing_offered)/g) ?? []).length;
if (count < 5 || indexes !== 0 || bare !== 0) {
  throw new Error(`Search SQL was not patched: offered=${count} indexes=${indexes} bare=${bare}`);
}
console.log(`seller search sql ready offered=${count}`);
