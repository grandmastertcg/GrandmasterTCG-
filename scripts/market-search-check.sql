-- Local checks for marketplace search. Not for production.

insert into public.catalogue_cards (id, game, name, set_name, set_code, card_number, rarity, finish, edition, product_type, slug, language)
values
  ('10000000-0000-4000-8000-000000000001', 'Pokémon', 'Pikachu', 'Paldea Evolved', 'PAL', '025/193', 'Common', 'Non-foil', '', 'single', 'pikachu-en', 'English'),
  ('10000000-0000-4000-8000-000000000002', 'Pokémon', 'Pikachu', 'Paldea Evolved', 'PAL', '025/193', 'Common', 'Holofoil', '', 'single', 'pikachu-en-holo', 'English'),
  ('10000000-0000-4000-8000-000000000003', 'Pokémon', 'Pikachu', 'Paldea Evolved', 'PAL', '025/193', 'Common', 'Non-foil', '', 'single', 'pikachu-ja', 'Japanese');

insert into public.products (id, name, game, set_name, card_number, rarity, condition, price_pence, stock, seller_id, seller_name, language, catalogue_id, active, grader, grade, description)
values
  ('20000000-0000-4000-8000-000000000001', 'Pikachu', 'Pokémon', 'Paldea Evolved', '025/193', 'Common', 'Near Mint (NM)', 150, 4, '30000000-0000-4000-8000-000000000001', 'Ada', 'English', '10000000-0000-4000-8000-000000000001', true, null, null, null),
  ('20000000-0000-4000-8000-000000000002', 'Pikachu', 'Pokémon', 'Paldea Evolved', '025/193', 'Common', 'Lightly Played (LP)', 120, 2, '30000000-0000-4000-8000-000000000002', 'Bea', 'English', '10000000-0000-4000-8000-000000000001', true, null, null, null),
  ('20000000-0000-4000-8000-000000000003', 'Pikachu', 'Pokémon', 'Paldea Evolved', '025/193', 'Common', 'Near Mint (NM)', 400, 1, '30000000-0000-4000-8000-000000000003', 'Cho', 'English', '10000000-0000-4000-8000-000000000002', true, null, null, null),
  ('20000000-0000-4000-8000-000000000004', 'Pikachu', 'Pokémon', 'Paldea Evolved', '025/193', 'Common', 'Near Mint (NM)', 900, 1, '30000000-0000-4000-8000-000000000004', 'Dai', 'Japanese', '10000000-0000-4000-8000-000000000003', true, null, null, null),
  ('20000000-0000-4000-8000-000000000005', 'Pikachu', 'Pokémon', 'Paldea Evolved', '025/193', 'Common', 'Near Mint (NM)', 80, 3, '30000000-0000-4000-8000-000000000005', 'Eve', 'English', null, true, null, null, null),
  ('20000000-0000-4000-8000-000000000006', 'Pikachu', 'Pokémon', 'Paldea Evolved', '025/193', 'Common', 'Near Mint (NM)', 50, 0, '30000000-0000-4000-8000-000000000001', 'Ada', 'English', '10000000-0000-4000-8000-000000000001', true, null, null, null),
  ('20000000-0000-4000-8000-000000000007', 'Pikachu', 'Pokémon', 'Paldea Evolved', '025/193', 'Common', 'Near Mint (NM)', 70, 1, '30000000-0000-4000-8000-000000000001', 'Ada', 'English', '10000000-0000-4000-8000-000000000001', false, null, null, null),
  ('20000000-0000-4000-8000-000000000008', 'Giovanni''s Charisma', 'Pokémon', 'Destined Rivals', '123/180', 'Uncommon', 'Near Mint (NM)', 250, 1, '30000000-0000-4000-8000-000000000002', 'Bea', 'English', null, true, null, null, null),
  ('20000000-0000-4000-8000-000000000009', 'Paldea Evolved Booster Box', 'Pokémon', 'Paldea Evolved', '', '', 'Near Mint (NM)', 9000, 2, '30000000-0000-4000-8000-000000000001', 'Ada', 'English', null, true, null, null, 'Sealed booster box'),
  ('20000000-0000-4000-8000-000000000010', 'Pikachu', 'Pokémon', 'Paldea Evolved', '025/193', 'Common', 'Near Mint (NM)', 2000, 1, '30000000-0000-4000-8000-000000000006', 'Fay', 'English', '10000000-0000-4000-8000-000000000001', true, 'PSA', '10', null),
  ('20000000-0000-4000-8000-000000000011', 'Base Card', 'Football', 'Premier', '1', 'Common', 'Near Mint (NM)', 300, 5, '30000000-0000-4000-8000-000000000002', 'Bea', 'English', null, true, null, null, null);

