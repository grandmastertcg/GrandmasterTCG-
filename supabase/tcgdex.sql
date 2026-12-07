-- Pokémon catalogue cache for the free TCGdex API. Additive only.
-- Card text is stored here under the MIT Licence, Copyright (c) 2021 TCGdex.
-- See licenses/TCGdex-MIT.txt. Pictures stay on assets.tcgdex.net.
-- Outside marketplace prices are not stored.

alter table public.catalogue_cards
  add column if not exists source text,
  add column if not exists source_id text,
  add column if not exists retired_at timestamptz;

create unique index if not exists catalogue_cards_source_id_idx
  on public.catalogue_cards (source_id);

create table if not exists public.catalogue_sets (
  id text primary key,
  name text not null,
  serie text not null default '',
  card_count integer not null default 0,
  release_date date,
  next_index integer not null default 0,
  skipped boolean not null default false,
  synced_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.catalogue_sync (
  id integer primary key,
  last_run timestamptz,
  last_error text,
  constraint catalogue_sync_one check (id = 1)
);

insert into public.catalogue_sync (id) values (1) on conflict (id) do nothing;

alter table public.catalogue_sets enable row level security;
alter table public.catalogue_sync enable row level security;

grant select, insert, update, delete on table public.catalogue_sets to service_role;
grant select, insert, update, delete on table public.catalogue_sync to service_role;
