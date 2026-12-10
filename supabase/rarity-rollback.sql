-- Removes the collection and wishlist rarity columns added by supabase/rarity.sql.
-- It stops if a collector has saved a rarity, so that choice is not deleted.
-- It does not change products, catalogue cards, offers, stock reservation, postage, or commission.

begin;

do $guard$
begin
  if to_regclass('public.collection_items') is not null
     and exists (select 1 from public.collection_items where btrim(coalesce(rarity, '')) <> '') then
    raise exception 'A saved collection rarity is present. This rollback would remove it.';
  end if;
  if to_regclass('public.wishlist_items') is not null
     and exists (select 1 from public.wishlist_items where btrim(coalesce(rarity, '')) <> '') then
    raise exception 'A saved wishlist rarity is present. This rollback would remove it.';
  end if;
end
$guard$;

alter table public.wishlist_items drop column if exists rarity;
alter table public.collection_items drop column if exists rarity;

commit;
