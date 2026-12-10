-- Rollback for the minimum-order switch only.
-- It does not delete seller_recovery, seller_debt_events, or a settled balance of zero.
-- Debt history stays, including debts that have already been repaid.
-- It does not change commission, postage, Stripe, orders, listings, refunds, or the catalogue.
-- Deploy the previous application before running this file if that application is the one that will stay live.

begin;

do $$
begin
  if to_regclass('public.shop_settings') is not null then
    update public.shop_settings
    set minimum_order_enabled = false
    where id = 1;
  end if;
end $$;

commit;
