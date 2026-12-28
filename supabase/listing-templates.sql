-- Saved seller listing templates and low-stock in-app alerts.
-- Run this file once, as one transaction, on an isolated local database first.
-- It does not change products, orders, postage, commission, catalogue rows, or payouts.
-- Email stays off. This file does not send notifications.
-- Do not apply this file to production without a separate approval.

begin;

create table if not exists public.listing_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  game text not null default '',
  language text not null default '',
  condition text not null default '',
  rarity text not null default '',
  postage_size text not null default 'large-letter',
  price_pence integer,
  stock integer,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, name),
  check (char_length(name) between 1 and 80),
  check (char_length(notes) <= 500),
  check (price_pence is null or (price_pence >= 1 and price_pence <= 250000)),
  check (stock is null or (stock >= 1 and stock <= 99))
);

create index if not exists listing_templates_owner_idx
  on public.listing_templates (owner_id, updated_at desc);

alter table public.listing_templates enable row level security;
revoke all on table public.listing_templates from public, anon, authenticated;
grant select, insert, update, delete on table public.listing_templates to service_role;

commit;
