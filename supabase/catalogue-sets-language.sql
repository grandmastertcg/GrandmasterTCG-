-- Makes catalogue set progress language-aware. Run once, as one transaction, after a local test.
-- Existing rows become English. Set ids may repeat across languages.
-- It does not delete cards, listings, prices, stock, photos, orders, or reviews.
-- It does not start an import. Every language begins paused and unselected.
-- Do not re-run catalogue-language.sql, market-search.sql, or tcgdex.sql.

begin;

alter table public.catalogue_sets
  add column if not exists language text;

update public.catalogue_sets
set language = 'en'
where language is null or btrim(language) = '';

alter table public.catalogue_sets
  alter column language set default 'en',
  alter column language set not null;

alter table public.catalogue_sets
  add column if not exists selected boolean not null default false;

do $catalogue_sets_key$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.catalogue_sets'::regclass
      and contype = 'p'
      and pg_get_constraintdef(oid) not like '%language%'
  ) then
    alter table public.catalogue_sets drop constraint catalogue_sets_pkey;
    alter table public.catalogue_sets add primary key (language, id);
  end if;
end
$catalogue_sets_key$;

alter table public.catalogue_sync
  add column if not exists lock_token uuid,
  add column if not exists locked_at timestamptz,
  add column if not exists paused boolean not null default false;

create table if not exists public.catalogue_import_languages (
  code text primary key,
  paused boolean not null default true,
  selected boolean not null default false,
  available_sets integer not null default 0,
  available_cards integer not null default 0,
  last_success timestamptz,
  last_error text
);

insert into public.catalogue_import_languages (code, paused, selected)
values
  ('en', true, false),
  ('ja', true, false),
  ('zh-tw', true, false),
  ('zh-cn', true, false),
  ('ko', true, false),
  ('fr', true, false),
  ('de', true, false),
  ('es', true, false),
  ('it', true, false),
  ('pt', true, false),
  ('id', true, false),
  ('th', true, false)
on conflict (code) do nothing;

alter table public.catalogue_import_languages enable row level security;

grant select, insert, update, delete on table public.catalogue_import_languages to service_role;

create or replace function public.catalogue_database_bytes()
returns bigint
language sql
security definer
set search_path = public
as $$
  select pg_database_size(current_database());
$$;

revoke all on function public.catalogue_database_bytes() from public;
revoke all on function public.catalogue_database_bytes() from anon, authenticated;
grant execute on function public.catalogue_database_bytes() to service_role;

commit;
