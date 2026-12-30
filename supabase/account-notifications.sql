-- Additive in-app notification inbox and optional category preferences.
-- Does not send customer email and does not change Resend configuration.
-- Do not apply this file to production without a separate approval.

begin;

create table if not exists public.account_notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null,
  category text not null,
  title text not null,
  body text not null,
  href text not null default '',
  event_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, event_key),
  check (char_length(kind) between 1 and 40),
  check (char_length(category) between 1 and 40),
  check (char_length(title) between 1 and 120),
  check (char_length(body) between 1 and 500),
  check (char_length(href) <= 200),
  check (char_length(event_key) between 1 and 180)
);

create index if not exists account_notifications_owner_idx
  on public.account_notifications (owner_id, created_at desc);

create table if not exists public.account_notification_prefs (
  owner_id uuid primary key,
  muted_categories text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.account_notifications enable row level security;
alter table public.account_notification_prefs enable row level security;
revoke all on table public.account_notifications from public, anon, authenticated;
revoke all on table public.account_notification_prefs from public, anon, authenticated;
grant select, insert, update on table public.account_notifications to service_role;
grant select, insert, update on table public.account_notification_prefs to service_role;

commit;
