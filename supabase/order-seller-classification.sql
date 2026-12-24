-- Snapshot seller classification on new order items. Prepared locally.
-- Do not apply to production without a separate approval.
-- Historical order items stay null. This file does not rewrite existing orders,
-- listings, commission, postage, payouts, Stripe, or trading restrictions.

begin;

alter table public.order_items add column if not exists seller_kind text;
alter table public.order_items add column if not exists seller_business boolean;

alter table public.order_items drop constraint if exists order_items_seller_kind_check;
alter table public.order_items add constraint order_items_seller_kind_check
  check (seller_kind is null or seller_kind in ('private', 'business', 'unresolved'));

commit;
