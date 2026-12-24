-- Database rollback for the order classification snapshot. Run only with a separate approval.
-- Deploy the previous application first if that application is the one that will stay live.
-- Historical commission amounts stay as they were saved. This file does not rewrite orders.

begin;

alter table public.order_items drop constraint if exists order_items_seller_kind_check;
alter table public.order_items drop column if exists seller_kind;
alter table public.order_items drop column if exists seller_business;

commit;
