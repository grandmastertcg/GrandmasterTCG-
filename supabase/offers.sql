-- Phase 11 offer storage. Do not run this on production until the shop approves it.
-- It adds offer tables and two locked stock functions.
-- It does not update existing products, orders, postage, commission, or catalogue rows.
-- A seller's minimum and automatic acceptance price live only in listing_offer_settings.

begin;

create table public.listing_offer_settings (
  listing_id uuid primary key references public.products(id) on delete cascade,
  seller_id uuid not null,
  enabled boolean not null default false,
  minimum_pence integer,
  auto_accept_pence integer,
  expiry_hours integer not null default 48,
  updated_at timestamptz not null default now(),
  check (minimum_pence is null or minimum_pence between 1 and 250000),
  check (auto_accept_pence is null or auto_accept_pence between 1 and 250000),
  check (expiry_hours between 1 and 168),
  check (auto_accept_pence is null or minimum_pence is null or auto_accept_pence >= minimum_pence)
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.products(id) on delete cascade,
  seller_id uuid not null,
  buyer_id uuid not null,
  status text not null,
  amount_pence integer not null,
  asking_pence integer not null,
  expires_at timestamptz not null,
  turn text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id),
  check (status in ('pending', 'countered', 'accepted', 'declined', 'withdrawn', 'expired', 'paid')),
  check (turn in ('seller', 'buyer', 'none')),
  check (amount_pence between 1 and 250000),
  check (asking_pence between 1 and 250000)
);

create unique index offers_one_open_per_buyer
  on public.offers (listing_id, buyer_id)
  where status in ('pending', 'countered', 'accepted');

create index offers_listing_accepted
  on public.offers (listing_id, expires_at)
  where status = 'accepted';

create table public.offer_events (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers(id) on delete cascade,
  actor_id uuid not null,
  action text not null,
  amount_pence integer not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  check (action in ('submit', 'counter', 'accept', 'decline', 'withdraw', 'expire', 'auto_accept', 'pay')),
  check (amount_pence between 1 and 250000)
);

create table public.offer_notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  offer_id uuid not null references public.offers(id) on delete cascade,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table public.offer_checkouts (
  offer_id uuid primary key references public.offers(id) on delete cascade,
  order_id uuid,
  session_id text not null,
  hold_until timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now()
);

-- Stops a buyer walking the price after a private minimum declined the offer.
create table public.offer_blocks (
  listing_id uuid not null,
  buyer_id uuid not null,
  blocked_until timestamptz not null,
  primary key (listing_id, buyer_id)
);

alter table public.listing_offer_settings enable row level security;
alter table public.offers enable row level security;
alter table public.offer_events enable row level security;
alter table public.offer_notifications enable row level security;
alter table public.offer_checkouts enable row level security;
alter table public.offer_blocks enable row level security;

revoke all on table public.listing_offer_settings from public, anon, authenticated;
revoke all on table public.offers from public, anon, authenticated;
revoke all on table public.offer_events from public, anon, authenticated;
revoke all on table public.offer_notifications from public, anon, authenticated;
revoke all on table public.offer_checkouts from public, anon, authenticated;
revoke all on table public.offer_blocks from public, anon, authenticated;

grant select, insert, update, delete on table public.listing_offer_settings to service_role;
grant select, insert, update, delete on table public.offers to service_role;
grant select, insert, update, delete on table public.offer_events to service_role;
grant select, insert, update, delete on table public.offer_notifications to service_role;
grant select, insert, update, delete on table public.offer_checkouts to service_role;
grant select, insert, update, delete on table public.offer_blocks to service_role;

-- A reservation is the accepted offer's payment deadline, or a checkout that is still open.
-- The timestamp is enough. A missed scheduled job cannot leave the copy reserved forever.
create or replace function public.offer_is_reserved(p_offer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.offers o
    left join public.offer_checkouts c on c.offer_id = o.id
    where o.id = p_offer
      and o.status = 'accepted'
      and (
        o.expires_at > now()
        or (c.released_at is null and c.hold_until > now())
      )
  );
$$;

