-- Sealed product catalogue. Do not run this on production until it is approved.
-- It adds sealed catalogue tables and a link from a listing to one sealed product.
-- It does not import products, prices, stock or photographs.
-- It does not change commission, Stripe, payouts, refunds, risk controls, or catalogue_cards.

begin;

create table if not exists public.sealed_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  identity_key text not null,
  name text not null,
  game text not null,
  set_name text not null,
  language text not null,
  edition text not null default '',
  product_kind text not null,
  release_date date,
  barcode text,
  manufacturer text not null,
  length_mm integer not null,
  width_mm integer not null,
  height_mm integer not null,
  weight_g integer not null,
  status text not null default 'approved',
  merged_into uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(slug) between 1 and 90),
  check (char_length(name) between 2 and 120),
  check (char_length(set_name) between 2 and 120),
  check (product_kind in ('booster-pack','booster-box','elite-trainer-box','booster-bundle','collection-box','tin','blister','deck','display','sealed-case')),
  check (status in ('approved','retired')),
  check (barcode is null or barcode ~ '^[0-9]{8}([0-9]{4,6})?$'),
  check (length_mm between 1 and 2000),
  check (width_mm between 1 and 2000),
  check (height_mm between 1 and 2000),
  check (weight_g between 1 and 30000),
  check (merged_into is null or merged_into <> id)
);

alter table public.sealed_products drop constraint if exists sealed_products_merged_into_fkey;
alter table public.sealed_products
  add constraint sealed_products_merged_into_fkey
  foreign key (merged_into) references public.sealed_products(id);

create unique index if not exists sealed_products_slug_key on public.sealed_products (slug);
create unique index if not exists sealed_products_identity_approved
  on public.sealed_products (identity_key) where status = 'approved';
create unique index if not exists sealed_products_barcode_approved
  on public.sealed_products (barcode) where barcode is not null and status = 'approved';

create table if not exists public.sealed_submissions (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null,
  identity_key text not null,
  payload jsonb not null,
  status text not null default 'pending',
  sealed_product_id uuid references public.sealed_products(id),
  review_note text,
  created_at timestamptz not null default now(),
  check (status in ('pending','approved','rejected','merged'))
);

create unique index if not exists sealed_submissions_one_pending
  on public.sealed_submissions (seller_id, identity_key) where status = 'pending';

alter table public.products add column if not exists sealed_product_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_sealed_product_id_fkey'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_sealed_product_id_fkey
      foreign key (sealed_product_id) references public.sealed_products(id);
  end if;
end $$;

create index if not exists products_sealed_product_idx
  on public.products (sealed_product_id) where sealed_product_id is not null;

-- Graded listings save labels such as "PSA 10", with an optional Pokémon note.
-- A raw-card list would reject those labels, so the check allows them too.
-- If a stored condition matches neither form, leave the existing check untouched.
do $$
declare
  graded_label text := '^(PSA|BGS|CGC|ACE|SGC|TAG|Other) (10|9\.5|9|8\.5|8|7\.5|7|6\.5|6|5\.5|5|4|3|2|1)( · (Off Centre \(OC\)|Misprint/Error card))?$';
begin
  if not exists (
    select 1 from public.products
    where condition is not null
      and condition not in (
        'Near Mint (NM)','Lightly Played (LP)','Moderately Played (MP)','Heavily Played (HP)','Damaged (DMG)',
        'Off Centre (OC)','Misprint/Error card',
        'Near Mint (NM) · Off Centre (OC)','Lightly Played (LP) · Off Centre (OC)',
        'Moderately Played (MP) · Off Centre (OC)','Heavily Played (HP) · Off Centre (OC)','Damaged (DMG) · Off Centre (OC)',
        'Near Mint (NM) · Misprint/Error card','Lightly Played (LP) · Misprint/Error card',
        'Moderately Played (MP) · Misprint/Error card','Heavily Played (HP) · Misprint/Error card','Damaged (DMG) · Misprint/Error card',
        'Factory sealed','Packaging damaged'
      )
      and condition !~ graded_label
  ) then
    alter table public.products drop constraint if exists products_condition_check;
    alter table public.products add constraint products_condition_check check (
      condition in (
        'Near Mint (NM)','Lightly Played (LP)','Moderately Played (MP)','Heavily Played (HP)','Damaged (DMG)',
        'Off Centre (OC)','Misprint/Error card',
        'Near Mint (NM) · Off Centre (OC)','Lightly Played (LP) · Off Centre (OC)',
        'Moderately Played (MP) · Off Centre (OC)','Heavily Played (HP) · Off Centre (OC)','Damaged (DMG) · Off Centre (OC)',
        'Near Mint (NM) · Misprint/Error card','Lightly Played (LP) · Misprint/Error card',
        'Moderately Played (MP) · Misprint/Error card','Heavily Played (HP) · Misprint/Error card','Damaged (DMG) · Misprint/Error card',
        'Factory sealed','Packaging damaged'
      )
      or condition ~ '^(PSA|BGS|CGC|ACE|SGC|TAG|Other) (10|9\.5|9|8\.5|8|7\.5|7|6\.5|6|5\.5|5|4|3|2|1)( · (Off Centre \(OC\)|Misprint/Error card))?$'
    );
  end if;
end $$;

alter table public.sealed_products enable row level security;
alter table public.sealed_submissions enable row level security;
revoke all on table public.sealed_products from public, anon, authenticated;
revoke all on table public.sealed_submissions from public, anon, authenticated;
grant select, insert, update, delete on table public.sealed_products to service_role;
grant select, insert, update, delete on table public.sealed_submissions to service_role;

commit;
