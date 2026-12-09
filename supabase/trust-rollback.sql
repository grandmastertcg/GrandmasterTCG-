-- Removes messaging and review storage. Run this only when those tables should go.
-- It refuses while a message, a review, or a moderation record still exists.
-- It does not change products, orders, postage, commission, or catalogue rows.

begin;

do $guard$
begin
  if to_regclass('public.messages') is not null and exists (select 1 from public.messages) then
    raise exception 'Trust rollback stopped: messages still exist.';
  end if;
  if to_regclass('public.seller_reviews') is not null and exists (select 1 from public.seller_reviews) then
    raise exception 'Trust rollback stopped: reviews still exist.';
  end if;
  if to_regclass('public.moderation_actions') is not null and exists (select 1 from public.moderation_actions) then
    raise exception 'Trust rollback stopped: moderation history still exists.';
  end if;
end
$guard$;

drop table if exists public.trust_notifications;
drop table if exists public.moderation_actions;
drop table if exists public.user_restrictions;
drop table if exists public.review_reports;
drop table if exists public.message_reports;
drop table if exists public.user_blocks;
drop table if exists public.messages;
drop table if exists public.seller_reviews;
drop table if exists public.conversations;

commit;
