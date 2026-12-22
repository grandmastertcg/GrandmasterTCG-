-- Bulk upload jobs, import rows and listing drafts. Run this file once, as one transaction.
-- It creates new tables only. It does not update or delete products, orders, postage, commission, catalogue rows, or payouts.
-- Apply it to production only after a verified backup and a separate approval.

begin;

create table if not exists public.bulk_import_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  destination text not null check (destination in ('collection', 'inventory', 'drafts')),
  status text not null check (status in ('uploaded', 'mapped', 'matched', 'importing', 'imported', 'failed')),
  filename text not null,
  headers jsonb not null default '[]'::jsonb,
  mapping jsonb not null default '{}'::jsonb,
  row_count integer not null default 0 check (row_count between 0 and 10000),
  confirm_key text,
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(filename) between 1 and 180)
);

create unique index if not exists bulk_import_jobs_confirm_key
  on public.bulk_import_jobs (owner_id, confirm_key)
  where confirm_key is not null;

create index if not exists bulk_import_jobs_owner_created_idx
  on public.bulk_import_jobs (owner_id, created_at desc);

create table if not exists public.bulk_import_rows (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.bulk_import_jobs(id) on delete cascade,
  owner_id uuid not null,
  line integer not null check (line between 2 and 10001),
  raw jsonb not null default '[]'::jsonb,
  card jsonb,
  status text not null check (status in ('ready', 'matched', 'unmatched', 'warning', 'invalid', 'duplicate')),
  message text not null default '',
  catalogue_id uuid,
  existing_kind text check (existing_kind is null or existing_kind in ('collection', 'inventory', 'draft')),
  existing_id uuid,
  decision text not null default 'add' check (decision in ('add', 'skip', 'merge', 'update')),
  unique (job_id, line)
);

create index if not exists bulk_import_rows_job_line_idx
  on public.bulk_import_rows (job_id, line);

create index if not exists bulk_import_rows_owner_job_idx
  on public.bulk_import_rows (owner_id, job_id);

create table if not exists public.listing_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  catalogue_id uuid,
  catalogue_verified boolean not null default false,
  game text not null,
  name text not null,
  set_name text not null default '',
  card_number text not null default '',
  language text not null default '',
  edition text not null default '',
  finish text not null default '',
  rarity text not null default '',
  condition text not null default '',
  quantity integer not null check (quantity between 1 and 99),
  purchase_pence integer check (purchase_pence is null or purchase_pence between 0 and 100000000),
  asking_pence integer check (asking_pence is null or asking_pence between 1 and 250000),
  image_url text,
  back_image_url text,
  sku text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(name) <= 120),
  check (char_length(notes) <= 500)
);

create index if not exists listing_drafts_owner_created_idx
  on public.listing_drafts (owner_id, created_at desc);

alter table public.bulk_import_jobs enable row level security;
alter table public.bulk_import_rows enable row level security;
alter table public.listing_drafts enable row level security;

revoke all on table public.bulk_import_jobs from public, anon, authenticated;
revoke all on table public.bulk_import_rows from public, anon, authenticated;
revoke all on table public.listing_drafts from public, anon, authenticated;

grant select, insert, update, delete on table public.bulk_import_jobs to service_role;
grant select, insert, update, delete on table public.bulk_import_rows to service_role;
grant select, insert, update, delete on table public.listing_drafts to service_role;

commit;
