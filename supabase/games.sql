-- The shop checks the game list before a listing is saved.
-- Drop the old database rule that only allowed six games.
do $$
declare
  rule record;
begin
  for rule in
    select conname
    from pg_constraint
    where conrelid = 'public.products'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%game%'
  loop
    execute format('alter table public.products drop constraint %I', rule.conname);
  end loop;
end $$;
