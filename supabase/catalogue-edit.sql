-- Admin edits and merges for catalogue cards. Additive only.
-- A merged card keeps its provider id and points at the card that replaced it.
-- Seller listings, photos, stock and prices are not changed by these columns.

alter table public.catalogue_cards
  add column if not exists edited_at timestamptz;

alter table public.catalogue_cards
  add column if not exists merged_into uuid references public.catalogue_cards(id) on delete set null;
