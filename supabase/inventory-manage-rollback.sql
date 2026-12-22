-- Removes only the inventory update tables. Do not run this unless a separate approval asks for it.
-- It does not change products, orders, collection rows, postage, commission, or catalogue rows.

begin;

drop table if exists public.inventory_update_rows;
drop table if exists public.inventory_update_jobs;

commit;
