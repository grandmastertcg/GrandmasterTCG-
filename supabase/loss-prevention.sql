-- Approved on 10 December 2026. Apply this file once.
-- The rollback turns the minimum off and does not delete seller_recovery or seller_debt_events.
-- It does not change commission, postage, Stripe settings, orders, listings, refunds, or the catalogue import.
-- The minimum order starts off. An administrator can choose £0, £2, £5, £10, or another amount afterwards.
-- seller_recovery is one balance per GrandmasterTCG seller. A new Stripe account does not reset it.
-- seller_debt_events records each change once. The same event key cannot add or deduct again.
-- Nothing here collects money, holds a wallet, or changes a buyer's refund.

begin;

create table if not exists public.shop_settings (
  id integer primary key check (id = 1),
  minimum_order_enabled boolean not null default false,
  minimum_order_pence integer not null default 500 check (minimum_order_pence >= 0 and minimum_order_pence <= 250000)
);

insert into public.shop_settings (id, minimum_order_enabled, minimum_order_pence)
values (1, false, 500)
on conflict (id) do nothing;

alter table public.shop_settings enable row level security;
revoke all on table public.shop_settings from public;
revoke all on table public.shop_settings from anon, authenticated;
revoke all on table public.shop_settings from service_role;
grant select, insert, update on table public.shop_settings to service_role;

create table if not exists public.seller_recovery (
  user_id uuid primary key,
  owed_pence integer not null default 0 check (owed_pence >= 0),
  updated_at timestamptz not null default now()
);

alter table public.seller_recovery enable row level security;
revoke all on table public.seller_recovery from public;
revoke all on table public.seller_recovery from anon, authenticated;
revoke all on table public.seller_recovery from service_role;
grant select, insert, update on table public.seller_recovery to service_role;

create table if not exists public.seller_debt_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  shipment_id uuid,
  stripe_account_id text,
  kind text not null check (kind in ('reversal_failed', 'dispute_fee', 'payout_deduction', 'chargeback_repaid', 'balance_sync')),
  amount_pence integer not null,
  balance_after_pence integer not null default 0 check (balance_after_pence >= 0),
  event_key text not null unique check (char_length(event_key) between 1 and 200),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

alter table public.seller_debt_events enable row level security;
revoke all on table public.seller_debt_events from public;
revoke all on table public.seller_debt_events from anon, authenticated;
revoke all on table public.seller_debt_events from service_role;
grant select, insert, update on table public.seller_debt_events to service_role;
grant usage, select on sequence public.seller_debt_events_id_seq to service_role;

create or replace function public.apply_seller_debt(
  p_user uuid,
  p_key text,
  p_kind text,
  p_amount integer,
  p_shipment uuid,
  p_account text,
  p_note text
) returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_owed integer;
  next_owed integer;
begin
  if p_user is null or p_key is null or p_kind not in ('reversal_failed', 'dispute_fee', 'payout_deduction', 'chargeback_repaid', 'balance_sync') then
    raise exception 'The seller debt change is not valid.';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  if p_amount = 0 then
    select owed_pence into current_owed from public.seller_recovery where user_id = p_user;
    return coalesce(current_owed, 0);
  end if;
  insert into public.seller_debt_events (user_id, shipment_id, stripe_account_id, kind, amount_pence, balance_after_pence, event_key, note)
  values (p_user, p_shipment, p_account, p_kind, p_amount, 0, p_key, left(coalesce(p_note, ''), 500))
  on conflict (event_key) do nothing;
  if not found then
    select owed_pence into current_owed from public.seller_recovery where user_id = p_user;
    return coalesce(current_owed, 0);
  end if;
  insert into public.seller_recovery (user_id, owed_pence) values (p_user, 0)
  on conflict (user_id) do nothing;
  select owed_pence into current_owed from public.seller_recovery where user_id = p_user for update;
  next_owed := greatest(0, coalesce(current_owed, 0) + p_amount);
  update public.seller_recovery set owed_pence = next_owed, updated_at = now() where user_id = p_user;
  update public.seller_debt_events set balance_after_pence = next_owed where event_key = p_key;
  return next_owed;
end;
$$;

revoke all on function public.apply_seller_debt(uuid, text, text, integer, uuid, text, text) from public;
revoke all on function public.apply_seller_debt(uuid, text, text, integer, uuid, text, text) from anon, authenticated;
grant execute on function public.apply_seller_debt(uuid, text, text, integer, uuid, text, text) to service_role;

commit;
