-- Stripe webhook event record. Run this whole script once, after a fresh backup.
-- It does not change orders, stock, prices, or payouts.
-- The server records each Stripe event before it finalises a payment, dispute, or retry.
-- Do not grant access to anon or authenticated. Do not change supabase_admin.

create table if not exists public.stripe_events (
  id text primary key,
  event_type text not null,
  object_id text,
  charge_id text,
  detail text,
  stripe_created bigint not null,
  livemode boolean not null default false,
  status text not null check (status in ('processing', 'processed', 'failed')),
  attempt_count integer not null default 1 check (attempt_count > 0),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists stripe_events_object_created_idx
  on public.stripe_events (object_id, stripe_created);

alter table public.stripe_events enable row level security;

revoke all on table public.stripe_events from public;
revoke all on table public.stripe_events from anon, authenticated;
grant select, insert, update on table public.stripe_events to service_role;
