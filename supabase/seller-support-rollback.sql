-- Removes seller-support tables. Run only when a separate approval says to remove them.
-- This does not change orders, stock, prices, payouts, or Stripe.

begin;

drop function if exists public.support_lookup(text, text);
drop table if exists public.seller_support_audit;
drop table if exists public.seller_support_notes;
drop table if exists public.seller_account_controls;

commit;
