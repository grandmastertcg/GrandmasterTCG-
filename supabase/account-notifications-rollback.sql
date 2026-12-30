-- Drops only the additive notification inbox and preferences.
-- Existing trust, collection, offer and email records stay in place.
-- Do not run this without a separate approval.

begin;
drop table if exists public.account_notifications;
drop table if exists public.account_notification_prefs;
commit;
