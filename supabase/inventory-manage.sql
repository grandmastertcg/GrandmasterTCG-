-- Inventory update jobs, preview rows and history. Run this file once, as one transaction.
-- It creates new tables only. It does not update or delete products, orders, postage, commission, catalogue rows, or payouts.
-- Apply it to production only after a verified backup and a separate approval.

begin;

create table if not exists public.inventory_update_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null check (kind in ('spreadsheet', 'bulk', 'undo')),
  status text not null check (status in ('previewed', 'applying', 'applied', 'failed', 'undone', 'cancelled')),
  filename text not null default '',
  confirm_key text,
  source_job_id uuid,
  exported_at timestamptz,
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(filename) <= 180)
);

create unique index if not exists inventory_update_jobs_confirm_key
  on public.inventory_update_jobs (owner_id, confirm_key)
  where confirm_key is not null;

create index if not exists inventory_update_jobs_owner_created_idx
  on public.inventory_update_jobs (owner_id, created_at desc);

create table if not exists public.inventory_update_rows (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.inventory_update_jobs(id) on delete cascade,
  owner_id uuid not null,
  line integer not null check (line between 1 and 10001),
  listing_id uuid,
  previous jsonb not null default '{}'::jsonb,
  proposed jsonb not null default '{}'::jsonb,
  status text not null check (status in ('ready', 'unchanged', 'invalid', 'conflict', 'excluded', 'applied', 'failed', 'undone', 'skipped')),
  message text not null default '',
  unique (job_id, line)
);

create index if not exists inventory_update_rows_job_line_idx
  on public.inventory_update_rows (job_id, line);

create index if not exists inventory_update_rows_owner_job_idx
  on public.inventory_update_rows (owner_id, job_id);

alter table public.inventory_update_jobs enable row level security;
alter table public.inventory_update_rows enable row level security;

revoke all on table public.inventory_update_jobs from public, anon, authenticated;
revoke all on table public.inventory_update_rows from public, anon, authenticated;

grant select, insert, update, delete on table public.inventory_update_jobs to service_role;
grant select, insert, update, delete on table public.inventory_update_rows to service_role;

commit;
