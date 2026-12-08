-- Removes the provider and game columns added by catalogue-providers.sql.
-- Refuses when a Magic set has been recorded, a Magic language has been used, or a Scryfall card exists.
-- Untouched paused Magic language rows are removed. Catalogue cards, listings, prices, stock, photos, orders, and reviews are not deleted.
-- Deploy the previous application before running this, so the shop no longer writes those columns.
-- Do not re-run catalogue-sets-language.sql afterwards. That file has already been applied.

begin;

do $catalogue_providers_rollback$
begin
  if exists (select 1 from public.catalogue_sets where provider is distinct from 'tcgdex') then
    raise exception 'Refusing to roll back while a non-Pokémon set row exists.';
  end if;
  if exists (
    select 1
    from public.catalogue_import_languages
    where provider is distinct from 'tcgdex'
      and (selected or paused is distinct from true or available_sets > 0 or last_success is not null)
  ) then
    raise exception 'Refusing to roll back while a non-Pokémon language has been selected or updated.';
  end if;
  if to_regclass('public.catalogue_cards') is not null
     and exists (select 1 from public.catalogue_cards where source = 'scryfall') then
    raise exception 'Refusing to roll back while a Scryfall catalogue card exists.';
  end if;
end
$catalogue_providers_rollback$;

delete from public.catalogue_import_languages
where provider = 'scryfall';

alter table public.catalogue_sets drop constraint if exists catalogue_sets_pkey;
alter table public.catalogue_sets add primary key (language, id);
alter table public.catalogue_sets drop column if exists provider;
alter table public.catalogue_sets drop column if exists game;

alter table public.catalogue_import_languages drop constraint if exists catalogue_import_languages_pkey;
alter table public.catalogue_import_languages add primary key (code);
alter table public.catalogue_import_languages drop column if exists provider;
alter table public.catalogue_import_languages drop column if exists game;

commit;
