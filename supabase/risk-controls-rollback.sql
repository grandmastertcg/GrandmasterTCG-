-- Turns the seller limits and the risk budget off.
-- Checkout then follows the ordinary path.
-- It does not delete seller_recovery, seller_debt_events, seller_approvals, risk_reviews, or a settled balance of zero.
-- It does not change commission, postage, Stripe, orders, listings, refunds, or the catalogue.
-- Deploy the previous application before running this file if that application is the one that will stay live.

begin;

do $$
begin
  if to_regclass('public.shop_settings') is not null
     and exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'shop_settings' and column_name = 'risk_controls_enabled'
     ) then
    update public.shop_settings
    set risk_controls_enabled = false
    where id = 1;
  end if;
end $$;

commit;
