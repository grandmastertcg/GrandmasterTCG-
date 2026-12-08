-- Seller inventory tools. Run this file once, as one transaction, after the application that understands it is deployed.
-- It adds a pause flag and a shop profile. It does not change prices, stock, photographs, orders, or payouts.
-- Do not re-run market-search.sql. The search update is supabase/seller-tools-search.sql and runs after this file.

begin;

alter table public.products add column if not exists paused boolean not null default false;

create table if not exists public.seller_profiles (
  seller_id uuid primary key,
  display_name text not null,
  slug text not null unique,
  description text not null default '',
  image_url text,
  vacation boolean not null default false,
  seller_business boolean not null default false,
  business_legal_name text,
  business_address text,
  business_contact text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.seller_profiles enable row level security;
revoke all on table public.seller_profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.seller_profiles to service_role;

create index if not exists products_seller_inventory_idx
  on public.products (seller_id, created_at desc);

create or replace function public.listing_offered(active boolean, paused boolean, seller uuid)
returns boolean
language sql
stable
as $$
  select coalesce(active, false)
    and not coalesce(paused, false)
    and not exists (
      select 1
      from public.seller_profiles sp
      where sp.seller_id = seller
        and sp.vacation
    );
$$;

revoke all on function public.listing_offered(boolean, boolean, uuid) from public, anon, authenticated;
grant execute on function public.listing_offered(boolean, boolean, uuid) to service_role;

commit;
