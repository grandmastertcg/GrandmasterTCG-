-- Removes the sealed catalogue tables and the listing link.
-- Do not run this on production until it is approved.
-- Listings, orders, stock, card catalogue rows and payments are left in place.
-- A listing that pointed at a sealed product keeps its name, price and stock.
-- Its sealed_product_id column is removed, so it no longer joins the sealed catalogue.

begin;

alter table public.products drop constraint if exists products_sealed_product_id_fkey;
drop index if exists public.products_sealed_product_idx;
alter table public.products drop column if exists sealed_product_id;

alter table public.products drop constraint if exists products_condition_check;

drop table if exists public.sealed_submissions;
drop table if exists public.sealed_products;

commit;
