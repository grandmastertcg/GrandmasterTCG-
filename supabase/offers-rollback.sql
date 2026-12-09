-- Removes offer storage. Run this only when those tables should go.
-- It refuses while an offer or a notification still exists, so a rollback does not delete someone's negotiation.
-- It does not change products, orders, postage, commission, or catalogue rows.

begin;

do $guard$
begin
  if to_regclass('public.offers') is not null and exists (select 1 from public.offers) then
    raise exception 'Offer rollback stopped: offers still exist.';
  end if;
  if to_regclass('public.offer_notifications') is not null and exists (select 1 from public.offer_notifications) then
    raise exception 'Offer rollback stopped: offer notifications still exist.';
  end if;
end
$guard$;

drop function if exists public.offer_try_accept(uuid, integer);
drop function if exists public.take_listing_stock(uuid, integer, uuid);
drop function if exists public.offer_release_session(text);
drop function if exists public.offer_release_payment(uuid);
drop function if exists public.offer_bind_payment(uuid, text, uuid);
drop function if exists public.offer_begin_payment(uuid, uuid);
drop function if exists public.offer_place(uuid, uuid, uuid, integer, integer, timestamptz, boolean);
drop function if exists public.offer_reserved_count(uuid, uuid);
drop function if exists public.offer_is_reserved(uuid);
drop table if exists public.offer_blocks;
drop table if exists public.offer_checkouts;
drop table if exists public.offer_notifications;
drop table if exists public.offer_events;
drop table if exists public.offers;
drop table if exists public.listing_offer_settings;

commit;
