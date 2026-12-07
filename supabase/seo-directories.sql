-- Group in-stock listings for public game and set pages.
-- Does not change listings, prices, stock, reviews, or payments.
-- Run once, as one transaction, only after a backup. service_role only.

create or replace function public.market_directories()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'games', coalesce((
      select jsonb_agg(jsonb_build_object(
        'game', game,
        'set_name', nullif(set_name, ''),
        'listings', listings,
        'last', last_at,
        'graded', graded
      ))
      from (
        select
          game,
          coalesce(set_name, '') as set_name,
          count(*)::integer as listings,
          max(created_at) as last_at,
          count(*) filter (where grader is not null)::integer as graded
        from public.products
        where active = true and stock > 0
        group by game, coalesce(set_name, '')
      ) rows
    ), '[]'::jsonb),
    'sealed', (
      select count(*)::integer
      from public.products p
      left join public.catalogue_cards c on c.id = p.catalogue_id
      where p.active = true and p.stock > 0
        and public.market_sealed(p.name, p.description, c.product_type)
    ),
    'sports', (
      select count(*)::integer
      from public.products
      where active = true and stock > 0
        and game in ('Football','American Football','Basketball','Baseball','Ice Hockey','Formula 1','UFC','Wrestling','Boxing','Cricket','Rugby','Golf','Tennis','Australian Football','Motorsport','Multi-Sport')
    ),
    'graded', (
      select count(*)::integer
      from public.products
      where active = true and stock > 0 and grader is not null
    )
  );
$$;

revoke all on function public.market_directories() from public, anon, authenticated;
grant execute on function public.market_directories() to service_role;
