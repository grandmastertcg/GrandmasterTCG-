-- Revert the marketplace search functions after the application no longer calls market_search.
-- This does not change listings, orders, stock, prices, payouts, stripe_events, or rate_limits.

drop function if exists public.market_search(jsonb);
drop function if exists public.market_text_ids(text[]);
drop function if exists public.market_rails();
drop function if exists public.market_facets(text);
drop function if exists public.market_offer(public.products, public.catalogue_cards);
drop function if exists public.market_tokens_match(text, text, text[]);
drop function if exists public.market_sealed(text, text, text);
drop function if exists public.market_catalogue_doc(text, text, text, text, text, text, text);
drop function if exists public.market_product_doc(text, text, text, text, text, text, text, text);
drop function if exists public.market_same_language(text, text);
drop function if exists public.market_language(text);
drop function if exists public.market_like_pattern(text);
drop function if exists public.market_fold(text);

drop index if exists public.catalogue_cards_market_trgm_idx;
drop index if exists public.products_market_trgm_idx;
drop index if exists public.products_available_seller_idx;
drop index if exists public.products_available_game_price_idx;
drop index if exists public.products_available_created_idx;
drop index if exists public.products_available_catalogue_idx;
drop index if exists public.products_available_price_idx;
