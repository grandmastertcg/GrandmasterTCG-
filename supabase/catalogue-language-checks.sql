-- Read-only checks. Run the PRE block before the migration and save every result.
-- Run the POST block after the migration commits and compare it with PRE.
-- Each block rolls back, so these statements do not keep functions or change rows.
-- Slug and catalogue-card counts must match. Photographs and prices must match unless a seller edited one listing.
-- Stock, active flags, order counts, and payment status may change because the shop stays open.
-- The catalogue-link fingerprint may change when a conflicting listing is detached.

-- PRE
begin;

select column_name, is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'catalogue_cards' and column_name in ('id', 'slug', 'identity_key', 'source', 'source_id', 'language', 'edited_at', 'created_at'))
    or (table_name = 'products' and column_name in ('id', 'catalogue_id', 'language', 'price_pence', 'stock', 'image_url', 'back_image_url'))
  )
order by table_name, column_name;

select 'catalogue_cards' as table_name, count(*) as rows from public.catalogue_cards
union all select 'products', count(*) from public.products
union all select 'orders', count(*) from public.orders
union all select 'order_items', count(*) from public.order_items
union all select 'shipments', count(*) from public.shipments
union all select 'catalogue_reviews', count(*) from public.catalogue_reviews;

select md5(string_agg(md5(id::text || '|' || slug), '' order by id)) as slug_fingerprint
from public.catalogue_cards;

select md5(string_agg(md5(id::text || '|' || coalesce(image_url, '') || '|' || coalesce(back_image_url, '')), '' order by id)) as photograph_fingerprint
from public.products;

select md5(string_agg(md5(id::text || '|' || price_pence::text), '' order by id)) as price_fingerprint
from public.products;

select md5(string_agg(md5(id::text || '|' || stock::text || '|' || active::text), '' order by id)) as stock_fingerprint
from public.products;

select md5(string_agg(md5(id::text || '|' || coalesce(catalogue_id::text, '')), '' order by id)) as catalogue_link_fingerprint
from public.products;

select md5(string_agg(md5(id::text), '' order by id)) as order_id_fingerprint
from public.orders;

select md5(string_agg(md5(id::text || '|' || status || '|' || total_pence::text || '|' || stripe_session_id), '' order by id)) as payment_fingerprint
from public.orders;

select md5(string_agg(md5(
  id::text || '|' || order_id::text || '|' || coalesce(product_id::text, '') || '|' || quantity::text || '|' || unit_price_pence::text
), '' order by id)) as order_item_fingerprint
from public.order_items;

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'f'
  and connamespace = 'public'::regnamespace
order by 1, 2;

select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('catalogue_cards', 'catalogue_requests', 'catalogue_reviews', 'products', 'orders', 'order_items', 'shipments')
order by 1;

select event_object_table, trigger_name
from information_schema.triggers
where event_object_schema = 'public'
order by 1, 2;

select tablename, policyname, cmd, roles::text as roles
from pg_policies
where schemaname = 'public'
  and tablename in ('catalogue_cards', 'catalogue_requests', 'catalogue_reviews', 'products', 'orders', 'order_items', 'shipments')
order by 1, 2;

select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'service_role')
  and table_name in ('catalogue_cards', 'products', 'orders', 'order_items', 'shipments')
order by table_name, grantee, privilege_type;

select coalesce(source, '(none)') as source,
       case
         when source_id like 'tcgdex:en:%' then 'tcgdex:en'
         when source_id like 'tcgdex:ja:%' then 'tcgdex:ja'
         when source_id like 'tcgdex:ko:%' then 'tcgdex:ko'
         when source_id like 'tcgdex:zh-cn:%' then 'tcgdex:zh-cn'
         when source_id like 'tcgdex:zh-tw:%' then 'tcgdex:zh-tw'
         when source_id like 'tcgdex:zh:%' then 'tcgdex:zh'
         when source_id is null then '(no provider id)'
         else left(source_id, 32)
       end as provider_prefix,
       count(*) as cards
from public.catalogue_cards
group by 1, 2
order by cards desc;

select coalesce(language, '(blank)') as listing_language, count(*) as listings
from public.products
group by 1
order by listings desc;

select count(*) as duplicate_identities
from (
  select identity_key
  from public.catalogue_cards
  group by identity_key
  having count(*) > 1
) duplicated;

rollback;

-- POST
begin;

