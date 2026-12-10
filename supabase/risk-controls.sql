-- Approved on 10 December 2026. Apply this file once. The switch stays off.
-- It adds the seller-limit switch, a per-seller approval, and a short-lived checkout reservation.
-- The switch starts off. Checkout, refunds, webhooks, and payouts stay as they are until an administrator turns it on.
-- It does not change commission, postage, Stripe settings, orders, listings, refunds, or the catalogue import.
-- It does not delete seller_recovery or seller_debt_events.
-- The rollback turns the switch off and does not delete those debt records.

begin;

alter table public.shop_settings
  add column if not exists risk_controls_enabled boolean not null default false,
  add column if not exists risk_budget_pence integer not null default 20000,
  add column if not exists seller_limit_new_pence integer not null default 5000,
  add column if not exists seller_limit_10_pence integer not null default 10000,
  add column if not exists seller_limit_25_pence integer not null default 25000,
  add column if not exists seller_limit_50_pence integer not null default 50000,
  add column if not exists seller_limit_approved_pence integer not null default 250000,
  add column if not exists risk_warning_bps integer not null default 7500,
  add column if not exists risk_review_bps integer not null default 9000;

alter table public.shop_settings drop constraint if exists shop_settings_risk_budget_check;
alter table public.shop_settings
  add constraint shop_settings_risk_budget_check
  check (risk_budget_pence >= 0 and risk_budget_pence <= 100000000);

alter table public.shop_settings drop constraint if exists shop_settings_seller_limits_check;
alter table public.shop_settings
  add constraint shop_settings_seller_limits_check
  check (
    seller_limit_new_pence >= 0 and seller_limit_new_pence <= 250000
    and seller_limit_10_pence >= 0 and seller_limit_10_pence <= 250000
    and seller_limit_25_pence >= 0 and seller_limit_25_pence <= 250000
    and seller_limit_50_pence >= 0 and seller_limit_50_pence <= 250000
    and seller_limit_approved_pence >= 0 and seller_limit_approved_pence <= 250000
    and risk_warning_bps >= 0 and risk_warning_bps <= 10000
    and risk_review_bps >= risk_warning_bps and risk_review_bps <= 10000
  );

create table if not exists public.seller_approvals (
  user_id uuid primary key,
  approved boolean not null default false,
  note text not null default '' check (char_length(note) <= 500),
  updated_at timestamptz not null default now()
);

alter table public.seller_approvals enable row level security;
revoke all on table public.seller_approvals from public;
revoke all on table public.seller_approvals from anon, authenticated;
revoke all on table public.seller_approvals from service_role;
grant select, insert, update on table public.seller_approvals to service_role;

create table if not exists public.risk_reservations (
  id bigint generated always as identity primary key,
  seller_id uuid,
  offer_id uuid,
  card_pence integer not null check (card_pence >= 0),
  tail_pence integer not null check (tail_pence >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists public.risk_reviews (
  id bigint generated always as identity primary key,
  buyer_id uuid not null,
  summary text not null default '' check (char_length(summary) <= 500),
  card_pence integer not null check (card_pence >= 0),
  tail_pence integer not null check (tail_pence >= 0),
  exposure_pence integer not null check (exposure_pence >= 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  consumed_at timestamptz
);

alter table public.risk_reservations enable row level security;
revoke all on table public.risk_reservations from public;
revoke all on table public.risk_reservations from anon, authenticated;
revoke all on table public.risk_reservations from service_role;
grant select, insert, delete on table public.risk_reservations to service_role;
grant usage, select on sequence public.risk_reservations_id_seq to service_role;

alter table public.risk_reviews enable row level security;
revoke all on table public.risk_reviews from public;
revoke all on table public.risk_reviews from anon, authenticated;
revoke all on table public.risk_reviews from service_role;
grant select, insert, update on table public.risk_reviews to service_role;
grant usage, select on sequence public.risk_reviews_id_seq to service_role;

create or replace function public.risk_reserve(
  p_parts jsonb,
  p_platform integer,
  p_budget integer
) returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  part jsonb;
  reserved_tail integer;
  reserved_cards integer;
  seller uuid;
  cards integer;
  tail integer;
  outstanding integer;
  seller_limit integer;
  running integer;
  added jsonb := '{}'::jsonb;
  previous integer;
begin
  if p_platform is null or p_budget is null or p_platform < 0 or p_budget < 0 then
    return 'invalid';
  end if;
  perform pg_advisory_xact_lock(hashtext('grandmaster-risk-budget'));
  if coalesce((select risk_controls_enabled from public.shop_settings where id = 1), false) is not true then
    return 'off';
  end if;
  delete from public.risk_reservations where expires_at <= now();
  select coalesce(sum(tail_pence), 0) into reserved_tail from public.risk_reservations;
  running := p_platform + reserved_tail;
  for part in select value from jsonb_array_elements(coalesce(p_parts, '[]'::jsonb))
  loop
    cards := (part->>'cards')::integer;
    tail := (part->>'tail')::integer;
    outstanding := coalesce((part->>'outstanding')::integer, 0);
    seller_limit := coalesce((part->>'limit')::integer, 0);
    if cards is null or tail is null or cards < 0 or tail < 0 or outstanding < 0 or seller_limit < 0 then
      return 'invalid';
    end if;
    if coalesce(part->>'seller', '') <> '' then
      seller := (part->>'seller')::uuid;
      select coalesce(sum(card_pence), 0) into reserved_cards
        from public.risk_reservations where seller_id = seller;
      previous := coalesce((added->>seller::text)::integer, 0);
      if outstanding + reserved_cards + previous + cards > seller_limit then
        return 'seller';
      end if;
      added := jsonb_set(added, array[seller::text], to_jsonb(previous + cards), true);
    end if;
    if running + tail > p_budget then
      return 'budget';
    end if;
    running := running + tail;
  end loop;
  for part in select value from jsonb_array_elements(coalesce(p_parts, '[]'::jsonb))
  loop
    insert into public.risk_reservations (seller_id, offer_id, card_pence, tail_pence, expires_at)
    values (
      case when coalesce(part->>'seller', '') = '' then null else (part->>'seller')::uuid end,
      case when coalesce(part->>'offer', '') = '' then null else (part->>'offer')::uuid end,
      (part->>'cards')::integer,
      (part->>'tail')::integer,
      now() + interval '2 hours'
    );
  end loop;
  return 'ok';
end;
$$;

revoke all on function public.risk_reserve(jsonb, integer, integer) from public;
revoke all on function public.risk_reserve(jsonb, integer, integer) from anon, authenticated;
grant execute on function public.risk_reserve(jsonb, integer, integer) to service_role;

commit;
