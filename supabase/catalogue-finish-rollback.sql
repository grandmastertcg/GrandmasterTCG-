-- Not applied to production.
-- Removes the finish choice only when every review is still unselected.
-- It does not change listings, catalogue cards, or approved reviews.

begin;

do $guard$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'catalogue_reviews'
      and column_name = 'chosen_finish'
  ) and exists (
    select 1 from public.catalogue_reviews where chosen_finish <> ''
  ) then
    raise exception 'A finish has been saved. Do not drop the column.';
  end if;
end
$guard$;

alter table public.catalogue_reviews drop constraint if exists catalogue_reviews_chosen_finish_check;
alter table public.catalogue_reviews drop column if exists chosen_finish;

commit;
