-- Local rollback for checkout stock holds. Do not run on production without a separate approval.
-- Restores take_listing_stock and market_available_stock to offer holds only.

begin;

drop function if exists public.checkout_reserve_basket(text, timestamptz, jsonb, uuid);
drop function if exists public.checkout_release_session(text);
drop function if exists public.checkout_release_expired();
drop function if exists public.checkout_mark_taken(text, uuid);
drop function if exists public.take_listing_stock(uuid, integer, uuid, text);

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

create or replace function public.market_available_stock(p_listing uuid, p_stock integer)
returns integer
language sql
stable
security invoker
set search_path = public
as $$
  select greatest(0, coalesce(p_stock, 0) - coalesce(public.offer_reserved_count(p_listing, null), 0));
$$;

drop function if exists public.checkout_hold_count(uuid, text);
drop table if exists public.checkout_stock_holds;

revoke all on function public.take_listing_stock(uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.take_listing_stock(uuid, integer, uuid) to service_role;

commit;
