-- Order-email delivery record. Apply this once, after a verified backup.
-- It does not change orders, stock, prices, payouts, or catalogue rows.
-- The server records whether a message was accepted. It does not store the recipient,
-- the address, or the message text. A missing table must not stop a payment.
-- Resend keeps the same idempotency key for 24 hours. An uncertain result is not retried
-- automatically, because the message may already have been accepted.

begin;

create table if not exists public.email_deliveries (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  ref_id uuid not null,
  idempotency_key text not null unique,
  status text not null check (status in ('sending', 'replaying', 'sent', 'failed', 'uncertain')),
  provider_id text,
  http_status integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists email_deliveries_status_idx
  on public.email_deliveries (status, updated_at desc);

alter table public.email_deliveries enable row level security;

revoke all on table public.email_deliveries from public;
revoke all on table public.email_deliveries from anon, authenticated;
revoke all on table public.email_deliveries from service_role;
grant select, insert, update on table public.email_deliveries to service_role;

commit;
