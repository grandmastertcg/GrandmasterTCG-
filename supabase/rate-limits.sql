-- Shared request limits for the shop. Run this whole script once, after a fresh backup.
-- It does not change listings, orders, stock, prices, or payouts.
-- One row records the current window for one account or one hashed address.
-- The address itself is not stored. Rows older than a day may be removed in small batches.
-- The counter update locks only that one row. Cleanup is occasional and uses the reset time index.
-- Do not grant access to anon or authenticated. Do not change supabase_admin.

create table if not exists public.rate_limits (
  bucket text primary key check (char_length(bucket) between 3 and 200),
  hits integer not null check (hits > 0),
  reset_at timestamptz not null
);

create index if not exists rate_limits_reset_idx on public.rate_limits (reset_at);

alter table public.rate_limits enable row level security;

revoke all on table public.rate_limits from public;
revoke all on table public.rate_limits from anon, authenticated;
grant select, insert, update, delete on table public.rate_limits to service_role;

create or replace function public.rate_limit_take(p_bucket text, p_maximum integer, p_window_seconds integer)
returns table (allowed boolean, retry_after integer)
language plpgsql
as $$
declare
  taken integer;
  resets timestamptz;
begin
  if p_bucket is null or char_length(p_bucket) < 3 or char_length(p_bucket) > 200 then
    raise exception 'Invalid rate limit bucket';
  end if;
  if p_maximum < 1 or p_maximum > 10000 or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit window';
  end if;

  -- About one call in a hundred removes at most 10 rows that expired more than a day ago.
  -- The reset_at index supports that lookup. Active windows are updated in place below.
  if random() < 0.01 then
    delete from public.rate_limits
    where ctid in (
      select ctid from public.rate_limits
      where reset_at < statement_timestamp() - interval '1 day'
        and bucket <> p_bucket
      order by reset_at
      limit 10
    );
  end if;

  insert into public.rate_limits as existing (bucket, hits, reset_at)
  values (p_bucket, 1, statement_timestamp() + make_interval(secs => p_window_seconds))
  on conflict (bucket) do update
    set hits = case when existing.reset_at <= statement_timestamp() then 1 else existing.hits + 1 end,
        reset_at = case when existing.reset_at <= statement_timestamp() then excluded.reset_at else existing.reset_at end
  returning existing.hits, existing.reset_at into taken, resets;

  allowed := taken <= p_maximum;
  retry_after := greatest(1, ceil(extract(epoch from (resets - statement_timestamp())))::integer);
  return next;
end;
$$;

revoke all on function public.rate_limit_take(text, integer, integer) from public;
revoke all on function public.rate_limit_take(text, integer, integer) from anon, authenticated;
grant execute on function public.rate_limit_take(text, integer, integer) to service_role;
