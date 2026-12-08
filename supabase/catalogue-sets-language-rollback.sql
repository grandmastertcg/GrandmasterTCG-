-- Rolls back the language-aware set cursor. Run once, as one transaction.
-- Refuses while any non-English set row exists, so a Japanese import is not deleted by accident.
-- It does not delete catalogue cards, listings, prices, stock, photos, orders, or reviews.

begin;

do $catalogue_sets_rollback$
begin
  if exists (select 1 from public.catalogue_sets where language is distinct from 'en') then
    raise exception 'Refusing to roll back while a non-English set row exists.';
  end if;
end
$catalogue_sets_rollback$;

alter table public.catalogue_sets drop constraint if exists catalogue_sets_pkey;
alter table public.catalogue_sets add primary key (id);
alter table public.catalogue_sets drop column if exists selected;
alter table public.catalogue_sets drop column if exists language;

alter table public.catalogue_sync drop column if exists lock_token;
alter table public.catalogue_sync drop column if exists locked_at;
alter table public.catalogue_sync drop column if exists paused;

drop table if exists public.catalogue_import_languages;

drop function if exists public.catalogue_database_bytes();

commit;
