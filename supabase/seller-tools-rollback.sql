-- Remove an unused Phase 7 shop profile and pause flag.
-- Deploy the previous application first.
-- Then run supabase/seller-tools-search-rollback.sql so search no longer reads products.paused.
-- Only then run this file.
-- Do not run it automatically after sellers have used the tools.
-- It refuses while any listing is paused or any shop profile exists, and it leaves those records in place.
-- It does not delete listings, orders, stock, prices, or photographs.

begin;

do $guard$
begin
  if exists (select 1 from public.products where paused) then
    raise exception 'Resume paused listings before removing the pause column.';
  end if;
  if to_regclass('public.seller_profiles') is not null and exists (select 1 from public.seller_profiles) then
    raise exception 'Shop profiles exist. Leave them in place.';
  end if;
end
$guard$;

drop table if exists public.seller_profiles;
alter table public.products drop column if exists paused;
drop function if exists public.listing_offered(boolean, boolean, uuid);

commit;
