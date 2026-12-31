-- Release B marketplace search optimisation.
-- Isolated databases only. Do not apply to production without a later approval.
-- Keeps checkout holds through set-based stock, not market_hold_counts alone.
-- Does not change listings, orders, postage, commission, or catalogue identity.

begin;

create extension if not exists pg_trgm;

alter table public.products
  add column if not exists market_doc text
  generated always as (public.market_product_doc(name, set_name, card_number, game, rarity, language, grader, grade)) stored;

alter table public.catalogue_cards
  add column if not exists market_doc text
  generated always as (public.market_catalogue_doc(name, set_name, card_number, set_code, finish, edition, rarity)) stored;

do $idx$
begin
  if exists (
    select 1
    from pg_opclass c
    join pg_namespace n on n.oid = c.opcnamespace
    where c.opcname = 'gin_trgm_ops' and n.nspname = 'extensions'
  ) then
    execute 'create index if not exists products_market_doc_trgm on public.products using gin (market_doc extensions.gin_trgm_ops)';
    execute 'create index if not exists catalogue_market_doc_trgm on public.catalogue_cards using gin (market_doc extensions.gin_trgm_ops)';
    execute 'create index if not exists products_lower_name_trgm on public.products using gin (lower(name) extensions.gin_trgm_ops)';
  else
    execute 'create index if not exists products_market_doc_trgm on public.products using gin (market_doc gin_trgm_ops)';
    execute 'create index if not exists catalogue_market_doc_trgm on public.catalogue_cards using gin (market_doc gin_trgm_ops)';
    execute 'create index if not exists products_lower_name_trgm on public.products using gin (lower(name) gin_trgm_ops)';
  end if;
end
$idx$;

create index if not exists products_lower_name_prefix
  on public.products (lower(name) text_pattern_ops);

create index if not exists products_active_stock_idx
  on public.products (active, stock)
  where active = true and stock > 0;

create index if not exists products_catalogue_id_idx
  on public.products (catalogue_id)
  where catalogue_id is not null;

create index if not exists checkout_stock_holds_active_listing_idx
  on public.checkout_stock_holds (listing_id)
  where released_at is null and taken_at is null;

create or replace function public.market_offer_hold_counts()
returns table(listing_id uuid, holds integer)
language sql
stable
security invoker
set search_path = public
as $$
  select o.listing_id, count(*)::integer
  from public.offers o
  where public.offer_is_reserved(o.id)
  group by o.listing_id;
$$;

create or replace function public.market_checkout_hold_counts()
returns table(listing_id uuid, holds integer)
language sql
stable
security invoker
set search_path = public
as $$
  select h.listing_id, coalesce(sum(h.quantity), 0)::integer
  from public.checkout_stock_holds h
  where h.released_at is null
    and h.taken_at is null
    and h.expires_at > now()
  group by h.listing_id;
$$;

create or replace function public.market_available_listings()
returns table(listing_id uuid, available integer)
language sql
stable
security invoker
set search_path = public
as $$
  select
    p.id,
    greatest(0, coalesce(p.stock, 0) - coalesce(o.holds, 0) - coalesce(c.holds, 0))
  from public.products p
  left join public.market_offer_hold_counts() o on o.listing_id = p.id
  left join public.market_checkout_hold_counts() c on c.listing_id = p.id
  left join public.seller_profiles sp on sp.seller_id = p.seller_id
  where p.active = true
    and not coalesce(p.paused, false)
    and not coalesce(sp.vacation, false)
    and greatest(0, coalesce(p.stock, 0) - coalesce(o.holds, 0) - coalesce(c.holds, 0)) > 0;
$$;

