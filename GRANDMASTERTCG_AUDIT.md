# GrandmasterTCG production audit

Updated 7 December 2026. The security migration, catalogue language migration, Stripe webhook event tracking, and request limits are live. This does not claim that every legal or payment question is settled.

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

## Request limits and security headers

`supabase/rate-limits.sql` was applied once, as one transaction, after the backup below was restored locally and matched the live shop. `supabase/permission-audit.sql` then passed. `public.rate_limits` has row-level security and an index on `reset_at`. `anon`, `authenticated`, and `PUBLIC` cannot read or change the table and cannot execute `rate_limit_take`. `service_role` can execute it and can select, insert, update, and delete rows. It cannot truncate the table. The function ACL is owner and `service_role` only.

The migration did not change listings, orders, prices, stock, catalogue reviews, or Stripe event rows. Afterwards the shop still had 44 products, 44 pending catalogue reviews, 0 catalogue cards, 0 orders, and 0 Stripe event rows. The price, stock, photograph, and catalogue-link fingerprints matched the backup. No event row was failed or left processing.

The application commit is `ed5db0e` (`Limit repeated shop requests and keep Stripe Checkout, wallets, and sign-in reachable.`). Vercel reported that commit deployed: https://vercel.com/grandtcg/grandmaster-tcg/3XuMYiq1gS5DsmayvMeqkVfUsfHQ. The live site sends the new headers.

Login, registration, and password reset stay on Supabase Auth. Supabase counts password sign-ins on `/auth/v1/token` at 150 requests per 5 minutes per IP address, and sign-up, resend, and password recovery at 30 requests per 5 minutes per IP address, with a further 60 second gap for the same person. The built-in email sender is 2 emails per hour for the project unless a custom mail provider is configured. Those settings were not changed, and this check did not confirm whether a custom mail provider is set. The shop has no contact form. The orders address is a mail link.

The shop limits checkout, checkout confirmation, photo uploads, listing creation and edits, CSV imports, catalogue search, a seller’s catalogue import, catalogue requests, the shop’s catalogue import, public market reads, and payout onboarding. Stripe webhooks and both scheduled jobs are not counted. A signed-in action is counted for that account. A public read uses the address Vercel sets in `x-vercel-forwarded-for` or `x-real-ip`, stored as a 24-character hash. The address itself is not stored. A browser-supplied `x-forwarded-for` value is ignored. A full bucket returns HTTP 429 with `Retry-After`. A missing limit function still allows the request, so an older deploy does not stop checkout. Any other database error returns HTTP 503 and does not skip the limit.

About one call in a hundred deletes at most 10 rows whose window ended more than a day earlier. That lookup uses `rate_limits_reset_idx`. The request itself updates one row. A row from the last day is kept. Two simultaneous claims of a one-request window on the local database produced one acceptance and one refusal, and the stored count was 2.

Reviewed and left in place: server checks of the bearer session, `admin_users` on administrator routes, listing changes limited to `seller_id`, checkout confirmation limited to `buyer_id`, and the buyer’s address shown only to the seller of that parcel. Business listings still return the legal name, address, and contact. The public market does not return those fields, customer addresses, private emails, payment details, Stripe account ids, or the catalogue backup column. The seller account id remains because the basket uses it to stop a seller buying their own card. Administrator routes still return the buyer email to the shop. Catalogue search text can no longer add extra filter clauses. There is no raw HTML insertion. API calls use the bearer token rather than a cookie.

Photo uploads already reject anything that is not a JPG, PNG, or WebP under 4 MB. They now remove camera location, comments, and embedded text before the file is stored. CSV imports stay at 2 MB and 200 cards. A repeated SKU for the same seller updates that listing. A cell that starts with a spreadsheet formula is left out, and the other rows are kept.

Every response sends a content security policy, HSTS, frame denial, `nosniff`, and a strict referrer policy. Camera, microphone, and location are off. The payment feature is allowed for this site, `https://js.stripe.com`, and `https://checkout.stripe.com`, so Apple Pay and Google Pay are not switched off. Checkout, card authentication (`https://hooks.stripe.com`), and Connect onboarding stay allowed. Supabase sign-in is allowed over HTTPS and WebSocket. Card pictures may load from any HTTPS address, which covers TCGdex and existing seller photos. Hosted Checkout is a normal navigation to Stripe. No live payment, refund, transfer, or Stripe onboarding was started. Stripe settings, commission, postage, and the payout schedule were not changed.

