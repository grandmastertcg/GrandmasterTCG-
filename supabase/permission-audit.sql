-- Read-only shop permission audit. Run the whole file with ON_ERROR_STOP.
-- It changes nothing. An empty run means the public shop tables match the intended privileges.
-- Future shop migrations must enable row level security on every new public table,
-- grant only the server privileges that table needs to service_role, and grant nothing to anon or authenticated.
-- Do not grant TRUNCATE. Do not change supabase_admin; Supabase reserves that role and its default privileges.

do $audit$
declare
  problem text;
begin
  select string_agg(format('%s %s %s', c.relname, role_name, priv), ', ' order by c.relname, role_name, priv)
    into problem
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join (values ('anon'), ('authenticated')) as roles(role_name)
  cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) as privileges(priv)
  where n.nspname = 'public'
    and c.relkind = 'r'
    and has_table_privilege(role_name, c.oid, priv);
  if problem is not null then
    raise exception 'Shop permission audit failed: public role can use %', problem;
  end if;

  select string_agg(c.relname, ', ' order by c.relname)
    into problem
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and has_table_privilege('service_role', c.oid, 'TRUNCATE');
  if problem is not null then
    raise exception 'Shop permission audit failed: service_role can truncate %', problem;
  end if;

  if to_regclass('public.products') is not null and has_table_privilege('service_role', 'public.products', 'DELETE') then
    raise exception 'Shop permission audit failed: service_role can delete products';
  end if;
  if to_regclass('public.products') is not null and not has_table_privilege('service_role', 'public.products', 'UPDATE') then
    raise exception 'Shop permission audit failed: service_role cannot update products';
  end if;
  if to_regclass('public.products') is not null
     and exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'products' and column_name = 'business_address'
     )
     and has_column_privilege('anon', 'public.products', 'business_address', 'SELECT') then
    raise exception 'Shop permission audit failed: anon can read business_address';
  end if;

  select string_agg(c.relname, ', ' order by c.relname)
    into problem
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity = false;
  if problem is not null then
    raise exception 'Shop permission audit failed: row level security is off for %', problem;
  end if;

  select string_agg(d.defaclacl::text, ', ')
    into problem
  from pg_default_acl d
  join pg_roles r on r.oid = d.defaclrole
  left join pg_namespace n on n.oid = d.defaclnamespace
  where r.rolname = 'postgres'
    and d.defaclobjtype = 'r'
    and n.nspname = 'public'
    and d.defaclacl::text ~ '(anon|authenticated|service_role)=';
  if problem is not null then
    raise exception 'Shop permission audit failed: future tables created by postgres inherit %', problem;
  end if;

  if to_regprocedure('public.rate_limit_take(text, integer, integer)') is not null then
    if has_function_privilege('anon', 'public.rate_limit_take(text, integer, integer)', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.rate_limit_take(text, integer, integer)', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a public role can execute rate_limit_take';
    end if;
    if not has_function_privilege('service_role', 'public.rate_limit_take(text, integer, integer)', 'EXECUTE') then
      raise exception 'Shop permission audit failed: service_role cannot execute rate_limit_take';
    end if;
  end if;

  if to_regprocedure('public.market_search_acquire_slot()') is not null then
    if has_function_privilege('anon', 'public.market_search_acquire_slot()', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.market_search_acquire_slot()', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a public role can take a marketplace search slot';
    end if;
    if not has_function_privilege('service_role', 'public.market_search_acquire_slot()', 'EXECUTE') then
      raise exception 'Shop permission audit failed: service_role cannot take a marketplace search slot';
    end if;
  end if;

  if to_regprocedure('public.market_search_request_guard()') is not null then
    if not has_function_privilege('anon', 'public.market_search_request_guard()', 'EXECUTE')
       or not has_function_privilege('authenticated', 'public.market_search_request_guard()', 'EXECUTE')
       or not has_function_privilege('authenticator', 'public.market_search_request_guard()', 'EXECUTE')
       or not has_function_privilege('service_role', 'public.market_search_request_guard()', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a PostgREST role cannot run the marketplace search guard';
    end if;
  end if;

  if to_regprocedure('public.market_search(jsonb)') is not null then
    if has_function_privilege('anon', 'public.market_search(jsonb)', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.market_search(jsonb)', 'EXECUTE')
       or has_function_privilege('anon', 'public.market_offer(public.products, public.catalogue_cards)', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.market_offer(public.products, public.catalogue_cards)', 'EXECUTE')
       or has_function_privilege('anon', 'public.market_facets(text)', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.market_facets(text)', 'EXECUTE')
       or has_function_privilege('anon', 'public.market_rails()', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.market_rails()', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a public role can execute market search';
    end if;
    if not has_function_privilege('service_role', 'public.market_search(jsonb)', 'EXECUTE')
       or not has_function_privilege('service_role', 'public.market_offer(public.products, public.catalogue_cards)', 'EXECUTE') then
      raise exception 'Shop permission audit failed: service_role cannot execute market search';
    end if;
  end if;

  if to_regprocedure('public.market_text_ids(text[])') is not null then
    if has_function_privilege('anon', 'public.market_text_ids(text[])', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.market_text_ids(text[])', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a public role can execute market text search';
    end if;
    if not has_function_privilege('service_role', 'public.market_text_ids(text[])', 'EXECUTE') then
      raise exception 'Shop permission audit failed: service_role cannot execute market text search';
    end if;
  end if;

  if to_regprocedure('public.market_directories()') is not null then
    if has_function_privilege('anon', 'public.market_directories()', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.market_directories()', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a public role can execute market directories';
    end if;
    if not has_function_privilege('service_role', 'public.market_directories()', 'EXECUTE') then
      raise exception 'Shop permission audit failed: service_role cannot execute market directories';
    end if;
  end if;

  declare
    offer_fn text;
  begin
    foreach offer_fn in array array[
      'public.offer_try_accept(uuid, integer)',
      'public.take_listing_stock(uuid, integer, uuid)',
      'public.take_listing_stock(uuid, integer, uuid, text)',
      'public.checkout_hold_count(uuid, text)',
      'public.checkout_reserve_basket(text, timestamptz, jsonb, uuid)',
      'public.checkout_release_session(text)',
      'public.checkout_release_expired()',
      'public.checkout_mark_taken(text, uuid)',
      'public.offer_is_reserved(uuid)',
      'public.offer_reserved_count(uuid, uuid)',
      'public.market_available_stock(uuid, integer)',
      'public.market_hold_counts()',
      'public.offer_place(uuid, uuid, uuid, integer, integer, timestamptz, boolean)',
      'public.offer_begin_payment(uuid, uuid)',
      'public.offer_bind_payment(uuid, text, uuid)',
      'public.offer_release_payment(uuid)',
      'public.offer_release_session(text)',
      'public.apply_seller_debt(uuid, text, text, integer, uuid, text, text)',
      'public.risk_reserve(jsonb, integer, integer)'
    ]
    loop
      if to_regprocedure(offer_fn) is null then continue; end if;
      if has_function_privilege('anon', offer_fn, 'EXECUTE')
         or has_function_privilege('authenticated', offer_fn, 'EXECUTE') then
        raise exception 'Shop permission audit failed: a public role can execute %', offer_fn;
      end if;
      if not has_function_privilege('service_role', offer_fn, 'EXECUTE') then
        raise exception 'Shop permission audit failed: service_role cannot execute %', offer_fn;
      end if;
    end loop;
  end;

  if to_regprocedure('public.consume_admin_step_up(uuid,uuid,text,text)') is not null then
    if has_function_privilege('anon', 'public.consume_admin_step_up(uuid,uuid,text,text)', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.consume_admin_step_up(uuid,uuid,text,text)', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a public role can execute consume_admin_step_up';
    end if;
    if not has_function_privilege('service_role', 'public.consume_admin_step_up(uuid,uuid,text,text)', 'EXECUTE') then
      raise exception 'Shop permission audit failed: service_role cannot execute consume_admin_step_up';
    end if;
  end if;

  if to_regprocedure('public.support_lookup(text,text)') is not null then
    if has_function_privilege('anon', 'public.support_lookup(text,text)', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.support_lookup(text,text)', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a public role can execute support_lookup';
    end if;
    if not has_function_privilege('service_role', 'public.support_lookup(text,text)', 'EXECUTE') then
      raise exception 'Shop permission audit failed: service_role cannot execute support_lookup';
    end if;
  end if;

  if to_regprocedure('public.catalogue_identity_guard()') is not null then
    if has_function_privilege('anon', 'public.catalogue_identity_guard()', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.catalogue_identity_guard()', 'EXECUTE') then
      raise exception 'Shop permission audit failed: a public role can execute the catalogue identity guard';
    end if;
    if not has_function_privilege('service_role', 'public.catalogue_identity_guard()', 'EXECUTE') then
      raise exception 'Shop permission audit failed: service_role cannot execute the catalogue identity guard';
    end if;
  end if;
end
$audit$;
