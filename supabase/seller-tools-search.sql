-- Search visibility for paused listings and shops on vacation.
-- Run once, after supabase/seller-tools.sql, as one transaction.
-- This replaces the search functions. It does not recreate indexes and it does not change listings.

begin;

do $guard$
begin
  if to_regprocedure('public.listing_offered(boolean, boolean, uuid)') is null then
    raise exception 'Apply supabase/seller-tools.sql before this file.';
  end if;
end
$guard$;

-- Marketplace search. Run this whole script once, after a fresh backup.
-- It adds search functions and indexes. It does not change listings, orders, stock, prices, or payouts.
-- Visitors cannot execute the functions. The shop server calls market_search.
-- Do not change supabase_admin.

select set_config(
  'search_path',
  case
    when exists (select 1 from pg_namespace where nspname = 'extensions') then 'public, extensions'
    else 'public'
  end,
  true
);

do $extension$
begin
  if exists (select 1 from pg_namespace where nspname = 'extensions') then
    execute 'create extension if not exists pg_trgm with schema extensions';
  else
    execute 'create extension if not exists pg_trgm';
  end if;
end
$extension$;

create or replace function public.market_fold(value text)
returns text
language sql
immutable
parallel safe
as $$
  select lower(btrim(coalesce(value, '')));
$$;

