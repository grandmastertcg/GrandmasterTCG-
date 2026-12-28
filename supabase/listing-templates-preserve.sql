-- Application rollback for listing templates.
-- Keep public.listing_templates in place so saved seller templates are preserved.
-- Do not drop the table unless a separate approval authorises listing-templates-rollback.sql.
-- This file does not change products, orders, postage, commission, or catalogue rows.

select 'listing_templates preserved' as rollback_action;
