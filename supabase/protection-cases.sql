-- Additive buyer and seller protection cases.
-- Does not change orders, shipments, postage, commission, payouts or historical rows.
-- Do not apply this file to production without a separate approval.

begin;

create table if not exists public.protection_cases (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null,
  order_id uuid not null,
  buyer_id uuid not null,
  seller_id uuid,
  kind text not null,
  status text not null default 'open',
  reason text not null,
  seller_response text not null default '',
  decision text not null default '',
  refund_pence integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind in ('missing_card', 'incorrect_card', 'condition', 'damaged', 'counterfeit', 'undelivered', 'support')),
  check (status in ('open', 'seller_responded', 'awaiting_admin', 'decided_refund', 'decided_partial_refund', 'decided_release', 'closed')),
  check (char_length(reason) between 8 and 500),
  check (char_length(seller_response) <= 500),
  check (char_length(decision) <= 500),
  check (refund_pence is null or refund_pence >= 0)
);

create unique index if not exists protection_cases_open_shipment
  on public.protection_cases (shipment_id)
  where status not in ('closed', 'decided_release');

create table if not exists public.protection_evidence (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.protection_cases(id) on delete cascade,
  owner_id uuid not null,
  storage_path text not null,
  created_at timestamptz not null default now(),
  unique (case_id, storage_path),
  check (char_length(storage_path) between 1 and 240)
);

create table if not exists public.protection_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.protection_cases(id) on delete cascade,
  actor_id uuid,
  kind text not null,
  detail text not null default '',
  created_at timestamptz not null default now(),
  check (char_length(kind) between 1 and 40),
  check (char_length(detail) <= 500)
);

alter table public.protection_cases enable row level security;
alter table public.protection_evidence enable row level security;
alter table public.protection_events enable row level security;
revoke all on table public.protection_cases from public, anon, authenticated;
revoke all on table public.protection_evidence from public, anon, authenticated;
revoke all on table public.protection_events from public, anon, authenticated;
grant select, insert, update, delete on table public.protection_cases to service_role;
grant select, insert, delete on table public.protection_evidence to service_role;
grant select, insert on table public.protection_events to service_role;

commit;
