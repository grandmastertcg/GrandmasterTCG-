-- Removes administrator authenticator confirmation tables. Run only with a separate approval.
-- This does not change orders, stock, prices, payouts, Stripe, or authenticator factors.

begin;

drop function if exists public.consume_admin_step_up(uuid, uuid, text, text);
drop table if exists public.admin_step_up_use;
drop table if exists public.admin_step_up;
drop table if exists public.admin_mfa_audit;
drop table if exists public.admin_mfa_policy;

commit;
