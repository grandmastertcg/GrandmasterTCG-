-- Security grants. Run this whole script once, as a single query.
-- It does not delete rows. It changes privileges and removes one public read policy.
-- Marketplace reads stay on the server API, which uses the service role.
-- Listing removal stays an update that deactivates the row. This script does not grant DELETE on products.
-- Future shop migrations must enable row level security on every new public table and grant only the server privileges that table needs to service_role.
-- Do not grant table privileges to anon or authenticated. Do not grant TRUNCATE.
-- Do not change supabase_admin. Supabase reserves that role and its default privileges.

begin;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables from anon, authenticated, service_role;

revoke truncate, references, trigger, maintain on all tables in schema public from anon, authenticated;
revoke truncate on all tables in schema public from service_role;

revoke select on table public.products from anon, authenticated;
drop policy if exists "public can view products" on public.products;

grant update on table public.products to service_role;

commit;
