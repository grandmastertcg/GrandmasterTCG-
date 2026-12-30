-- Customer-data-preserving rollback for Phase 11.
-- Leave account_notifications in place. The previous application ignores it.
select 'preserve-account-notifications' as action;
