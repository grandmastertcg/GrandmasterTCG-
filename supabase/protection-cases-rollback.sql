-- Drops only additive protection tables.
-- Historical orders, shipments, refunds and payouts stay in place.
-- Do not run this without a separate approval.

begin;
drop table if exists public.protection_events;
drop table if exists public.protection_evidence;
drop table if exists public.protection_cases;
commit;
