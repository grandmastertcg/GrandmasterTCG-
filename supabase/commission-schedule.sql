-- Configurable seller commission. Prepared locally. Do not apply to production without a separate approval.
-- Live rates start at 3.5% for private and business sellers. The £150 basket cap stays.
-- Proposed rates of 5% and 4% stay unpublished. Existing orders are not rewritten.
-- This file does not change Stripe, postage, payouts, refunds, risk limits, or sealed sales.

begin;

create table if not exists public.commission_schedule (
  id smallint primary key check (id = 1),
  live_private_bps integer not null default 350 check (live_private_bps between 0 and 2000),
  live_business_bps integer not null default 350 check (live_business_bps between 0 and 2000),
  proposed_private_bps integer not null default 500 check (proposed_private_bps between 0 and 2000),
  proposed_business_bps integer not null default 400 check (proposed_business_bps between 0 and 2000),
  published boolean not null default false,
  cap_pence integer not null default 15000 check (cap_pence = 15000),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.commission_schedule (
  id, live_private_bps, live_business_bps, proposed_private_bps, proposed_business_bps, published, cap_pence
) values (1, 350, 350, 500, 400, false, 15000)
on conflict (id) do nothing;

create table if not exists public.commission_schedule_audit (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  action text not null check (action in ('configure', 'publish', 'approve-discount', 'revoke-discount')),
  previous_private_bps integer,
  previous_business_bps integer,
  new_private_bps integer,
  new_business_bps integer,
  previous_published boolean,
  new_published boolean,
  seller_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.seller_commission_approvals (
  seller_id uuid primary key,
  approved boolean not null default false,
  approved_at timestamptz,
  approved_by uuid,
  note text not null default '' check (char_length(note) <= 500)
);

alter table public.orders add column if not exists commission_private_bps integer;
alter table public.orders add column if not exists commission_business_bps integer;
alter table public.order_items add column if not exists commission_rate_bps integer;
alter table public.shipments add column if not exists commission_rate_bps integer;

alter table public.commission_schedule enable row level security;
alter table public.commission_schedule_audit enable row level security;
alter table public.seller_commission_approvals enable row level security;

revoke all on table public.commission_schedule from public, anon, authenticated, service_role;
revoke all on table public.commission_schedule_audit from public, anon, authenticated, service_role;
revoke all on table public.seller_commission_approvals from public, anon, authenticated, service_role;

grant select, insert, update on table public.commission_schedule to service_role;
grant select, insert on table public.commission_schedule_audit to service_role;
grant select, insert, update on table public.seller_commission_approvals to service_role;

commit;
