-- Rollback for supabase/catalogue-language.sql. Run this whole script as one query.
-- It restores identity keys and catalogue links saved by that migration.
-- It does not delete listings, catalogue cards, orders, order items, or reviews.
-- It stops without changing anything when a newer catalogue card, a later catalogue edit,
-- a rewritten identity key, or a listing linked again after the migration is present.
-- After a successful rollback, deploy the previous application before the catalogue importer runs again.

begin;

create or replace function pg_temp.catalogue_fold(value text)
returns text
language sql
immutable
as $$
  select regexp_replace(lower(trim(coalesce(value, ''))), '\s+', ' ', 'g');
$$;

create or replace function pg_temp.catalogue_language(value text)
returns text
language sql
immutable
as $$
  select case regexp_replace(lower(trim(coalesce(value, ''))), '\s+', ' ', 'g')
    when '' then null
    when 'en' then 'English'
    when 'eng' then 'English'
    when 'english' then 'English'
    when 'ja' then 'Japanese'
    when 'jp' then 'Japanese'
    when 'jpn' then 'Japanese'
    when 'japanese' then 'Japanese'
    when 'ko' then 'Korean'
    when 'kor' then 'Korean'
    when 'korean' then 'Korean'
    when 'fr' then 'French'
    when 'fra' then 'French'
    when 'french' then 'French'
    when 'de' then 'German'
    when 'deu' then 'German'
    when 'ger' then 'German'
    when 'german' then 'German'
    when 'es' then 'Spanish'
    when 'spa' then 'Spanish'
    when 'spanish' then 'Spanish'
    when 'it' then 'Italian'
    when 'ita' then 'Italian'
    when 'italian' then 'Italian'
    when 'pt' then 'Portuguese'
    when 'por' then 'Portuguese'
    when 'portuguese' then 'Portuguese'
    when 'zh-cn' then 'Simplified Chinese'
    when 'zh-hans' then 'Simplified Chinese'
    when 'simplified chinese' then 'Simplified Chinese'
    when 'chinese simplified' then 'Simplified Chinese'
    when 'zh-tw' then 'Traditional Chinese'
    when 'zh-hk' then 'Traditional Chinese'
    when 'zh-hant' then 'Traditional Chinese'
    when 'traditional chinese' then 'Traditional Chinese'
    when 'chinese traditional' then 'Traditional Chinese'
    else null
  end;
$$;

create or replace function pg_temp.catalogue_next_key(
  game text,
  name text,
  set_name text,
  set_code text,
  card_number text,
  finish text,
  edition text,
  product_type text,
  language text
)
returns text
language sql
immutable
as $$
  select pg_temp.catalogue_fold(game) || '|' ||
    pg_temp.catalogue_fold(name) || '|' ||
    pg_temp.catalogue_fold(set_name) || '|' ||
    pg_temp.catalogue_fold(set_code) || '|' ||
    pg_temp.catalogue_fold(card_number) || '|' ||
    pg_temp.catalogue_fold(finish) || '|' ||
    pg_temp.catalogue_fold(edition) || '|' ||
    product_type || '|' ||
    pg_temp.catalogue_fold(pg_temp.catalogue_language(language));
$$;

do $$
declare
  migrated_at timestamptz;
  new_cards integer;
  edited_cards integer;
  changed_keys integer;
  relinked integer;
begin
  select min(language_migrated_at) into migrated_at
  from public.catalogue_cards
  where language_migrated_at is not null;
  if migrated_at is null then
    raise exception 'Rollback is not available because the language migration has not been recorded.';
  end if;

  select count(*) into new_cards
  from public.catalogue_cards
  where created_at > migrated_at;

  select count(*) into edited_cards
  from public.catalogue_cards
  where edited_at is not null
    and edited_at > migrated_at;

  select count(*) into changed_keys
  from public.catalogue_cards
  where identity_key_before is not null
    and identity_key is distinct from pg_temp.catalogue_next_key(
      game, name, set_name, set_code, card_number, finish, edition, product_type, language
    );

  select count(*) into relinked
  from public.products
  where catalogue_id_before is not null
    and catalogue_id is not null;

  if new_cards > 0 or edited_cards > 0 or changed_keys > 0 or relinked > 0 then
    raise exception 'Rollback is no longer safe. New catalogue cards: %. Catalogue edits after migration: %. Identity keys changed again: %. Listings linked again: %. Nothing was changed.',
      new_cards, edited_cards, changed_keys, relinked;
  end if;
end $$;

update public.catalogue_cards
set identity_key = identity_key_before
where identity_key_before is not null;

update public.products
set catalogue_id = catalogue_id_before
where catalogue_id is null
  and catalogue_id_before is not null;

drop trigger if exists catalogue_identity_guard on public.catalogue_cards;
drop function if exists public.catalogue_identity_guard();
drop function if exists public.catalogue_identity_key(text, text, text, text, text, text, text, text, text);
drop function if exists public.catalogue_language(text);
drop function if exists public.catalogue_fold(text);

alter table public.catalogue_cards drop column if exists language;
alter table public.catalogue_requests drop column if exists language;
alter table public.catalogue_cards drop column if exists identity_key_before;
alter table public.catalogue_cards drop column if exists language_migrated_at;
alter table public.products drop column if exists catalogue_id_before;

commit;
