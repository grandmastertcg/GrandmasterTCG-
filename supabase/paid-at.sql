-- Payment time for orders. Approved 9 December 2026. Apply this statement once.
-- Existing rows are left null. A verified Stripe payment fills the column once.
-- This does not change seller payout timings.
alter table public.orders add column if not exists paid_at timestamptz;
