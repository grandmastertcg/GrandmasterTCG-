-- Local sealed packaging columns. Do not run this on production without a separate approval.
alter table public.sealed_products add column if not exists stackable boolean not null default true;
alter table public.products add column if not exists packed_length_mm integer;
alter table public.products add column if not exists packed_width_mm integer;
alter table public.products add column if not exists packed_height_mm integer;
alter table public.products add column if not exists packed_weight_g integer;
alter table public.products add column if not exists pack_stackable boolean;
