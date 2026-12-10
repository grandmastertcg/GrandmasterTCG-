-- Adds a rarity label to private collection and wishlist rows.
-- It does not change products, catalogue_cards, orders, postage, commission, Stripe, or the catalogue import.
-- Existing rows stay blank. A blank rarity is not the same as the explicit choice Unknown.
-- Run this once, as one transaction, before the application that reads the column is deployed.
-- The current application ignores the new column. The market search change is supabase/rarity-search.sql.

begin;

alter table public.collection_items
  add column if not exists rarity text not null default '';

alter table public.wishlist_items
  add column if not exists rarity text not null default '';

commit;
