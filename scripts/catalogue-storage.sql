create extension if not exists pg_trgm;

create table public.catalogue_cards (
  id uuid primary key default gen_random_uuid(),
  game text not null,
  name text not null,
  set_name text not null,
  set_code text not null default '',
  card_number text not null,
  rarity text,
  finish text not null default '',
  edition text not null default '',
  product_type text not null,
  language text,
  image_url text,
  release_date date,
  slug text not null unique,
  identity_key text not null unique,
  source text,
  source_id text,
  variant text,
  retired_at timestamptz,
  created_at timestamptz not null default now()
);

insert into public.catalogue_cards
  (game, name, set_name, set_code, card_number, rarity, finish, edition, product_type, language, image_url, slug, identity_key, source, source_id, variant)
select
  'Pokémon',
  'Card ' || g.n::text,
  'Set ' || (g.n % 180)::text,
  'base1',
  g.n::text,
  'Rare',
  case when g.n % 2 = 0 then 'Holofoil' else '' end,
  case when g.n % 2 = 0 then '' else '1st Edition' end,
  'single',
  'English',
  'https://assets.tcgdex.net/en/base/base1/4/low.webp',
  'charizard-' || g.n::text,
  'pokemon|charizard|base|base1|' || g.n::text || '|english',
  'tcgdex',
  'tcgdex:en:base1-4:' || g.n::text,
  'sample'
from generate_series(1, 2000) as g(n);

create unique index catalogue_cards_source_id_idx on public.catalogue_cards (source_id);
create index catalogue_cards_game_set_idx on public.catalogue_cards (game, set_name);
create index catalogue_cards_game_language_idx on public.catalogue_cards (game, language, set_name);
create index catalogue_cards_market_trgm_idx on public.catalogue_cards using gin (name gin_trgm_ops);

select pg_total_relation_size('public.catalogue_cards') as total_bytes,
       pg_relation_size('public.catalogue_cards') as table_bytes,
       pg_indexes_size('public.catalogue_cards') as index_bytes,
       (select count(*) from public.catalogue_cards) as rows;
