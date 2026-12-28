-- Rollback for listing templates. Keep this additive table in place during an
-- application rollback wherever possible. Drop it only with a separate approval.
-- This file does not change products, orders, postage, commission, or catalogue rows.

begin;

drop table if exists public.listing_templates;

commit;
