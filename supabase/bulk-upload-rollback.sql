-- Removes only the bulk upload tables. Do not run this unless a separate approval asks for it.
-- It does not change products, orders, collection rows, postage, commission, or catalogue rows.

begin;

drop table if exists public.bulk_import_rows;
drop table if exists public.bulk_import_jobs;
drop table if exists public.listing_drafts;

commit;