insert into public.products (name, game, set_name, card_number, condition, price_pence, stock, language, seller_name)
select 'Sort Card ' || n, 'Pokémon', 'Sort Set', lpad(n::text, 3, '0'), 'Near Mint (NM)', (n % 5) * 100, 1, 'English', 'Ada'
from generate_series(1, 30) as n;

do $$
declare
  found jsonb;
  page_one jsonb;
  page_two jsonb;
  ids jsonb;
begin
  found := public.market_search('{"q":"Giovanni","pageSize":24}'::jsonb);
  if (found->>'totalListings')::int <> 1 or found->'groups'->0->>'key' not like 'listing:%' then
    raise exception 'Giovanni search failed: %', found;
  end if;

  found := public.market_search('{"q":"Pikachu 025","pageSize":24}'::jsonb);
  if (found->>'totalGroups')::int <> 4 then
    raise exception 'Name and number search should keep finish, language, and the manual copy apart: %', found->>'totalGroups';
  end if;
  if exists (
    select 1 from jsonb_array_elements(found->'groups') group_row
    where (group_row->'product'->>'catalogue_id') = '10000000-0000-4000-8000-000000000001'
      and (group_row->>'listings')::int <> 3
  ) then
    raise exception 'The English non-foil sellers, including the graded copy, were not grouped';
  end if;
  if exists (
    select 1 from jsonb_array_elements(found->'groups') group_row
    where (group_row->'product'->>'id') in ('20000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000007')
  ) then
    raise exception 'Unavailable listings were searchable';
  end if;

  found := public.market_search('{"q":"Pikachu","language":"Japanese","pageSize":24}'::jsonb);
  if (found->>'totalListings')::int <> 1 or found->'groups'->0->'product'->>'language' <> 'Japanese' then
    raise exception 'Language filter failed: %', found;
  end if;

  found := public.market_search('{"lane":"graded","pageSize":24}'::jsonb);
  if (found->>'totalListings')::int <> 1 or found->'groups'->0->'product'->>'grader' <> 'PSA' then
    raise exception 'Graded filter failed: %', found;
  end if;

  found := public.market_search('{"lane":"sealed","pageSize":24}'::jsonb);
  if (found->>'totalListings')::int <> 1 then
    raise exception 'Sealed filter failed: %', found->>'totalListings';
  end if;

  found := public.market_search('{"lane":"sports","pageSize":24}'::jsonb);
  if (found->>'totalListings')::int <> 1 or found->'groups'->0->'product'->>'game' <> 'Football' then
    raise exception 'Sports filter failed: %', found;
  end if;

  found := public.market_search('{"minPence":100,"maxPence":150,"q":"Pikachu","pageSize":24}'::jsonb);
  if exists (
    select 1 from jsonb_array_elements(found->'groups') group_row
    where (group_row->>'low')::int < 100 or (group_row->'product'->>'price_pence')::int > 150
  ) then
    raise exception 'Price filter failed';
  end if;

  page_one := public.market_search('{"q":"Sort Card","sort":"price-asc","page":1,"pageSize":24}'::jsonb);
  page_two := public.market_search('{"q":"Sort Card","sort":"price-asc","page":2,"pageSize":24}'::jsonb);
  if (page_one->>'totalGroups')::int <> 30 or jsonb_array_length(page_one->'groups') <> 24 or jsonb_array_length(page_two->'groups') <> 6 then
    raise exception 'Pagination counts failed';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(page_one->'groups') first_page
    join jsonb_array_elements(page_two->'groups') second_page on first_page->>'key' = second_page->>'key'
  ) then
    raise exception 'A card appeared on two pages';
  end if;

  ids := public.market_search('{"ids":["20000000-0000-4000-8000-000000000006","20000000-0000-4000-8000-000000000007"]}'::jsonb);
  if jsonb_array_length(ids->'products') <> 1 or (ids->'products'->0->>'stock')::int <> 0 then
    raise exception 'Basket lookup should return the active empty listing and hide the inactive one';
  end if;

  if has_function_privilege('anon', 'public.market_search(jsonb)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.market_search(jsonb)', 'EXECUTE')
     or has_function_privilege('public', 'public.market_search(jsonb)', 'EXECUTE') then
    raise exception 'Visitors can execute market search';
  end if;
  if not has_function_privilege('service_role', 'public.market_search(jsonb)', 'EXECUTE') then
    raise exception 'The server cannot execute market search';
  end if;
end
$$;
