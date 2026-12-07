select (public.market_search('{"listing":"20000000-0000-4000-8000-000000000001"}'::jsonb)->'group'->>'listings') as listings,
       (public.market_search('{"listing":"20000000-0000-4000-8000-000000000001"}'::jsonb)->'group'->'product'->>'id') as cheapest;