create or replace function pg_temp.catalogue_language(value text)
returns text
language sql
immutable
as $$
  select case regexp_replace(lower(trim(coalesce(value, ''))), '\s+', ' ', 'g')
    when '' then null
    when 'en' then 'English'
    when 'eng' then 'English'
    when 'english' then 'English'
    when 'ja' then 'Japanese'
    when 'jp' then 'Japanese'
    when 'jpn' then 'Japanese'
    when 'japanese' then 'Japanese'
    when 'ko' then 'Korean'
    when 'kor' then 'Korean'
    when 'korean' then 'Korean'
    when 'fr' then 'French'
    when 'fra' then 'French'
    when 'french' then 'French'
    when 'de' then 'German'
    when 'deu' then 'German'
    when 'ger' then 'German'
    when 'german' then 'German'
    when 'es' then 'Spanish'
    when 'spa' then 'Spanish'
    when 'spanish' then 'Spanish'
    when 'it' then 'Italian'
    when 'ita' then 'Italian'
    when 'italian' then 'Italian'
    when 'pt' then 'Portuguese'
    when 'por' then 'Portuguese'
    when 'portuguese' then 'Portuguese'
    when 'zh-cn' then 'Simplified Chinese'
    when 'zh-hans' then 'Simplified Chinese'
    when 'simplified chinese' then 'Simplified Chinese'
    when 'chinese simplified' then 'Simplified Chinese'
    when 'zh-tw' then 'Traditional Chinese'
    when 'zh-hk' then 'Traditional Chinese'
    when 'zh-hant' then 'Traditional Chinese'
    when 'traditional chinese' then 'Traditional Chinese'
    when 'chinese traditional' then 'Traditional Chinese'
    else null
  end;
$$;

select 'catalogue_cards' as table_name, count(*) as rows from public.catalogue_cards
union all select 'products', count(*) from public.products
union all select 'orders', count(*) from public.orders
union all select 'order_items', count(*) from public.order_items
union all select 'shipments', count(*) from public.shipments;

select md5(string_agg(md5(id::text || '|' || slug), '' order by id)) as slug_fingerprint
from public.catalogue_cards;

select md5(string_agg(md5(id::text || '|' || coalesce(image_url, '') || '|' || coalesce(back_image_url, '')), '' order by id)) as photograph_fingerprint
from public.products;

select md5(string_agg(md5(id::text || '|' || price_pence::text), '' order by id)) as price_fingerprint
from public.products;

select md5(string_agg(md5(id::text || '|' || stock::text || '|' || active::text), '' order by id)) as stock_fingerprint
from public.products;

select md5(string_agg(md5(id::text || '|' || coalesce(catalogue_id::text, '')), '' order by id)) as catalogue_link_fingerprint
from public.products;

select md5(string_agg(md5(id::text), '' order by id)) as order_id_fingerprint
from public.orders;

select md5(string_agg(md5(id::text || '|' || status || '|' || total_pence::text || '|' || stripe_session_id), '' order by id)) as payment_fingerprint
from public.orders;

select md5(string_agg(md5(
  id::text || '|' || order_id::text || '|' || coalesce(product_id::text, '') || '|' || quantity::text || '|' || unit_price_pence::text
), '' order by id)) as order_item_fingerprint
from public.order_items;

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'f'
  and connamespace = 'public'::regnamespace
order by 1, 2;

select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('catalogue_cards', 'catalogue_requests', 'catalogue_reviews', 'products', 'orders', 'order_items', 'shipments')
order by 1;

select event_object_table, trigger_name
from information_schema.triggers
where event_object_schema = 'public'
order by 1, 2;

select tablename, policyname, cmd, roles::text as roles
from pg_policies
where schemaname = 'public'
  and tablename in ('catalogue_cards', 'catalogue_requests', 'catalogue_reviews', 'products', 'orders', 'order_items', 'shipments')
order by 1, 2;

select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'service_role')
  and table_name in ('catalogue_cards', 'products', 'orders', 'order_items', 'shipments')
order by table_name, grantee, privilege_type;

select count(*) as duplicate_identities
from (
  select identity_key
  from public.catalogue_cards
  group by identity_key
  having count(*) > 1
) duplicated;

select count(*) as unknown_language_cards
from public.catalogue_cards
where language is null;

select count(*) as english_without_en_provider
from public.catalogue_cards
where language = 'English'
  and not (source = 'tcgdex' and source_id like 'tcgdex:en:%');

select count(*) as wrong_language_still_attached
from public.products
join public.catalogue_cards on catalogue_cards.id = products.catalogue_id
where pg_temp.catalogue_language(catalogue_cards.language) is not null
  and pg_temp.catalogue_language(products.language) is not null
  and pg_temp.catalogue_language(catalogue_cards.language) <> pg_temp.catalogue_language(products.language);

select count(*) as detached_for_review
from public.products
where catalogue_id is null
  and catalogue_id_before is not null;

select count(*) as clash_reviews
from public.catalogue_reviews
where reason = 'The listing language does not match the catalogue card. The listing was kept, and it was removed from that catalogue card.';

select is_nullable as catalogue_id_accepts_null
from information_schema.columns
where table_schema = 'public'
  and table_name = 'products'
  and column_name = 'catalogue_id';

rollback;
