# GrandmasterTCG production audit

Updated 7 December 2026. The security migration, catalogue language migration, and Stripe webhook event tracking are live. This does not claim that every legal or payment question is settled.

## Production security

`supabase/security-grants.sql` was applied once to the live PostgreSQL 17.12 database. A later read-only run of `supabase/permission-audit.sql` passed, including after the catalogue migration.

Effective privileges on the existing public shop tables:

- `anon` and `authenticated` cannot select, insert, update, delete, or truncate those tables.
- `service_role` can update products and cannot delete them or truncate shop tables.
- Row-level security remains enabled.
- The open policy `public can view products` has been removed.
- Tables created later by the `postgres` role in `public` no longer inherit truncate or the other extra privileges for visitor roles.

The `supabase_admin` default privileges in `public` still grant broad access to tables that role creates in the future. Supabase reserves that role. The normal database administrator cannot change those defaults, and no bypass was attempted. Shop migrations run as `postgres` and must enable row-level security and grant only the server privileges they need. `supabase/permission-audit.sql` checks that rule and can be run after future migrations.

## Catalogue language migration

`supabase/catalogue-language.sql` ran once, as one transaction, after production was serving commit `8d82880`. The catalogue table was locked for the migration, and the identity guard is active. The server role can execute that guard. A local copy rejected an identity key that omitted the language and accepted a key that included it. No other card language was imported.

## Deployment

GitHub `main` is `8d82880` (`Keep shop tables private and let the server enforce catalogue identity.`), which includes the earlier commit `4858116`. Vercel reported that commit as successfully deployed. https://grandmastertcg.co.uk is serving that application: `robots.txt` includes the private-page rules, and the public product API returns the current listings.

Backups, passwords, environment files, and customer records were not committed.

## Backup

A fresh backup was taken before the security change and restored into a separate local database. It was not restored into the live database.

`C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261207-174052.dump`

The file contains the shop schema, data, privileges, Auth accounts, and Storage metadata. Both photo buckets contained no files. The local restore matched the live counts and the price, stock, photograph, and catalogue-link fingerprints. The same backup file was still present before the catalogue migration.

## PRE and POST

Both checks were taken on 7 December 2026. Nothing in these counts changed during the catalogue migration.

| Check | Before | After |
|---|---|---|
| Catalogue cards | 0 | 0 |
| Listings | 44 | 44 |
| English listings | 44 | 44 |
| Linked listings | 0 | 0 |
| Pending reviews | 44 | 44 |
| Orders | 0 | 0 |
| Duplicate identities | 0 | 0 |
| Price fingerprint | `78b04be1084eea40d3c9db9d6953cb95` | Same |
| Stock fingerprint | `6865fb8b7d2b651e9417c6142a8d8016` | Same |
| Photograph fingerprint | `07e8aa2fec60f999577c7a0b34ada600` | Same |
| Identity guard | Absent | Present |
| Public product read | Removed by the security migration | Still removed |

## Live website

Checked on https://grandmastertcg.co.uk without a payment:

- The homepage loaded and showed 44 cards and 44 listings.
- Searching for Giovanni reduced the market to 1 listing.
- Filters, sorting, and the signed-in account were available.
- The signed-in seller page opened. All 44 listings are business sellers, so the page offers both seller types in the editor.
- The public product list does not include legal name, postal address, contact email, or the migration backup column.
- A business listing’s buyer-facing detail endpoint returns a legal name, address, and contact. A signed-out call to the seller listing API is rejected.
- `robots.txt` and `sitemap.xml` respond.

## Outstanding security

`supabase_admin` can still cause a future table it creates in `public` to inherit a full grant, including truncate. Existing shop tables are not in that state.

The public product API still includes the seller account id because the basket uses it to stop someone buying their own listing.

Until the security migration, the public database key could read every product column, including the business identity stored on all 44 listings. Whether that exposure needs any further notice is a question for a data-protection adviser. No seller information was deleted.

## Outstanding legal

The terms still do not print a legal name, postal address, company number, or VAT number. Those details were not invented. The 3.5% commission and £150 cap are unchanged. Business listings show the seller’s legal name, address, and contact before checkout. Private listings are not given that treatment; there are currently no private listings.

## Tests not completed

No live charge, refund, or seller transfer was made. Stripe settings and the payout schedule were not changed. A new listing was not created. The catalogue has no cards yet, so catalogue matching had nothing to link. Price history has no completed sales to chart. The mobile layout was not measured as a separate viewport. Destructive privilege tests were not run against production. Effective privileges were read with PostgreSQL’s privilege functions instead.

## Payment reliability

`supabase/stripe-events.sql` ran once, as one transaction, after the fresh backup below. It added `public.stripe_events` and did not change listings, prices, stock, orders, commission, postage, or payouts. `supabase/permission-audit.sql` then passed.

The table has row-level security. `anon` and `authenticated` cannot select, insert, update, delete, or truncate it. `service_role` can select, insert, and update it, and cannot delete or truncate it. The table was empty immediately after the migration and was still empty after the live checks: no failed, processing, or processed webhook rows.

The application commit is `38675cc` (`Record each Stripe webhook before a payment is finalised.`). Vercel reported that commit deployed: https://vercel.com/grandtcg/grandmaster-tcg/7sz8R9t1TiMjhEMq22NMxtAFFCCQ. A webhook call with a bad signature was rejected before any event was recorded. A signed-out call to the webhook list was rejected. The homepage loaded 44 cards and 44 listings. The public product list still omits legal name, postal address, contact email, and the catalogue migration backup column.

Local checks before the migration covered a duplicate event id, two claims of the same failed or interrupted row, a second delivery while processing is still underway, a retry that stays incomplete until the work finishes, dispute events arriving out of order, the existing Stripe idempotency keys, separate refunds for two sellers, and the permission audit on a separate local database. TypeScript and `npx next build` passed. The homepage bundle stayed 9.69 kB / 181 kB.

The signed-in admin transactions screen was not opened after deployment. No live charge, refund, transfer, or valid webhook was sent. Stripe settings were not changed. If the application later has to be reverted, keep `public.stripe_events` and its rows. The previous application does not read that table, and the existing Stripe idempotency keys still stop a repeated transfer, reversal, or refund. Do not drop the table as part of an application rollback.

Fresh backup, restored locally and matched to the live counts and fingerprints before the migration:

`C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261207-210321.dump`

## Remaining priorities

- Ask a data-protection adviser about the earlier public read of business seller details.
- Add the legal name and address to the terms when those details are supplied.
- Import another card language only after a separate decision.
- Keep running `supabase/permission-audit.sql` after each shop migration.
