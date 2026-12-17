-- Administrator authenticator confirmation. Applied to production on 17 December 2026 after grandmastertcg-20261217-154440.dump.enc was restored and matched.
-- Enforcement starts off. The application cannot turn it off and has no bypass.
-- The tables do not store authenticator secrets, passwords, or recovery codes.

begin;

create table if not exists public.admin_mfa_policy (
  id smallint primary key check (id = 1),
  enforced boolean not null default false,
  enforced_at timestamptz,
  enforced_by uuid
);

insert into public.admin_mfa_policy (id, enforced)
values (1, false)
on conflict (id) do nothing;

create table if not exists public.admin_step_up (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  action text not null check (char_length(action) between 1 and 40),
  auth_at timestamptz not null,
  expires_at timestamptz not null,
  max_uses smallint not null check (max_uses between 1 and 6),
  created_at timestamptz not null default now(),
  unique (admin_id, auth_at)
);

create table if not exists public.admin_step_up_use (
  grant_id uuid not null references public.admin_step_up (id),
  nonce text not null check (char_length(nonce) between 16 and 80),
  created_at timestamptz not null default now(),
  primary key (grant_id, nonce)
);

create table if not exists public.admin_mfa_audit (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  action text not null check (char_length(action) between 1 and 40),
  created_at timestamptz not null default now()
);

alter table public.admin_mfa_policy enable row level security;
alter table public.admin_step_up enable row level security;
alter table public.admin_step_up_use enable row level security;
alter table public.admin_mfa_audit enable row level security;

revoke all on table public.admin_mfa_policy from public, anon, authenticated, service_role;
revoke all on table public.admin_step_up from public, anon, authenticated, service_role;
revoke all on table public.admin_step_up_use from public, anon, authenticated, service_role;
revoke all on table public.admin_mfa_audit from public, anon, authenticated, service_role;

grant select, update on table public.admin_mfa_policy to service_role;
grant select, insert on table public.admin_step_up to service_role;
grant select, insert on table public.admin_step_up_use to service_role;
grant select, insert on table public.admin_mfa_audit to service_role;

create or replace function public.consume_admin_step_up(grant_id uuid, actor uuid, requested text, nonce text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed integer;
  uses integer;
begin
  if nonce is null or nonce !~ '^[A-Za-z0-9]{16,80}$' then
    return false;
  end if;
  select max_uses into allowed
  from public.admin_step_up
  where id = grant_id
    and admin_id = actor
    and action = requested
    and expires_at > now();
  if allowed is null then
    return false;
  end if;
  select count(*) into uses from public.admin_step_up_use as prior where prior.grant_id = consume_admin_step_up.grant_id;
  if uses >= allowed then
    return false;
  end if;
  begin
    insert into public.admin_step_up_use (grant_id, nonce) values (consume_admin_step_up.grant_id, nonce);
  exception
    when unique_violation then
      return false;
  end;
  return true;
end;
$$;

revoke all on function public.consume_admin_step_up(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.consume_admin_step_up(uuid, uuid, text, text) to service_role;

commit;