Live checks after the deployment, without a payment and without a burst of requests:

- The homepage loaded 44 cards and 44 listings, and all 60 pictures on that page loaded.
- Searching for Giovanni showed 1 card and 1 listing.
- The sign-in page loaded. The existing signed-in session opened the seller dashboard, including catalogue search and the seller’s listings.
- One catalogue search for Pikachu returned matching cards. None were imported.
- A signed-out photo upload and a signed-out listings request were rejected. A signed-in upload of a text file was rejected with “Use a JPG, PNG or WebP photo under 4 MB.” and no photo address was returned.
- The public product list returned 44 listings and did not include legal name, postal address, contact email, or the catalogue backup column.
- The production headers matched the policy above.
- A read-only database check then showed 5 limit rows, 0 raw IP addresses, 4 hashed address rows, 1 account row, and a highest count of 3. That is inside the public-read allowance of 300 in 5 minutes. Stripe event rows were still 0.

Local checks on 7 December 2026, before the migration:

- `scripts/security-phase-check.ts` passed, including hashed addresses, the 503 failure rule, the small cleanup, and the permission audit.
- Two overlapping local database sessions were tested, as above.
- `scripts/permission-audit.ts`, `scripts/security-grants-db-test.ts`, `scripts/catalogue-language-db-test.ts`, `scripts/audit-stage-check.ts`, and `scripts/stripe-events-check.ts` passed.
- TypeScript completed with no errors.
- `npx next build` completed. The homepage bundle stayed 9.69 kB / 181 kB.

If the application has to be reverted, revert it first and confirm the deployed code no longer calls `rate_limit_take` before running `supabase/rate-limits-rollback.sql`. Dropping the function while this application is deployed turns the limits off, because a missing function allows the request. The rollback does not touch listings, orders, stock, prices, payouts, or `stripe_events`. Keep `stripe_events` even if this application is reverted.

Fresh backup, restored locally and matched to the live counts and fingerprints before the migration:

`C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261207-221154.dump`

## PostCSS upgrade plan

This is separate from the request-limit release. Next.js was not upgraded.

`npm ls` shows `postcss@8.4.31` nested under `next@15.5.29`. `npm audit` on 7 December 2026 reports these PostCSS advisories, and the only offered fix is `next@16.5.1`, a major upgrade:

- GHSA-qx2v-qp2m-jg93, moderate, affected below 8.5.10. CSS stringify does not escape `</style>`. A site that parses untrusted CSS and puts the result inside a style tag can be cross-site scripted. Fixed in 8.5.10.
- GHSA-6g55-p6wh-862q, high, affected at or below 8.5.11. An attacker-controlled `sourceMappingURL` comment can make PostCSS read a local file while compiling CSS. Fixed in 8.5.12.
- GHSA-r28c-9q8g-f849, high, affected below 8.5.18. A later path-traversal gap can disclose a `.map` file. Fixed in 8.5.18.
- GHSA-fxqj-rqcc-2cmp, moderate, affected at or below 8.5.22. The file-read fix is incomplete when PostCSS has no `from` path, and a `.map` file can still be read. Fixed in 8.5.23.

These run when PostCSS compiles CSS. Visitors cannot submit CSS to this shop, and the live site compiles only the project’s own styles. The current shop is not exposed to these as a visitor attack. They remain a real dependency finding for any future tool that compiles untrusted CSS.

No Next.js 15 release through 15.5.29 pins a fixed PostCSS. The 15.x backport that would move it to 8.5.23 was not merged. Stay on 15.5.29. When a Next.js 15 release depends on PostCSS 8.5.23 or newer, upgrade inside the 15 line, then rerun the shop tests, TypeScript, and the production build. Do not move to Next.js 16 only to clear this audit.

Git history has no `sk_live_`, `rk_live_`, `whsec_`, or `sk_test_` text, and no tracked environment file. The service-role key and Stripe secrets remain server environment variables.

## Remaining priorities

- Ask a data-protection adviser about the earlier public read of business seller details.
- Add the legal name and address to the terms when those details are supplied.
- Import another card language only after a separate decision.
- Keep running `supabase/permission-audit.sql` after each shop migration.
