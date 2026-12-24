-- Local Pay by Bank preparation. Do not apply this to production without a separate approval.
-- Holds copies when checkout begins. Stored stock stays unchanged until payment succeeds.
-- A second buyer cannot reserve the last copy. Expired or released holds free the copies.
-- A late payment can still take stock if the copies remain. Duplicate takes stay blocked by the hold row.
-- The existing application still calls take_listing_stock with three arguments. Keep that call unique:
-- the four-argument function has no default, and the three-argument wrapper stays.

begin;

create table if not exists public.checkout_stock_holds (
  session_id text not null,
  listing_id uuid not null references public.products(id),
  quantity integer not null,
  offer_id uuid,
  expires_at timestamptz not null,
  released_at timestamptz,
  taken_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (session_id, listing_id),
  check (quantity > 0),
  check (session_id ~ '^cs_(test|live)_[A-Za-z0-9]+$')
);

create index if not exists checkout_stock_holds_listing_idx
  on public.checkout_stock_holds (listing_id)
  where released_at is null and taken_at is null;

alter table public.checkout_stock_holds enable row level security;

revoke all on table public.checkout_stock_holds from public, anon, authenticated;
grant select, insert, update on table public.checkout_stock_holds to service_role;

create or replace function public.checkout_hold_count(p_listing uuid, p_except_session text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(h.quantity), 0)::integer
  from public.checkout_stock_holds h
  where h.listing_id = p_listing
    and h.released_at is null
    and h.taken_at is null
    and h.expires_at > now()
    and (p_except_session is null or h.session_id <> p_except_session);
$$;

create or replace function public.checkout_reserve_basket(p_session text, p_expires timestamptz, p_items jsonb, p_offer uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  v_listing uuid;
  v_qty integer;
  v_stock integer;
  v_holds integer;
begin
  if p_session is null or p_session !~ '^cs_(test|live)_[A-Za-z0-9]+$' then return false; end if;
  if p_expires is null or p_expires <= now() then return false; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 then return false; end if;

  perform public.checkout_release_expired();

  -- Lock listings in id order so two baskets cannot deadlock.
  perform 1
    from public.products
   where id in (
     select (value->>'listing_id')::uuid
     from jsonb_array_elements(p_items)
   )
   order by id
   for update;

  for item in select value from jsonb_array_elements(p_items)
  loop
    v_listing := (item->>'listing_id')::uuid;
    v_qty := (item->>'quantity')::integer;
    if v_listing is null or v_qty is null or v_qty < 1 then return false; end if;
    perform 1 from public.products where id = v_listing for update;
    select stock into v_stock from public.products where id = v_listing and active = true;
    if v_stock is null then return false; end if;
    v_holds := public.offer_reserved_count(v_listing, case when p_offer is not null and v_qty = 1 then p_offer else null end)
      + public.checkout_hold_count(v_listing, p_session);
    if v_stock - v_holds < v_qty then return false; end if;
  end loop;

  for item in select value from jsonb_array_elements(p_items)
  loop
    insert into public.checkout_stock_holds (session_id, listing_id, quantity, offer_id, expires_at)
    values (
      p_session,
      (item->>'listing_id')::uuid,
      (item->>'quantity')::integer,
      p_offer,
      p_expires
    )
    on conflict (session_id, listing_id) do update
      set quantity = excluded.quantity,
          offer_id = excluded.offer_id,
          expires_at = excluded.expires_at,
          released_at = null,
          taken_at = null;
  end loop;
  return true;
end;
$$;

create or replace function public.checkout_release_session(p_session text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.checkout_stock_holds
     set released_at = now()
   where session_id = p_session
     and released_at is null
     and taken_at is null;
end;
$$;

create or replace function public.checkout_release_expired()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  released integer;
begin
  update public.checkout_stock_holds
     set released_at = now()
   where released_at is null
     and taken_at is null
     and expires_at <= now();
  get diagnostics released = row_count;
  return released;
end;
$$;

create or replace function public.checkout_mark_taken(p_session text, p_listing uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  updated integer;
begin
  update public.checkout_stock_holds
     set taken_at = now()
   where session_id = p_session
     and listing_id = p_listing
     and taken_at is null
     and released_at is null;
  get diagnostics updated = row_count;
  if updated = 1 then return true; end if;
  return exists (
    select 1 from public.checkout_stock_holds
    where session_id = p_session and listing_id = p_listing and taken_at is not null
  );
end;
$$;

drop function if exists public.take_listing_stock(uuid, integer, uuid);
drop function if exists public.take_listing_stock(uuid, integer, uuid, text);

create or replace function public.take_listing_stock(p_listing uuid, p_qty integer, p_except_offer uuid, p_except_session text)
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
  v_holds := public.offer_reserved_count(p_listing, p_except_offer)
    + public.checkout_hold_count(p_listing, p_except_session);
  if v_stock - v_holds < p_qty then return false; end if;
  update public.products set stock = stock - p_qty where id = p_listing;
  if p_except_session is not null then
    perform public.checkout_mark_taken(p_except_session, p_listing);
  end if;
  return true;
end;
$$;

create or replace function public.market_available_stock(p_listing uuid, p_stock integer)
returns integer
language sql
stable
security invoker
set search_path = public
as $$
  select greatest(
    0,
    coalesce(p_stock, 0)
      - coalesce(public.offer_reserved_count(p_listing, null), 0)
      - coalesce(public.checkout_hold_count(p_listing, null), 0)
  );
$$;

revoke all on function public.checkout_hold_count(uuid, text) from public, anon, authenticated;
revoke all on function public.checkout_reserve_basket(text, timestamptz, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.checkout_release_session(text) from public, anon, authenticated;
revoke all on function public.checkout_release_expired() from public, anon, authenticated;
revoke all on function public.checkout_mark_taken(text, uuid) from public, anon, authenticated;
revoke all on function public.take_listing_stock(uuid, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.checkout_hold_count(uuid, text) to service_role;
grant execute on function public.checkout_reserve_basket(text, timestamptz, jsonb, uuid) to service_role;
grant execute on function public.checkout_release_session(text) to service_role;
grant execute on function public.checkout_release_expired() to service_role;
grant execute on function public.checkout_mark_taken(text, uuid) to service_role;
grant execute on function public.take_listing_stock(uuid, integer, uuid, text) to service_role;

create or replace function public.take_listing_stock(p_listing uuid, p_qty integer, p_except_offer uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select public.take_listing_stock(p_listing, p_qty, p_except_offer, null);
$$;

revoke all on function public.take_listing_stock(uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.take_listing_stock(uuid, integer, uuid) to service_role;

commit;
