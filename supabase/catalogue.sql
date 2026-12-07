-- Shared card catalogue. Seller price, stock, condition, language and photos stay on products.
-- This file only adds tables and nullable columns. It does not change existing rows.

create table if not exists public.catalogue_cards (
  id uuid primary key default gen_random_uuid(),
  game text not null,
  name text not null,
  set_name text not null,
  set_code text not null default '',
  card_number text not null,
  rarity text,
  finish text not null default '',
  edition text not null default '',
  product_type text not null check (product_type in ('single', 'sealed', 'bundle')),
  image_url text,
  release_date date,
  slug text not null unique,
  identity_key text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.catalogue_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  game text not null,
  name text not null,
  set_name text not null,
  set_code text not null default '',
  card_number text not null default '',
  rarity text,
  finish text not null default '',
  edition text not null default '',
  product_type text not null check (product_type in ('single', 'sealed', 'bundle')),
  image_url text,
  release_date date,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  catalogue_id uuid references public.catalogue_cards(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.catalogue_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  catalogue_id uuid references public.catalogue_cards(id) on delete set null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'dismissed')),
  created_at timestamptz not null default now()
);

create unique index if not exists catalogue_reviews_one_pending
  on public.catalogue_reviews (product_id)
  where status = 'pending';

create index if not exists catalogue_cards_game_set_idx
  on public.catalogue_cards (game, set_name);

create index if not exists catalogue_requests_status_idx
  on public.catalogue_requests (status, created_at);

alter table public.products
  add column if not exists catalogue_id uuid references public.catalogue_cards(id) on delete set null;

create index if not exists products_catalogue_stock_idx
  on public.products (catalogue_id)
  where active = true and stock > 0;

alter table public.orders
  add column if not exists livemode boolean;

alter table public.catalogue_cards enable row level security;
alter table public.catalogue_requests enable row level security;
alter table public.catalogue_reviews enable row level security;

grant select, insert, update, delete on table public.catalogue_cards to service_role;
grant select, insert, update, delete on table public.catalogue_requests to service_role;
grant select, insert, update, delete on table public.catalogue_reviews to service_role;
