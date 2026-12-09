-- Applied once to production on 9 December 2026, in its own transaction. Do not run it again.
-- Records the finish an administrator confirms for a pending catalogue review.
-- It does not import cards, does not link a listing, and does not approve a review.
-- An empty value means the finish has not been chosen. The listing itself does not say whether the card is normal or reverse.

begin;

alter table public.catalogue_reviews
  add column if not exists chosen_finish text not null default '';

alter table public.catalogue_reviews
  drop constraint if exists catalogue_reviews_chosen_finish_check;

alter table public.catalogue_reviews
  add constraint catalogue_reviews_chosen_finish_check
  check (chosen_finish in ('', 'normal', 'reverse'));

commit;
