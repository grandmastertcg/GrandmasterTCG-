-- Additive order activity timeline for Round 2 Phase 5.
-- Does not change orders, shipments, postage, commission, payouts or historical rows.
-- Do not apply this file to production without a separate approval.

begin;

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  shipment_id uuid,
  actor_id uuid,
  kind text not null,
  detail text not null default '',
  created_at timestamptz not null default now(),
  check (char_length(kind) between 1 and 40),
  check (char_length(detail) <= 500)
);

create index if not exists order_events_order_idx
  on public.order_events (order_id, created_at desc);

create index if not exists order_events_shipment_idx
  on public.order_events (shipment_id, created_at desc);

alter table public.order_events enable row level security;
revoke all on table public.order_events from public, anon, authenticated;
grant select, insert on table public.order_events to service_role;

commit;
