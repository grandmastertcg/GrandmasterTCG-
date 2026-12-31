-- Drops only the Round 3 administrator audit table.
-- Does not change orders, listings, commission, postage, payouts, MFA, or customer rows.

begin;

drop table if exists public.admin_audit_events;

commit;
