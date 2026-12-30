-- Customer-data-preserving rollback for Phase 5.
-- Leave public.order_events in place. The previous application ignores it.
-- Do not drop historical orders or financial records.
select 'preserve-order-events' as action;
