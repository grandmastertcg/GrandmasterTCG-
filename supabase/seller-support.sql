-- Seller support records. Applied to production on 17 December 2026 after the encrypted backup grandmastertcg-20261217-151516.dump.enc was restored and matched.
-- It does not change orders, stock, prices, payouts, catalogue rows, or Stripe.
-- A missing table must not stop a payment, a refund, or a listing.
-- The lookup returns registration and sign-in times. It does not return a password or a token.

begin;

create table if not exists public.seller_account_controls (
  user_id uuid primary key,
  selling text not null default 'open' check (selling in ('open', 'restricted', 'suspended')),
  reason text not null default '' check (char_length(reason) <= 2000),
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.seller_support_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  admin_id uuid not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists seller_support_notes_user_idx
  on public.seller_support_notes (user_id, created_at desc);

create table if not exists public.seller_support_audit (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  user_id uuid,
  action text not null check (char_length(action) between 1 and 40),
  detail text not null default '' check (char_length(detail) <= 240),
  created_at timestamptz not null default now()
);

create index if not exists seller_support_audit_user_idx
  on public.seller_support_audit (user_id, created_at desc);

alter table public.seller_account_controls enable row level security;
alter table public.seller_support_notes enable row level security;
alter table public.seller_support_audit enable row level security;

revoke all on table public.seller_account_controls from public;
revoke all on table public.seller_support_notes from public;
revoke all on table public.seller_support_audit from public;
revoke all on table public.seller_account_controls from anon, authenticated;
revoke all on table public.seller_support_notes from anon, authenticated;
revoke all on table public.seller_support_audit from anon, authenticated;
revoke all on table public.seller_account_controls from service_role;
revoke all on table public.seller_support_notes from service_role;
revoke all on table public.seller_support_audit from service_role;

grant select, insert, update on table public.seller_account_controls to service_role;
grant select, insert on table public.seller_support_notes to service_role;
grant select, insert on table public.seller_support_audit to service_role;

create or replace function public.support_lookup(kind text, value text)
returns table (
  user_id uuid,
  email text,
  created_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  display_name text
)
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    u.id,
    u.email,
    u.created_at,
    u.email_confirmed_at,
    u.last_sign_in_at,
    left(coalesce(u.raw_user_meta_data->>'display_name', ''), 40)
  from auth.users u
  where
    (kind = 'email' and lower(u.email) = lower(value))
    or (kind = 'id' and u.id = value::uuid)
    or (kind = 'username' and (
      lower(left(coalesce(u.raw_user_meta_data->>'display_name', ''), 40)) = lower(value)
      or lower(split_part(coalesce(u.email, ''), '@', 1)) = lower(value)
    ))
  limit 8;
$$;

revoke all on function public.support_lookup(text, text) from public;
revoke all on function public.support_lookup(text, text) from anon, authenticated;
grant execute on function public.support_lookup(text, text) to service_role;

commit;
