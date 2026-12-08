-- Removes the private collection tables. Run this only when those tables should go.
-- It refuses while a collection row, wishlist row, or alert still exists, so a rollback does not delete someone's cards.
-- It does not change products, orders, or catalogue rows.

begin;

do $guard$
begin
  if to_regclass('public.collection_items') is not null and exists (select 1 from public.collection_items) then
    raise exception 'Collection rollback stopped: collection cards still exist.';
  end if;
  if to_regclass('public.wishlist_items') is not null and exists (select 1 from public.wishlist_items) then
    raise exception 'Collection rollback stopped: wishlist cards still exist.';
  end if;
  if to_regclass('public.collection_alerts') is not null and exists (select 1 from public.collection_alerts) then
    raise exception 'Collection rollback stopped: collection alerts still exist.';
  end if;
  if to_regclass('public.collection_goals') is not null and exists (select 1 from public.collection_goals) then
    raise exception 'Collection rollback stopped: set goals still exist.';
  end if;
end
$guard$;

drop table if exists public.collection_alerts;
drop table if exists public.wishlist_items;
drop table if exists public.collection_goals;
drop table if exists public.collection_settings;
drop table if exists public.collection_items;

commit;
