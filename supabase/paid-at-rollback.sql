-- Safe rollback for orders.paid_at.
-- Do not drop public.orders.paid_at. Dropping it would delete historical payment timestamps.
-- Do not set the column back to null and do not update the stored times.
-- Revert the application code instead. Any timestamp already recorded stays in the table.
-- This file has no statement that changes data.
select paid_at from public.orders where false;