create or replace function public.market_like_pattern(token text)
returns text
language sql
immutable
parallel safe
as $$
  select '%' || replace(replace(replace(coalesce(token, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
$$;

create or replace function public.market_language(value text)
returns text
language sql
immutable
parallel safe
as $$
  select case replace(replace(lower(btrim(coalesce(value, ''))), chr(9), ' '), '  ', ' ')
    when 'en' then 'English' when 'eng' then 'English' when 'english' then 'English'
    when 'ja' then 'Japanese' when 'jp' then 'Japanese' when 'jpn' then 'Japanese' when 'japanese' then 'Japanese'
    when 'ko' then 'Korean' when 'kor' then 'Korean' when 'korean' then 'Korean'
    when 'fr' then 'French' when 'fra' then 'French' when 'french' then 'French'
    when 'de' then 'German' when 'deu' then 'German' when 'ger' then 'German' when 'german' then 'German'
    when 'es' then 'Spanish' when 'spa' then 'Spanish' when 'spanish' then 'Spanish'
    when 'it' then 'Italian' when 'ita' then 'Italian' when 'italian' then 'Italian'
    when 'pt' then 'Portuguese' when 'por' then 'Portuguese' when 'portuguese' then 'Portuguese'
    when 'zh-cn' then 'Simplified Chinese' when 'zh-hans' then 'Simplified Chinese'
    when 'simplified chinese' then 'Simplified Chinese' when 'chinese simplified' then 'Simplified Chinese'
    when 'zh-tw' then 'Traditional Chinese' when 'zh-hk' then 'Traditional Chinese' when 'zh-hant' then 'Traditional Chinese'
    when 'traditional chinese' then 'Traditional Chinese' when 'chinese traditional' then 'Traditional Chinese'
    else null
  end;
$$;

create or replace function public.market_same_language(card_language text, listing_language text)
returns boolean
language sql
immutable
parallel safe
as $$
  select public.market_language(card_language) is not null
     and public.market_language(card_language) = public.market_language(listing_language);
$$;

create or replace function public.market_product_doc(name text, set_name text, card_number text, game text, rarity text, language text, grader text, grade text)
returns text
language sql
immutable
parallel safe
as $$
  select public.market_fold(concat_ws(' ', name, set_name, card_number, game, rarity, language, grader, grade));
$$;

create or replace function public.market_catalogue_doc(name text, set_name text, card_number text, set_code text, finish text, edition text, rarity text)
returns text
language sql
immutable
parallel safe
as $$
  select public.market_fold(concat_ws(' ', name, set_name, card_number, set_code, finish, edition, rarity));
$$;








create or replace function public.market_search(payload jsonb)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, extensions
set work_mem = '32MB'
as $$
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
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'Invalid market search';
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
      join public.products p on p.id = wanted.id and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id)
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
        select p.id, p.price_pence, p.stock, p.seller_id, p.condition, p.grade, p.created_at
        from public.products p
        join public.catalogue_cards c on c.id = p.catalogue_id
        where p.catalogue_id = card_id
          and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id)
          and p.stock > 0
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
        where p.id = listing_id and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0
      ),
      offers as (
        select p.id, p.price_pence, p.stock, p.seller_id
        from public.products p
        join public.catalogue_cards c on c.id = p.catalogue_id
        where (select seed.matched_card from seed) is not null
          and p.catalogue_id = (select seed.matched_card from seed)
          and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0
          and public.market_same_language(c.language, p.language)
        union all
        select p.id, p.price_pence, p.stock, p.seller_id
        from public.products p
        where (select seed.matched_card from seed) is null
          and (select id from seed) is not null
          and p.id = listing_id
          and p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0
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
  select coalesce(array_agg(token), '{}')
    into tokens
  from (
    select token
    from unnest(regexp_split_to_array(trim(regexp_replace(lower(left(coalesce(payload->>'q', ''), 80)), '[^[:alnum:]/]+', ' ', 'g')), ' +')) as token
    where length(token) >= 2 or token ~ '[0-9]'
    limit 6
  ) picked;

  with filtered as materialized (
    select
      p.id,
      p.price_pence,
      p.stock,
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
    where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id)
      and p.stock > 0
      and (nullif(payload->>'game', '') is null or p.game = payload->>'game')
      and (nullif(payload->>'language', '') is null or public.market_language(p.language) = public.market_language(payload->>'language'))
      and (payload->>'minPence' is null or p.price_pence >= (payload->>'minPence')::integer)
      and (payload->>'maxPence' is null or p.price_pence <= (payload->>'maxPence')::integer)
      and (nullif(payload->>'setName', '') is null or p.set_name = payload->>'setName')
      and (
        nullif(payload->>'rarity', '') is null
        or lower(btrim(coalesce(p.rarity, ''))) = any (select lower(btrim(item)) from unnest(string_to_array(payload->>'rarity', '|')) as item)
        or (
          position('|unknown|' in '|' || lower(payload->>'rarity') || '|') > 0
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
        else p.id in (select public.market_text_ids(tokens))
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
      min(name) as sort_name,
      count(*) over ()::integer as total_groups,
      sum(count(*)) over ()::integer as total_listings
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
  select jsonb_build_object(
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
    'totalGroups', coalesce((select total_groups from grouped limit 1), 0),
    'totalListings', coalesce((select total_listings from grouped limit 1), 0),
    'page', page_number,
    'pageSize', page_size,
    'suggestions', case when cardinality(tokens) = 0 then '[]'::jsonb else (
      select coalesce(jsonb_agg(name), '[]'::jsonb)
      from (
        select distinct p.name
        from public.products p
        where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0
          and lower(p.name) like tokens[1] || '%'
        order by p.name
        limit 5
      ) names
    ) end,
    'facets', case when coalesce(payload->>'facets', '') = 'true' then public.market_facets(nullif(payload->>'game', '')) else null end,
    'rails', case when coalesce(payload->>'rails', '') = 'true' then public.market_rails() else null end
  ) into result;

  return result;
end;
$$;

create or replace function public.market_sealed(name text, description text, product_type text)
returns boolean
language sql
immutable
parallel safe
set search_path = public
as $$
  select product_type = 'sealed'
    or coalesce(name, '') ~* '\m(booster box|booster pack|elite trainer box|etb|sealed box|sealed product|blister pack|display box|booster bundle)\M'
    or coalesce(description, '') ~* '\m(booster box|booster pack|elite trainer box|etb|sealed box|sealed product|blister pack|display box|booster bundle)\M';
$$;

create or replace function public.market_text_ids(tokens text[])
returns setof uuid
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
declare
  query text := '';
  branch text;
  mask integer;
  token_index integer;
  token_count integer;
  pattern text;
begin
  token_count := coalesce(cardinality(tokens), 0);
  if token_count = 0 then
    return;
  end if;
  for mask in 0 .. (1 << token_count) - 1 loop
    if mask = 0 then
      branch := 'select p.id from public.products p where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0';
    else
      branch := 'select p.id from public.products p join public.catalogue_cards c on c.id = p.catalogue_id where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0';
    end if;
    for token_index in 1 .. token_count loop
      pattern := public.market_like_pattern(tokens[token_index]);
      if (mask & (1 << (token_index - 1))) = 0 then
        branch := branch || format(
          ' and public.market_product_doc(p.name, p.set_name, p.card_number, p.game, p.rarity, p.language, p.grader, p.grade) like %L escape ''\''',
          pattern
        );
      else
        branch := branch || format(
          ' and public.market_catalogue_doc(c.name, c.set_name, c.card_number, c.set_code, c.finish, c.edition, c.rarity) like %L escape ''\''',
          pattern
        );
      end if;
    end loop;
    if query <> '' then
      query := query || ' union ';
    end if;
    query := query || branch;
  end loop;
  return query execute query;
end;
$$;

create or replace function public.market_tokens_match(product_doc text, catalogue_doc text, tokens text[])
returns boolean
language sql
immutable
parallel safe
as $$
  select coalesce(bool_and(
    product_doc like public.market_like_pattern(token) escape '\'
    or catalogue_doc like public.market_like_pattern(token) escape '\'
  ), true)
  from unnest(tokens) as token;
$$;

create or replace function public.market_offer(p public.products, c public.catalogue_cards)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'game', p.game,
    'set_name', p.set_name,
    'card_number', p.card_number,
    'rarity', p.rarity,
    'condition', p.condition,
    'grader', p.grader,
    'grade', p.grade,
    'cert_number', p.cert_number,
    'price_pence', p.price_pence,
    'image_url', coalesce(nullif(p.image_url, ''), c.image_url),
    'back_image_url', p.back_image_url,
    'stock', p.stock,
    'description', p.description,
    'seller_id', p.seller_id,
    'seller_name', p.seller_name,
    'seller_business', p.seller_business,
    'language', p.language,
    'postage_size', p.postage_size,
    'bundle_size', p.bundle_size,
    'catalogue_id', case when public.market_same_language(c.language, p.language) then p.catalogue_id else null end,
    'catalogue_slug', case when public.market_same_language(c.language, p.language) then c.slug else null end,
    'catalogue_language', c.language,
    'finish', c.finish,
    'edition', c.edition,
    'product_type', c.product_type,
    'set_code', c.set_code,
    'created_at', p.created_at
  );
$$;

create or replace function public.market_facets(game_name text)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'rarities', coalesce((
      select jsonb_agg(rarity order by rarity)
      from (
        select distinct rarity
        from public.products
        where active = true and stock > 0 and public.listing_offered(active, paused, seller_id) and coalesce(rarity, '') <> ''
          and (game_name is null or game = game_name)
        order by rarity
        limit 40
      ) rows
    ), '[]'::jsonb),
    'sets', coalesce((
      select jsonb_agg(set_name order by set_name)
      from (
        select distinct set_name
        from public.products
        where active = true and stock > 0 and public.listing_offered(active, paused, seller_id) and coalesce(set_name, '') <> ''
          and (game_name is null or game = game_name)
        order by set_name
        limit 100
      ) rows
    ), '[]'::jsonb)
  );
$$;

create or replace function public.market_rails()
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'recent', coalesce((
      select jsonb_agg(public.market_offer(p, c) order by p.created_at desc, p.id)
      from (
        select p.*
        from public.products p
        where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0
        order by p.created_at desc, p.id
        limit 8
      ) p
      left join public.catalogue_cards c on c.id = p.catalogue_id
    ), '[]'::jsonb),
    'underFive', coalesce((
      select jsonb_agg(public.market_offer(p, c) order by p.price_pence, p.id)
      from (
        select p.*
        from public.products p
        where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0 and p.price_pence <= 500
        order by p.price_pence, p.id
        limit 8
      ) p
      left join public.catalogue_cards c on c.id = p.catalogue_id
    ), '[]'::jsonb),
    'sealed', coalesce((
      select jsonb_agg(public.market_offer(p, c) order by p.created_at desc, p.id)
      from (
        select p.*
        from public.products p
        left join public.catalogue_cards c on c.id = p.catalogue_id
        where p.active = true and public.listing_offered(p.active, p.paused, p.seller_id) and p.stock > 0 and public.market_sealed(p.name, p.description, c.product_type)
        order by p.created_at desc, p.id
        limit 8
      ) p
      left join public.catalogue_cards c on c.id = p.catalogue_id
    ), '[]'::jsonb),
    'popularSets', coalesce((
      select jsonb_agg(jsonb_build_object('name', set_name, 'game', game, 'count', listings) order by listings desc, set_name)
      from (
        select set_name, game, count(*)::integer as listings
        from public.products
        where active = true and stock > 0 and public.listing_offered(active, paused, seller_id) and coalesce(set_name, '') <> ''
        group by set_name, game
        order by count(*) desc, set_name
        limit 8
      ) sets
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.market_fold(text) from public, anon, authenticated;
revoke all on function public.market_like_pattern(text) from public, anon, authenticated;
revoke all on function public.market_language(text) from public, anon, authenticated;
revoke all on function public.market_same_language(text, text) from public, anon, authenticated;
revoke all on function public.market_product_doc(text, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.market_catalogue_doc(text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.market_sealed(text, text, text) from public, anon, authenticated;
revoke all on function public.market_text_ids(text[]) from public, anon, authenticated;
revoke all on function public.market_tokens_match(text, text, text[]) from public, anon, authenticated;
revoke all on function public.market_offer(public.products, public.catalogue_cards) from public, anon, authenticated;
revoke all on function public.market_facets(text) from public, anon, authenticated;
revoke all on function public.market_rails() from public, anon, authenticated;
revoke all on function public.market_search(jsonb) from public, anon, authenticated;

grant execute on function public.market_fold(text) to service_role;
grant execute on function public.market_like_pattern(text) to service_role;
grant execute on function public.market_language(text) to service_role;
grant execute on function public.market_same_language(text, text) to service_role;
grant execute on function public.market_product_doc(text, text, text, text, text, text, text, text) to service_role;
grant execute on function public.market_catalogue_doc(text, text, text, text, text, text, text) to service_role;
grant execute on function public.market_sealed(text, text, text) to service_role;
grant execute on function public.market_text_ids(text[]) to service_role;
grant execute on function public.market_tokens_match(text, text, text[]) to service_role;
grant execute on function public.market_offer(public.products, public.catalogue_cards) to service_role;
grant execute on function public.market_facets(text) to service_role;
grant execute on function public.market_rails() to service_role;
grant execute on function public.market_search(jsonb) to service_role;

commit;
