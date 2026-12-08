-- Distinguishes catalogue sets and import rows by provider and game as well as language.
-- Run once, as one transaction, after a local test. Do not run it on production until it is approved.
-- Existing Pokémon rows become provider tcgdex. Magic rows are inserted paused and unselected.
-- It does not delete cards, listings, prices, stock, photos, orders, or reviews.
-- It does not start an import.
-- Do not re-run catalogue-language.sql, catalogue-sets-language.sql, market-search.sql, or tcgdex.sql.

begin;

alter table public.catalogue_sets
  add column if not exists provider text,
  add column if not exists game text;

update public.catalogue_sets
set provider = 'tcgdex'
where provider is null or btrim(provider) = '';

update public.catalogue_sets
set game = 'Pokémon'
where game is null or btrim(game) = '';

alter table public.catalogue_sets
  alter column provider set default 'tcgdex',
  alter column provider set not null,
  alter column game set default 'Pokémon',
  alter column game set not null;

do $catalogue_sets_provider_key$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.catalogue_sets'::regclass
      and contype = 'p'
      and pg_get_constraintdef(oid) not like '%provider%'
  ) then
    alter table public.catalogue_sets drop constraint catalogue_sets_pkey;
    alter table public.catalogue_sets add primary key (provider, game, language, id);
  end if;
end
$catalogue_sets_provider_key$;

alter table public.catalogue_import_languages
  add column if not exists provider text,
  add column if not exists game text;

update public.catalogue_import_languages
set provider = 'tcgdex'
where provider is null or btrim(provider) = '';

update public.catalogue_import_languages
set game = 'Pokémon'
where game is null or btrim(game) = '';

alter table public.catalogue_import_languages
  alter column provider set default 'tcgdex',
  alter column provider set not null,
  alter column game set default 'Pokémon',
  alter column game set not null;

do $catalogue_languages_provider_key$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.catalogue_import_languages'::regclass
      and contype = 'p'
      and pg_get_constraintdef(oid) not like '%provider%'
  ) then
    alter table public.catalogue_import_languages drop constraint catalogue_import_languages_pkey;
    alter table public.catalogue_import_languages add primary key (provider, game, code);
  end if;
end
$catalogue_languages_provider_key$;

insert into public.catalogue_import_languages (provider, game, code, paused, selected)
values
  ('scryfall', 'Magic: The Gathering', 'en', true, false),
  ('scryfall', 'Magic: The Gathering', 'ja', true, false),
  ('scryfall', 'Magic: The Gathering', 'zht', true, false),
  ('scryfall', 'Magic: The Gathering', 'zhs', true, false),
  ('scryfall', 'Magic: The Gathering', 'ko', true, false),
  ('scryfall', 'Magic: The Gathering', 'fr', true, false),
  ('scryfall', 'Magic: The Gathering', 'de', true, false),
  ('scryfall', 'Magic: The Gathering', 'es', true, false),
  ('scryfall', 'Magic: The Gathering', 'it', true, false),
  ('scryfall', 'Magic: The Gathering', 'pt', true, false)
on conflict (provider, game, code) do nothing;

commit;