create or replace function public.market_text_ids(tokens text[])
returns setof uuid
language sql
stable
security invoker
set search_path = public, extensions
set plan_cache_mode = force_custom_plan
as $$
  with token_list as (
    select token
    from unnest(tokens) as token
    where coalesce(cardinality(tokens), 0) > 0
  ),
  product_hits as (
    select t.token, p.id
    from token_list t
    join public.products p on p.market_doc like public.market_like_pattern(t.token) escape '\'
  ),
  catalogue_hits as (
    select t.token, p.id
    from token_list t
    join public.catalogue_cards c on c.market_doc like public.market_like_pattern(t.token) escape '\'
    join public.products p on p.catalogue_id = c.id
  ),
  hits as (
    select token, id from product_hits
    union
    select token, id from catalogue_hits
  ),
  candidates as (
    select id
    from hits
    group by id
    having count(distinct token) = (select count(*) from token_list)
  )
  select a.listing_id
  from candidates c
  join public.market_available_listings() a on a.listing_id = c.id;
$$;

-- Caps concurrent marketplace searches. The lock lasts only for the current transaction.
CREATE OR REPLACE FUNCTION public.market_search_acquire_slot()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  slot integer;
begin
  for slot in 1..8 loop
    if pg_try_advisory_xact_lock(87231421, slot) then
      return true;
    end if;
  end loop;
  return false;
end;
$function$;

-- Runs before a PostgREST request. A function-level statement timeout does not
-- cancel the calling statement, so the limit has to be set before market_search starts.
CREATE OR REPLACE FUNCTION public.market_search_request_guard()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  path text := coalesce(current_setting('request.path', true), '');
  current_timeout text := current_setting('statement_timeout');
