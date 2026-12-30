-- Drops only the additive Round 2 order timeline table.
-- Historical orders, shipments and financial records stay in place.
-- Do not run this without a separate approval.

begin;
drop table if exists public.order_events;
commit;
