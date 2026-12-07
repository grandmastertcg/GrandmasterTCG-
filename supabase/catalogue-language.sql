-- Catalogue language migration. Run this whole script once, as a single query.
-- Deploy the application code in this working copy first, so the live importer cannot write an old identity key.
-- Do not disable Stripe webhooks or the payout cron.
-- A failure rolls the whole script back. A second successful run does not rewrite the saved identity or the migration time.
-- It does not delete catalogue cards, listings, photos, prices, stock, orders, or reviews.
-- It does not change slugs.
-- NULL, blanks, whitespace, "Chinese", and "zh" stay unknown. They are not stored as English.
-- EN, ENG, JA, KO, FR, DE, ES, zh-cn, and zh-tw use the same spellings as lib/language-normalise.ts.
-- A listing is removed from a catalogue card only when both languages are recognised and they differ.
-- The listing row stays, so it can still be searched, edited, and bought.

begin;

-- Hold catalogue writes until this script commits. Stock, orders, checkout, and payouts use other tables.
lock table public.catalogue_cards in share row exclusive mode;

alter table public.catalogue_cards
  add column if not exists language text;

alter table public.catalogue_cards
  add column if not exists identity_key_before text;

alter table public.catalogue_cards
  add column if not exists language_migrated_at timestamptz;

alter table public.catalogue_requests
  add column if not exists language text;

alter table public.products
  add column if not exists catalogue_id_before uuid;

update public.catalogue_cards
set identity_key_before = identity_key
where identity_key_before is null;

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

create or replace function pg_temp.catalogue_provider_language(source text, source_id text)
returns text
language sql
immutable
as $$
  select case
    when source = 'tcgdex' and source_id like 'tcgdex:en:%' then 'English'
    when source = 'tcgdex' and source_id like 'tcgdex:ja:%' then 'Japanese'
    when source = 'tcgdex' and source_id like 'tcgdex:ko:%' then 'Korean'
    when source = 'tcgdex' and source_id like 'tcgdex:fr:%' then 'French'
    when source = 'tcgdex' and source_id like 'tcgdex:de:%' then 'German'
    when source = 'tcgdex' and source_id like 'tcgdex:es:%' then 'Spanish'
    when source = 'tcgdex' and source_id like 'tcgdex:it:%' then 'Italian'
    when source = 'tcgdex' and source_id like 'tcgdex:pt:%' then 'Portuguese'
    when source = 'tcgdex' and source_id like 'tcgdex:zh-cn:%' then 'Simplified Chinese'
    when source = 'tcgdex' and source_id like 'tcgdex:zh-tw:%' then 'Traditional Chinese'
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

update public.catalogue_cards
set language = coalesce(
  pg_temp.catalogue_provider_language(source, source_id),
  pg_temp.catalogue_language(language)
);

update public.catalogue_cards
set language_migrated_at = transaction_timestamp()
where language_migrated_at is null;

do $$
declare
  constraint_name text;
begin
  select con.conname into constraint_name
  from pg_constraint con
  join pg_attribute att
    on att.attrelid = con.conrelid
   and att.attnum = any (con.conkey)
  where con.conrelid = 'public.catalogue_cards'::regclass
    and con.contype = 'u'
    and att.attname = 'identity_key'
  limit 1;
  if constraint_name is not null then
    execute format('alter table public.catalogue_cards drop constraint %I', constraint_name);
  end if;
end $$;

update public.catalogue_cards
set identity_key = pg_temp.catalogue_next_key(
  game, name, set_name, set_code, card_number, finish, edition, product_type, language
);

do $$
declare
  clashes integer;
begin
  select count(*) into clashes
  from (
    select identity_key
    from public.catalogue_cards
    group by identity_key
    having count(*) > 1
  ) duplicated;
  if clashes > 0 then
    raise exception 'Catalogue language migration would create % duplicate identities. Nothing was saved.', clashes;
  end if;
end $$;

alter table public.catalogue_cards
  add constraint catalogue_cards_identity_key_key unique (identity_key);