begin
  if path !~ '/rpc/market_search$' then
    return;
  end if;
  if current_timeout in ('0', '0ms') then
    perform set_config('statement_timeout', '12s', true);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.market_search(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'extensions'
 SET work_mem TO '32MB'
AS $function$
declare
  result jsonb;
  listing_id uuid;
  card_id uuid;
  page_number integer;
  page_size integer;
  offer_page integer;
  offer_size integer;
  offer_sort text;
  sort_key text;
  tokens text[];
  defer_counts boolean;
  counts_only boolean;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'Invalid market search';
  end if;
  if not public.market_search_acquire_slot() then
    raise exception 'Marketplace search is busy';
  end if;

  if jsonb_typeof(payload->'ids') = 'array' then
    return (
      select jsonb_build_object('products', coalesce(jsonb_agg(public.market_offer(p, c) order by p.price_pence, p.id), '[]'::jsonb))
      from (
        select distinct value::uuid as id
        from jsonb_array_elements_text(payload->'ids') as value
        where value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
        limit 40
      ) wanted
      join public.products p on p.id = wanted.id and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and public.market_available_stock(p.id, p.stock) > 0
      left join public.catalogue_cards c on c.id = p.catalogue_id
    );
  end if;

  if coalesce(payload->>'catalogue', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    card_id := (payload->>'catalogue')::uuid;
    offer_page := least(10000, greatest(1, coalesce((payload->>'offerPage')::integer, 1)));
    offer_size := least(48, greatest(1, coalesce((payload->>'offerPageSize')::integer, 24)));
    offer_sort := case when coalesce(payload->>'offerSort', 'price') in ('price', 'condition', 'grade', 'newest') then payload->>'offerSort' else 'price' end;
    return (
      with matched as (
        select p.id, p.price_pence, public.market_available_stock(p.id, p.stock) as stock, p.seller_id, p.condition, p.grade, p.created_at
        from public.products p
        join public.catalogue_cards c on c.id = p.catalogue_id
        where p.catalogue_id = card_id
          and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id)
          and public.market_available_stock(p.id, p.stock) > 0
          and public.market_same_language(c.language, p.language)
          and (nullif(payload->>'offerLanguage', '') is null or public.market_language(p.language) = public.market_language(payload->>'offerLanguage'))
          and (nullif(payload->>'offerGrader', '') is null or public.market_fold(p.grader) = public.market_fold(payload->>'offerGrader'))
          and (nullif(payload->>'offerGrade', '') is null or public.market_fold(p.grade) = public.market_fold(payload->>'offerGrade'))
          and (payload->>'offerMinPence' is null or p.price_pence >= (payload->>'offerMinPence')::integer)
          and (payload->>'offerMaxPence' is null or p.price_pence <= (payload->>'offerMaxPence')::integer)
          and (
            nullif(payload->>'offerCondition', '') is null
            or (payload->>'offerCondition' = 'Graded' and p.grader is not null)
            or p.condition = replace(replace(payload->>'offerCondition', '%', ''), '_', '')
          )
      ),
      stats as (
        select count(*)::integer as total,
          coalesce(min(price_pence), 0) as low,
          coalesce(sum(stock), 0)::integer as stock,
          count(distinct coalesce(seller_id::text, 'shop'))::integer as sellers
        from matched
      ),
      page as (
        select id
        from matched
        order by
          case when offer_sort = 'condition' then
            case condition
              when 'Near Mint (NM)' then 1 when 'Lightly Played (LP)' then 2 when 'Moderately Played (MP)' then 3
              when 'Heavily Played (HP)' then 4 when 'Damaged (DMG)' then 5 else 9
            end
          end asc nulls last,
          case when offer_sort = 'grade' then grade end desc nulls last,
          case when offer_sort = 'newest' then created_at end desc nulls last,
          price_pence asc,
          id asc
        limit offer_size
        offset (offer_page - 1) * offer_size
      )
      select jsonb_build_object(
        'offers', coalesce((
          select jsonb_agg(public.market_offer(p, c) order by page_order.ordinal)
          from (
            select page.id, row_number() over () as ordinal
            from page
          ) page_order
          join public.products p on p.id = page_order.id
          left join public.catalogue_cards c on c.id = p.catalogue_id
        ), '[]'::jsonb),
        'totalOffers', coalesce((select total from stats), 0),
        'low', coalesce((select low from stats), 0),
        'stock', coalesce((select stock from stats), 0),
        'sellers', coalesce((select sellers from stats), 0),
        'page', offer_page,
        'pageSize', offer_size
      )
    );
  end if;

  if coalesce(payload->>'listing', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    listing_id := (payload->>'listing')::uuid;
    offer_page := least(10000, greatest(1, coalesce((payload->>'offerPage')::integer, 1)));
    offer_size := least(48, greatest(1, coalesce((payload->>'offerPageSize')::integer, 24)));
    return (
      with seed as (
        select
          p.id,
          case
            when p.catalogue_id is not null and public.market_same_language(c.language, p.language) then p.catalogue_id
            else null
          end as matched_card
        from public.products p
        left join public.catalogue_cards c on c.id = p.catalogue_id
        where p.id = listing_id and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and public.market_available_stock(p.id, p.stock) > 0
      ),
      offers as (
        select p.id, p.price_pence, public.market_available_stock(p.id, p.stock) as stock, p.seller_id
        from public.products p
        join public.catalogue_cards c on c.id = p.catalogue_id
        where (select seed.matched_card from seed) is not null
          and p.catalogue_id = (select seed.matched_card from seed)
          and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and public.market_available_stock(p.id, p.stock) > 0
          and public.market_same_language(c.language, p.language)
        union all
        select p.id, p.price_pence, public.market_available_stock(p.id, p.stock) as stock, p.seller_id
        from public.products p
        where (select seed.matched_card from seed) is null
          and (select id from seed) is not null
          and p.id = listing_id
          and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and public.market_available_stock(p.id, p.stock) > 0
      ),
      shown as (
        select id from offers order by price_pence, id limit offer_size offset (offer_page - 1) * offer_size
      )
      select case when not exists (select 1 from seed) then jsonb_build_object('group', null)
        else (
          select jsonb_build_object(
            'group', jsonb_build_object(
              'key', case when (select seed.matched_card from seed) is null then 'listing:' || listing_id::text else 'card:' || (select seed.matched_card from seed)::text end,
              'slug', (select c.slug from shown join public.products p on p.id = shown.id left join public.catalogue_cards c on c.id = p.catalogue_id limit 1),
              'sellers', (select count(distinct coalesce(seller_id::text, 'shop')) from offers),
              'listings', (select count(*) from offers),
              'stock', (select coalesce(sum(stock), 0) from offers),
              'low', (select min(price_pence) from offers),
              'offersTotal', (select count(*) from offers),
              'offerPage', offer_page,
              'offerPageSize', offer_size,
              'product', (
                select public.market_offer(p, c)
                from shown
                join public.products p on p.id = shown.id
                left join public.catalogue_cards c on c.id = p.catalogue_id
                limit 1
              ),
              'offers', coalesce((
                select jsonb_agg(public.market_offer(p, c) order by p.price_pence, p.id)
                from shown
                join public.products p on p.id = shown.id
                left join public.catalogue_cards c on c.id = p.catalogue_id
              ), '[]'::jsonb)
            )
          )
        )
      end
    );
  end if;

  page_number := least(10000, greatest(1, coalesce((payload->>'page')::integer, 1)));
  page_size := case when coalesce((payload->>'pageSize')::integer, 24) in (24, 48, 96) then (payload->>'pageSize')::integer else 24 end;
  sort_key := case when coalesce(payload->>'sort', 'price-asc') in ('relevance', 'price-asc', 'price-desc', 'newest', 'name', 'stock') then payload->>'sort' else 'price-asc' end;
  if sort_key is null then sort_key := 'price-asc'; end if;
  defer_counts := lower(coalesce(payload->>'deferCounts', '')) in ('true', '1');
  counts_only := lower(coalesce(payload->>'countsOnly', '')) in ('true', '1');
  select coalesce(array_agg(token), '{}')
    into tokens
  from (
    select token
    from unnest(regexp_split_to_array(trim(regexp_replace(lower(left(coalesce(payload->>'q', ''), 80)), '[^[:alnum:]/]+', ' ', 'g')), ' +')) as token
    where length(token) >= 2 or token ~ '[0-9]'
    limit 6
  ) picked;

  with hold_counts as materialized (
    select held.listing_id, sum(held.holds)::integer as holds
    from (
      select offer_holds.listing_id, offer_holds.holds from public.market_offer_hold_counts() offer_holds
      union all
      select checkout_holds.listing_id, checkout_holds.holds from public.market_checkout_hold_counts() checkout_holds
    ) held
    group by held.listing_id
  ),
  text_ids as materialized (
    with token_list as (
      select token
      from unnest(tokens) as token
      where coalesce(cardinality(tokens), 0) > 0
    ),
    product_hits as (
      select t.token, p.id
      from token_list t
      join public.products p on p.market_doc like public.market_like_pattern(t.token) escape '\'
    ),
    catalogue_hits as (
      select t.token, p.id
      from token_list t
      join public.catalogue_cards c on c.market_doc like public.market_like_pattern(t.token) escape '\'
      join public.products p on p.catalogue_id = c.id
    ),
    hits as (
      select token, id from product_hits
      union
      select token, id from catalogue_hits
    )
    select hits.id
    from hits
    group by hits.id
    having count(distinct hits.token) = (select count(*) from token_list)
  ),
  filtered as materialized (
    select
      p.id,
      p.price_pence,
      greatest(0, coalesce(p.stock, 0) - coalesce(h.holds, 0)) as stock,
      p.seller_id,
      p.created_at,
      p.name,
      case
        when p.catalogue_id is not null and public.market_same_language(c.language, p.language)
          then 'card:' || p.catalogue_id::text
        else 'listing:' || p.id::text
      end as group_key,
      case
        when sort_key = 'relevance' and cardinality(tokens) > 0
          then similarity(lower(p.name), lower(left(coalesce(payload->>'q', ''), 80)))
        else 0
      end as relevance
    from public.products p
    left join public.catalogue_cards c on c.id = p.catalogue_id
    left join hold_counts h on h.listing_id = p.id
    left join public.seller_profiles sp on sp.seller_id = p.seller_id
    where p.active = true
      and not coalesce(p.paused, false)
      and not coalesce(sp.vacation, false)
      and greatest(0, coalesce(p.stock, 0) - coalesce(h.holds, 0)) > 0
      and (cardinality(tokens) = 0 or exists (select 1 from text_ids t where t.id = p.id))
      and (nullif(payload->>'game', '') is null or p.game = payload->>'game')
      and (nullif(payload->>'language', '') is null or public.market_language(p.language) = public.market_language(payload->>'language'))
      and (payload->>'minPence' is null or p.price_pence >= (payload->>'minPence')::integer)
      and (payload->>'maxPence' is null or p.price_pence <= (payload->>'maxPence')::integer)
      and (nullif(payload->>'setName', '') is null or p.set_name = payload->>'setName')
      and (
        nullif(payload->>'rarity', '') is null
        or lower(btrim(coalesce(p.rarity, ''))) = any (select lower(btrim(item)) from unnest(string_to_array(payload->>'rarity', '|')) as item)
        or (
          (
            position('|unknown|' in '|' || lower(payload->>'rarity') || '|') > 0
            or position('|unspecified|' in '|' || lower(payload->>'rarity') || '|') > 0
          )
          and coalesce(btrim(p.rarity), '') in ('', 'Unspecified', 'Unknown')
        )
      )
      and (nullif(payload->>'finish', '') is null or public.market_fold(c.finish) = public.market_fold(payload->>'finish'))
      and (nullif(payload->>'edition', '') is null or public.market_fold(c.edition) = public.market_fold(payload->>'edition'))
      and (nullif(payload->>'grader', '') is null or public.market_fold(p.grader) = public.market_fold(payload->>'grader'))
      and (nullif(payload->>'grade', '') is null or public.market_fold(p.grade) = public.market_fold(payload->>'grade'))
      and (
        nullif(payload->>'condition', '') is null
        or (payload->>'condition' = 'Graded' and p.grader is not null)
        or p.condition = replace(replace(payload->>'condition', '%', ''), '_', '')
        or p.condition like replace(replace(payload->>'condition', '%', ''), '_', '') || ' · %'
        or right(p.condition, char_length(' · ' || replace(replace(payload->>'condition', '%', ''), '_', ''))) = ' · ' || replace(replace(payload->>'condition', '%', ''), '_', '')
      )
      and case coalesce(payload->>'lane', 'all')
        when 'all' then true
        when 'graded' then p.grader is not null
        when 'sports' then p.game in ('Football','American Football','Basketball','Baseball','Ice Hockey','Formula 1','UFC','Wrestling','Boxing','Cricket','Rugby','Golf','Tennis','Australian Football','Motorsport','Multi-Sport')
        when 'sealed' then public.market_sealed(p.name, p.description, c.product_type)
        when 'singles' then p.grader is null and not public.market_sealed(p.name, p.description, c.product_type) and coalesce(p.bundle_size, 1) <= 1 and coalesce(c.product_type, 'single') <> 'bundle' and coalesce(c.product_type, 'single') <> 'sealed'
        else true
      end
      and case coalesce(payload->>'productType', 'Any type')
        when 'Any type' then true
        when '' then true
        when 'Graded' then p.grader is not null
        when 'Sealed' then public.market_sealed(p.name, p.description, c.product_type)
        when 'Bundle' then coalesce(p.bundle_size, 1) > 1 or c.product_type = 'bundle'
        when 'Single' then p.grader is null and not public.market_sealed(p.name, p.description, c.product_type) and coalesce(p.bundle_size, 1) <= 1 and coalesce(c.product_type, 'single') = 'single'
        else true
      end
      and case
        when cardinality(tokens) = 0 then true
        else true
      end
  ),
  grouped as materialized (
    select
      group_key,
      min(price_pence) as low_pence,
      count(*)::integer as listings,
      sum(stock)::integer as stock,
      max(created_at) as listed_at,
      max(relevance) as relevance,
      min(name) as sort_name
    from filtered
    group by group_key
  ),
  page as materialized (
    select *
    from grouped
    order by
      case when sort_key = 'price-desc' then low_pence end desc nulls last,
      case when sort_key = 'name' then sort_name end asc nulls last,
      case when sort_key = 'stock' then stock end desc nulls last,
      case when sort_key = 'newest' then listed_at end desc nulls last,
      case when sort_key = 'relevance' and cardinality(tokens) > 0 then relevance end desc nulls last,
      case when sort_key in ('price-asc', 'relevance') then low_pence end asc nulls last,
      group_key asc
    limit page_size
    offset (page_number - 1) * page_size
  ),
  page_sellers as (
    select f.group_key, count(distinct coalesce(f.seller_id::text, 'shop'))::integer as sellers
    from filtered f
    join page on page.group_key = f.group_key
    group by f.group_key
  ),
  preview as (
    select f.group_key, f.id, f.price_pence,
      row_number() over (partition by f.group_key order by f.price_pence, f.id) as offer_rank
    from filtered f
    join page on page.group_key = f.group_key
  )
  select case when counts_only then jsonb_build_object(
    'totalGroups', coalesce((select count(*) from grouped), 0),
    'totalListings', coalesce((select sum(listings) from grouped), 0),
    'countsPending', false,
    'page', page_number,
    'pageSize', page_size
  ) else jsonb_build_object(
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', page.group_key,
        'slug', c.slug,
        'sellers', page_sellers.sellers,
        'listings', page.listings,
        'stock', page.stock,
        'low', page.low_pence,
        'product', public.market_offer(p, c),
        'offers', (
          select coalesce(jsonb_agg(public.market_offer(op, oc) order by preview.offer_rank), '[]'::jsonb)
          from preview
          join public.products op on op.id = preview.id
          left join public.catalogue_cards oc on oc.id = op.catalogue_id
          where preview.group_key = page.group_key and preview.offer_rank <= 8
        )
      ) order by
        case when sort_key = 'price-desc' then page.low_pence end desc nulls last,
        case when sort_key = 'name' then page.sort_name end asc nulls last,
        case when sort_key = 'stock' then page.stock end desc nulls last,
        case when sort_key = 'newest' then page.listed_at end desc nulls last,
        case when sort_key = 'relevance' and cardinality(tokens) > 0 then page.relevance end desc nulls last,
        case when sort_key in ('price-asc', 'relevance') then page.low_pence end asc nulls last,
        page.group_key asc)
      from page
      join page_sellers on page_sellers.group_key = page.group_key
      join preview cheap on cheap.group_key = page.group_key and cheap.offer_rank = 1
      join public.products p on p.id = cheap.id
      left join public.catalogue_cards c on c.id = p.catalogue_id
    ), '[]'::jsonb),
    'totalGroups', case when defer_counts then null else coalesce((select count(*) from grouped), 0) end,
    'totalListings', case when defer_counts then null else coalesce((select sum(listings) from grouped), 0) end,
    'countsPending', defer_counts,
    'page', page_number,
    'pageSize', page_size,
    'suggestions', case when cardinality(tokens) = 0 then '[]'::jsonb else (
      select coalesce(jsonb_agg(name), '[]'::jsonb)
      from (
        select distinct p.name
        from public.products p
        left join hold_counts h on h.listing_id = p.id
        left join public.seller_profiles sp on sp.seller_id = p.seller_id
        where p.active = true
          and not coalesce(p.paused, false)
          and not coalesce(sp.vacation, false)
          and greatest(0, coalesce(p.stock, 0) - coalesce(h.holds, 0)) > 0
          and lower(p.name) like tokens[1] || '%'
        order by p.name
        limit 5
      ) names
    ) end,
    'facets', case when coalesce(payload->>'facets', '') = 'true' then public.market_facets(nullif(payload->>'game', '')) else null end,
    'rails', case when coalesce(payload->>'rails', '') = 'true' then public.market_rails() else null end
  ) end into result;

  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.market_facets(game_name text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'rarities', coalesce((
      select jsonb_agg(rarity order by rarity)
      from (
        select distinct p.rarity
        from public.market_available_listings() a
        join public.products p on p.id = a.listing_id
        where coalesce(p.rarity, '') <> ''
          and (game_name is null or p.game = game_name)
        order by p.rarity
        limit 40
      ) rows
    ), '[]'::jsonb),
    'sets', coalesce((
      select jsonb_agg(set_name order by set_name)
      from (
        select distinct p.set_name
        from public.market_available_listings() a
        join public.products p on p.id = a.listing_id
        where coalesce(p.set_name, '') <> ''
          and (game_name is null or p.game = game_name)
        order by p.set_name
        limit 100
      ) rows
    ), '[]'::jsonb)
  );
