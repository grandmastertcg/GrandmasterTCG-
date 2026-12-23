-- Rollback for the configurable commission schedule. Run only with a separate approval.
-- Existing order commission amounts stay as they were saved. This file does not rewrite orders.
-- Deploy the previous application first if that application is the one that will stay live.

begin;

alter table public.shipments drop column if exists commission_rate_bps;
alter table public.order_items drop column if exists commission_rate_bps;
alter table public.orders drop column if exists commission_business_bps;
alter table public.orders drop column if exists commission_private_bps;

drop table if exists public.seller_commission_approvals;
drop table if exists public.commission_schedule_audit;
drop table if exists public.commission_schedule;

commit;
