-- Private collections and wishlists. Run this file once, as one transaction, after the application that understands it is deployed.
-- It does not change products, orders, postage, commission, or catalogue rows.
-- Do not re-run seller-tools.sql, market-search.sql, or catalogue-language.sql.

begin;

create table if not exists public.collection_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  catalogue_id uuid references public.catalogue_cards(id) on delete set null,
  catalogue_verified boolean not null default false,
  game text not null,
  name text not null,
  set_name text not null default '',
  card_number text not null default '',
  language text not null default '',
  edition text not null default '',
  finish text not null default '',
  rarity text not null default '',
  condition text not null default '',
  grader text,
  grade text,
  quantity integer not null check (quantity between 0 and 9999),
  purchase_pence integer check (purchase_pence is null or purchase_pence between 0 and 100000000),
  purchase_date date,
  notes text not null default '',
  intent text not null default 'keep' check (intent in ('keep', 'sell')),
  listing_id uuid references public.products(id) on delete set null,
  linked_quantity integer not null default 0 check (linked_quantity between 0 and 9999),
  linked_out integer not null default 0 check (linked_out between 0 and 9999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (linked_quantity <= quantity),
  check (char_length(name) <= 120),
  check (char_length(notes) <= 500)
);

create unique index if not exists collection_items_one_listing
  on public.collection_items (listing_id)
  where listing_id is not null;

create index if not exists collection_items_owner_created_idx
  on public.collection_items (owner_id, created_at desc);

create index if not exists collection_items_owner_catalogue_idx
  on public.collection_items (owner_id, catalogue_id);

create table if not exists public.collection_goals (
  owner_id uuid not null,
  game text not null,
  set_name text not null,
  language text not null default '',
  edition text not null default '',
  finish text not null default '',
  mode text not null check (mode in ('standard', 'master')),
  created_at timestamptz not null default now(),
  primary key (owner_id, game, set_name, language, edition, finish, mode)
);

create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  catalogue_id uuid references public.catalogue_cards(id) on delete set null,
  catalogue_verified boolean not null default false,
  game text not null,
  name text not null,
  set_name text not null default '',
  card_number text not null default '',
  language text not null default '',
  edition text not null default '',
  finish text not null default '',
  rarity text not null default '',
  condition text not null default '',
  quantity integer not null default 1 check (quantity between 1 and 99),
  target_pence integer check (target_pence is null or target_pence between 1 and 25000000),
  created_at timestamptz not null default now(),
  check (char_length(name) <= 120)
);

create index if not exists wishlist_items_owner_created_idx
  on public.wishlist_items (owner_id, created_at desc);

create table if not exists public.collection_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null check (kind in ('wishlist_available', 'target_price', 'missing_available')),
  subject_key text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (owner_id, kind, subject_key)
);

create index if not exists collection_alerts_owner_idx
  on public.collection_alerts (owner_id, created_at desc);

create table if not exists public.collection_settings (
  owner_id uuid primary key,
  alerts_enabled boolean not null default true,
  email_opt_in boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.collection_items enable row level security;
alter table public.collection_goals enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.collection_alerts enable row level security;
alter table public.collection_settings enable row level security;

revoke all on table public.collection_items from public, anon, authenticated;
revoke all on table public.collection_goals from public, anon, authenticated;
revoke all on table public.wishlist_items from public, anon, authenticated;
revoke all on table public.collection_alerts from public, anon, authenticated;
revoke all on table public.collection_settings from public, anon, authenticated;

grant select, insert, update, delete on table public.collection_items to service_role;
grant select, insert, update, delete on table public.collection_goals to service_role;
grant select, insert, update, delete on table public.wishlist_items to service_role;
grant select, insert, update, delete on table public.collection_alerts to service_role;
grant select, insert, update, delete on table public.collection_settings to service_role;

alter table public.order_items add column if not exists sale_catalogue_id uuid;
alter table public.order_items add column if not exists sale_condition text;
alter table public.order_items add column if not exists sale_language text;
alter table public.order_items add column if not exists sale_grade text;

commit;