$function$;

CREATE OR REPLACE FUNCTION public.market_rails()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'recent', coalesce((
      select jsonb_agg(public.market_offer(p, c) order by p.created_at desc, p.id)
      from (
        select p.*
        from public.market_available_listings() a
        join public.products p on p.id = a.listing_id
        order by p.created_at desc, p.id
        limit 8
      ) p
      left join public.catalogue_cards c on c.id = p.catalogue_id
    ), '[]'::jsonb),
    'underFive', coalesce((
      select jsonb_agg(public.market_offer(p, c) order by p.price_pence, p.id)
      from (
        select p.*
        from public.market_available_listings() a
        join public.products p on p.id = a.listing_id
        where p.price_pence <= 500
        order by p.price_pence, p.id
        limit 8
      ) p
      left join public.catalogue_cards c on c.id = p.catalogue_id
    ), '[]'::jsonb),
    'sealed', coalesce((
      select jsonb_agg(public.market_offer(p, c) order by p.created_at desc, p.id)
      from (
        select p.*
        from public.market_available_listings() a
        join public.products p on p.id = a.listing_id
        left join public.catalogue_cards c on c.id = p.catalogue_id
        where public.market_sealed(p.name, p.description, c.product_type)
        order by p.created_at desc, p.id
        limit 8
      ) p
      left join public.catalogue_cards c on c.id = p.catalogue_id
    ), '[]'::jsonb),
    'popularSets', coalesce((
      select jsonb_agg(jsonb_build_object('name', set_name, 'game', game, 'count', listings) order by listings desc, set_name)
      from (
        select p.set_name, p.game, count(*)::integer as listings
        from public.market_available_listings() a
        join public.products p on p.id = a.listing_id
        where coalesce(p.set_name, '') <> ''
        group by p.set_name, p.game
        order by count(*) desc, p.set_name
        limit 8
      ) sets
    ), '[]'::jsonb)
  );
