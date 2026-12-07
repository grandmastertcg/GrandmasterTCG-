-- Removes the shared request limits. It does not change listings, orders, stock, prices, payouts, or stripe_events.
-- Revert the application first. Confirm the deployed code no longer calls rate_limit_take, then run this.
-- Dropping the function while the new application is still deployed turns the limits off.

drop function if exists public.rate_limit_take(text, integer, integer);
drop table if exists public.rate_limits;