insert into public.catalogue_reviews (product_id, catalogue_id, reason)
select
  products.id,
  products.catalogue_id,
  case
    when pg_temp.catalogue_language(catalogue_cards.language) is not null
      and pg_temp.catalogue_language(products.language) is not null
      and pg_temp.catalogue_language(catalogue_cards.language) <> pg_temp.catalogue_language(products.language)
      then 'The listing language does not match the catalogue card. The listing was kept, and it was removed from that catalogue card.'
    when pg_temp.catalogue_language(catalogue_cards.language) is null
      then 'The catalogue card has no language, so it was not treated as English.'
    else 'The listing has no language, so it was not treated as the catalogue language.'
  end
from public.products
join public.catalogue_cards on catalogue_cards.id = products.catalogue_id
where products.catalogue_id is not null
  and (
    pg_temp.catalogue_language(catalogue_cards.language) is null
    or pg_temp.catalogue_language(products.language) is null
    or pg_temp.catalogue_language(catalogue_cards.language) <> pg_temp.catalogue_language(products.language)
  )
  and not exists (
    select 1
    from public.catalogue_reviews
    where catalogue_reviews.product_id = products.id
      and catalogue_reviews.status = 'pending'
  );

update public.products
set catalogue_id_before = catalogue_id
where catalogue_id_before is null
  and catalogue_id is not null
  and exists (
    select 1
    from public.catalogue_cards
    where catalogue_cards.id = products.catalogue_id
      and pg_temp.catalogue_language(catalogue_cards.language) is not null
      and pg_temp.catalogue_language(products.language) is not null
      and pg_temp.catalogue_language(catalogue_cards.language) <> pg_temp.catalogue_language(products.language)
  );

update public.products
set catalogue_id = null
where catalogue_id is not null
  and exists (
    select 1
    from public.catalogue_cards
    where catalogue_cards.id = products.catalogue_id
      and pg_temp.catalogue_language(catalogue_cards.language) is not null
      and pg_temp.catalogue_language(products.language) is not null
      and pg_temp.catalogue_language(catalogue_cards.language) <> pg_temp.catalogue_language(products.language)
  );

create index if not exists catalogue_cards_game_language_idx
  on public.catalogue_cards (game, language, set_name);

create or replace function public.catalogue_fold(value text)
returns text
language sql
immutable
as $$
  select regexp_replace(lower(trim(coalesce(value, ''))), '\s+', ' ', 'g');
$$;

create or replace function public.catalogue_language(value text)
returns text
language sql
immutable
as $$
  select case public.catalogue_fold(value)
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

create or replace function public.catalogue_identity_key(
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
  select public.catalogue_fold(game) || '|' ||
    public.catalogue_fold(name) || '|' ||
    public.catalogue_fold(set_name) || '|' ||
    public.catalogue_fold(set_code) || '|' ||
    public.catalogue_fold(card_number) || '|' ||
    public.catalogue_fold(finish) || '|' ||
    public.catalogue_fold(edition) || '|' ||
    product_type || '|' ||
    public.catalogue_fold(public.catalogue_language(language));
$$;

create or replace function public.catalogue_identity_guard()
returns trigger
language plpgsql
as $$
begin
  if current_user <> 'service_role' then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.identity_key is not distinct from old.identity_key then
    return new;
  end if;
  if new.identity_key is distinct from public.catalogue_identity_key(
    new.game, new.name, new.set_name, new.set_code, new.card_number, new.finish, new.edition, new.product_type, new.language
  ) then
    raise exception 'Catalogue identity writes are paused until they include the catalogue language.';
  end if;
  return new;
end;
$$;

drop trigger if exists catalogue_identity_guard on public.catalogue_cards;
create trigger catalogue_identity_guard
  before insert or update on public.catalogue_cards
  for each row
  execute function public.catalogue_identity_guard();

revoke all on function public.catalogue_fold(text) from public;
revoke all on function public.catalogue_language(text) from public;
revoke all on function public.catalogue_identity_key(text, text, text, text, text, text, text, text, text) from public;
revoke all on function public.catalogue_identity_guard() from public;

do $catalogue_execute$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.catalogue_fold(text) to service_role;
    grant execute on function public.catalogue_language(text) to service_role;
    grant execute on function public.catalogue_identity_key(text, text, text, text, text, text, text, text, text) to service_role;
    grant execute on function public.catalogue_identity_guard() to service_role;
  end if;
end
$catalogue_execute$;

commit;
