-- Round 3 administrator audit log. Additive only.
-- Does not change orders, listings, commission, postage, payouts, MFA, or historical rows.
-- Apply only on an isolated local database until a later production approval.

begin;

create table if not exists public.admin_audit_events (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  action text not null check (char_length(action) between 1 and 80),
  target_kind text not null default '' check (char_length(target_kind) <= 40),
  target_id text not null default '' check (char_length(target_id) <= 80),
  detail text not null default '' check (char_length(detail) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_events_created_idx
  on public.admin_audit_events (created_at desc);

alter table public.admin_audit_events enable row level security;

revoke all on table public.admin_audit_events from public, anon, authenticated;
grant select, insert on table public.admin_audit_events to service_role;

commit;