create or replace function public.offer_reserved_count(p_listing uuid, p_except uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.offers o
  where o.listing_id = p_listing
    and (p_except is null or o.id <> p_except)
    and public.offer_is_reserved(o.id);
$$;

-- Locks the listing, then accepts the offer only when a copy is still free.
-- The buyer then has 24 hours to pay. p_hours is ignored so a caller cannot choose a different payment window.
create or replace function public.offer_try_accept(p_offer uuid, p_hours integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing uuid;
  v_status text;
  v_expires timestamptz;
  v_stock integer;
  v_holds integer;
begin
  select listing_id into v_listing from public.offers where id = p_offer;
  if v_listing is null then return 'missing'; end if;
  perform 1 from public.products where id = v_listing for update;
  select status, expires_at into v_status, v_expires from public.offers where id = p_offer for update;
  if v_expires <= now() and not public.offer_is_reserved(p_offer) then
    update public.offers
      set status = 'expired', turn = 'none', updated_at = now()
      where id = p_offer and status in ('pending', 'countered', 'accepted');
    return 'expired';
  end if;
  if v_expires <= now() then return 'expired'; end if;
  if v_status not in ('pending', 'countered') then return 'closed'; end if;
  select stock into v_stock
    from public.products
    where id = v_listing and active = true and paused is not true;
  if v_stock is null then return 'unavailable'; end if;
  v_holds := public.offer_reserved_count(v_listing, p_offer);
  if v_stock - v_holds < 1 then return 'stock'; end if;
  update public.offers
    set status = 'accepted',
        turn = 'none',
        expires_at = now() + interval '24 hours',
        updated_at = now()
    where id = p_offer;
  return 'accepted';
end;
$$;

-- Places one offer for a buyer. A private-minimum decline blocks another attempt for 24 hours.
create or replace function public.offer_place(
  p_listing uuid,
  p_seller uuid,
  p_buyer uuid,
  p_amount integer,
  p_asking integer,
  p_expires timestamptz,
  p_declined boolean
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_buyer = p_seller or p_amount < 1 or p_amount > 250000 or p_asking < 1 then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_listing::text || ':' || p_buyer::text, 0));
  if exists (
    select 1 from public.offer_blocks
    where listing_id = p_listing and buyer_id = p_buyer and blocked_until > now()
  ) then
    return 'blocked';
  end if;
  if exists (
    select 1 from public.offers
    where listing_id = p_listing and buyer_id = p_buyer and status in ('pending', 'countered', 'accepted')
  ) then
    return 'open';
  end if;
  insert into public.offers (listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn)
  values (
    p_listing,
    p_seller,
    p_buyer,
    case when p_declined then 'declined' else 'pending' end,
    p_amount,
    p_asking,
    p_expires,
    case when p_declined then 'none' else 'seller' end
  )
  returning id into v_id;
  if p_declined then
    insert into public.offer_blocks (listing_id, buyer_id, blocked_until)
    values (p_listing, p_buyer, now() + interval '24 hours')
    on conflict (listing_id, buyer_id) do update set blocked_until = excluded.blocked_until;
  end if;
  return 'placed:' || v_id::text;
end;
$$;

-- One open checkout per accepted offer. A second attempt waits until the first session is finished or its hold time has passed.
create or replace function public.offer_begin_payment(p_offer uuid, p_buyer uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_buyer uuid;
  v_expires timestamptz;
  v_hold timestamptz;
  v_released timestamptz;
begin
  select status, buyer_id, expires_at into v_status, v_buyer, v_expires
  from public.offers where id = p_offer for update;
  if not found then return 'missing'; end if;
  if v_buyer <> p_buyer then return 'forbidden'; end if;
  if v_status = 'paid' then return 'paid'; end if;
  if v_status <> 'accepted' then return 'closed'; end if;
  if v_expires <= now() then return 'expired'; end if;
  select hold_until, released_at into v_hold, v_released
  from public.offer_checkouts where offer_id = p_offer;
  if v_hold is not null and v_released is null and v_hold > now() then return 'busy'; end if;
  insert into public.offer_checkouts (offer_id, session_id, hold_until, released_at, order_id)
  values (p_offer, 'pending', now() + interval '45 minutes', null, null)
  on conflict (offer_id) do update
    set session_id = 'pending',
        order_id = null,
        hold_until = now() + interval '45 minutes',
        released_at = null,
        created_at = now();
  return 'ready';
end;
$$;

create or replace function public.offer_bind_payment(p_offer uuid, p_session text, p_order uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  update public.offer_checkouts
    set session_id = p_session, order_id = p_order
    where offer_id = p_offer and session_id = 'pending' and released_at is null
    returning offer_id into v_id;
  return v_id is not null;
end;
$$;

create or replace function public.offer_release_payment(p_offer uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.offer_checkouts c
    set released_at = now(), hold_until = now()
    from public.offers o
    where c.offer_id = p_offer
      and o.id = c.offer_id
      and o.status = 'accepted'
      and c.session_id = 'pending'
      and c.released_at is null;
end;
$$;

create or replace function public.offer_release_session(p_session text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_session is null or p_session = '' or p_session = 'pending' then return; end if;
  update public.offer_checkouts c
    set released_at = now(), hold_until = now()
    from public.offers o
    where c.session_id = p_session
      and o.id = c.offer_id
      and o.status = 'accepted'
      and c.released_at is null;
end;
$$;

-- Same lock as offer acceptance. An accepted unpaid offer is not counted when that offer is the one being paid.
-- An expired payment deadline does not count, unless that buyer's checkout is still inside its hold.
create or replace function public.take_listing_stock(p_listing uuid, p_qty integer, p_except_offer uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stock integer;
  v_holds integer;
begin
  if p_qty is null or p_qty < 1 then return false; end if;
  perform 1 from public.products where id = p_listing for update;
  select stock into v_stock from public.products where id = p_listing;
  if v_stock is null then return false; end if;
  v_holds := public.offer_reserved_count(p_listing, p_except_offer);
  if v_stock - v_holds < p_qty then return false; end if;
  update public.products set stock = stock - p_qty where id = p_listing;
  return true;
end;
$$;

revoke all on function public.offer_is_reserved(uuid) from public, anon, authenticated;
revoke all on function public.offer_reserved_count(uuid, uuid) from public, anon, authenticated;
revoke all on function public.offer_try_accept(uuid, integer) from public, anon, authenticated;
revoke all on function public.offer_place(uuid, uuid, uuid, integer, integer, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.offer_begin_payment(uuid, uuid) from public, anon, authenticated;
revoke all on function public.offer_bind_payment(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.offer_release_payment(uuid) from public, anon, authenticated;
revoke all on function public.offer_release_session(text) from public, anon, authenticated;
revoke all on function public.take_listing_stock(uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.offer_is_reserved(uuid) to service_role;
grant execute on function public.offer_reserved_count(uuid, uuid) to service_role;
grant execute on function public.offer_try_accept(uuid, integer) to service_role;
grant execute on function public.offer_place(uuid, uuid, uuid, integer, integer, timestamptz, boolean) to service_role;
grant execute on function public.offer_begin_payment(uuid, uuid) to service_role;
grant execute on function public.offer_bind_payment(uuid, text, uuid) to service_role;
grant execute on function public.offer_release_payment(uuid) to service_role;
grant execute on function public.offer_release_session(text) to service_role;
grant execute on function public.take_listing_stock(uuid, integer, uuid) to service_role;

commit;
