-- Reverses supabase/security-grants.sql. It restores the privileges found on 7 December 2026.
-- It does not delete rows. Run the whole script once.

begin;

grant select on table public.products to anon, authenticated;

drop policy if exists "public can view products" on public.products;
create policy "public can view products"
  on public.products
  for select
  to anon, authenticated
  using (true);

revoke update on table public.products from service_role;

grant truncate, references, trigger, maintain on all tables in schema public to anon, authenticated;
grant truncate on all tables in schema public to service_role;

alter default privileges for role postgres in schema public
  grant truncate, references, trigger, maintain on tables to anon, authenticated, service_role;

commit;