$function$;

revoke all on function public.market_offer_hold_counts() from public, anon, authenticated;
revoke all on function public.market_checkout_hold_counts() from public, anon, authenticated;
revoke all on function public.market_available_listings() from public, anon, authenticated;
revoke all on function public.market_text_ids(text[]) from public, anon, authenticated;
revoke all on function public.market_search_acquire_slot() from public, anon, authenticated;
revoke all on function public.market_search_request_guard() from public;
revoke all on function public.market_search(jsonb) from public, anon, authenticated;
revoke all on function public.market_facets(text) from public, anon, authenticated;
revoke all on function public.market_rails() from public, anon, authenticated;
grant execute on function public.market_offer_hold_counts() to service_role;
grant execute on function public.market_checkout_hold_counts() to service_role;
grant execute on function public.market_available_listings() to service_role;
grant execute on function public.market_text_ids(text[]) to service_role;
grant execute on function public.market_search_acquire_slot() to service_role;
grant execute on function public.market_search_request_guard() to anon, authenticated, authenticator, service_role;
grant execute on function public.market_search(jsonb) to service_role;

do $$
declare
  existing text;
begin
  if to_regrole('authenticator') is null then
    return;
  end if;
  select cfg into existing
  from pg_roles
  cross join lateral unnest(coalesce(rolconfig, '{}'::text[])) as cfg
  where rolname = 'authenticator'
    and cfg like 'pgrst.db_pre_request=%'
  limit 1;
  if existing is null then
    execute 'alter role authenticator set pgrst.db_pre_request = ''public.market_search_request_guard''';
  elsif existing <> 'pgrst.db_pre_request=public.market_search_request_guard' then
    raise exception 'An existing PostgREST pre-request is already configured';
  end if;
end $$;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';
grant execute on function public.market_facets(text) to service_role;
grant execute on function public.market_rails() to service_role;

analyze public.products;
analyze public.catalogue_cards;

commit;
