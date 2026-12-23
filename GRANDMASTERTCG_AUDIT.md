# GrandmasterTCG production audit

Updated 9 December 2026. The security migration, catalogue language migration, Stripe webhook event tracking, request limits, marketplace search, the public game, set, and listing pages, the multilingual catalogue structure, and the provider columns for later catalogues are live. No catalogue cards have been imported. Magic downloads stay off because Scryfall’s current guidelines do not separately permit a commission marketplace. Phase 7 seller tools are live. The pause column and shop profiles exist. No existing listing was paused and no shop profile was created by the migration. Phase 8 basket optimisation is live on commit `4d1f88e`. Phase 9, the collection manager, is live on commit `2e065c6`. Phase 10, the beta card scanner, is live on commit `18dc5b2`. Phase 11, offers on individual listings, is live on commit `c22a94c`. `supabase/offers.sql` was applied once after that deployment was Ready. Phase 12, messaging, verified reviews, and moderation, is live on commit `de78e95`. `supabase/trust.sql` was applied once after Vercel reported that deployment Ready. The Phase 14 interface fixes are live on commit `3d31e36`. The reserved-stock search and the finish column are live on commit `80de71b`. Stripe test payments, Search Console, Resend verification, and the Supabase plan are not done. This does not claim that every legal or payment question is settled, and it does not claim that Google has indexed the site. Search Console ownership for the URL-prefix property was verified on 16 December 2026, and that record is at the end of this file. The homepage is indexed. The sentences above describe the position on 9 December 2026.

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

## Marketplace search

Phase 3 is live. The shop commit is `820e0ae`, “Search and page the marketplace without loading every listing.” A follow-up, `ad451c1`, returns an empty seller page when a buyer asks for offers past the last one. The fresh backup is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261207-225820.dump`, 436,654 bytes. It was restored into the separate local database `gmphase3verify` and matched production: 44 listings, 44 catalogue reviews, 0 orders, 0 catalogue cards, 0 Stripe event rows, and 5 request-limit rows. The price, stock, photograph, and catalogue-link fingerprints were `78b04be1084eea40d3c9db9d6953cb95`, `6865fb8b7d2b651e9417c6142a8d8016`, `07e8aa2fec60f999577c7a0b34ada600`, and `12122e813d0e0aca9899de3a54d26c33` before the migration and again afterwards.

The local database `gmsearch` on PostgreSQL 17.12, port 5433, has `supabase/market-search.sql`. That file creates `pg_trgm`, the search helpers, seven indexes, and `market_search(jsonb)`. `anon`, `authenticated`, and `PUBLIC` cannot execute `market_search`, `market_offer`, `market_facets`, `market_rails`, or `market_text_ids`. Only `service_role` can. The functions are `SECURITY INVOKER` and return the public listing fields. They do not return a business legal name, address, contact, or the previous catalogue id. Text helpers that do not read tables omit `search_path` so PostgreSQL can inline them. `market_search` and `market_text_ids` use `search_path = public, extensions` because Supabase installs `pg_trgm` in `extensions`, and `similarity` has to be visible while the function runs. `market_search` sets `work_mem` to 32MB for its own call so the group sort stays in memory.

Search runs in the database before grouping and pagination. A catalogue card groups only when the listing language matches that card. A different language, finish, edition, or printing stays separate because it is a different catalogue card or an unlinked listing. A manually entered listing with no catalogue card stays its own result. Graded and raw copies of the same catalogue card stay one result, and the graded filter removes the raw copies before the count. Out-of-stock and inactive listings are left out of search. The basket asks for its own listing ids, including a copy whose stock has reached zero, so changing page or filters does not drop it. Checkout still reads price, stock, seller, fees, and postage from the database. Commission stays 3.5% with the £150 cap. Postage and payout rules are unchanged. There is no popularity sort. The existing popular-sets rail still counts current listings.

Pagination is 24, 48, or 96 results. The server rejects any other size. Results are ordered with the group key as the tie-breaker. The total is an exact window count over the grouped keys, not an estimate. Page 100 of a 100,000-listing browse took 220 ms, the same band as page 1, so cursor pagination was not added. Filters and the search stay in the address, and an older response cannot replace a newer one.

A result row previews at most 8 seller offers. The counts include every matching seller. The card page and the listing drawer load further offers in pages of 24, with the real listing ids, and a Load more control. Buyers can filter those offers by condition, language, grading company, and grade, and sort them by price, condition, or grade. Completed-parcel and postage sorts apply to the offers already loaded.

If `market_search` is missing, `/api/products` returns HTTP 503 and says marketplace search is not available yet. It does not present 500 listings as the whole shop. Apply the SQL before the app.

The first slow plans were not missing indexes. `EXPLAIN (ANALYZE, BUFFERS)` on the statements inside the search showed a hash join of 100,000 listings to 120 catalogue cards. The listing scan was about 12 ms. Calling `market_language` on every row, which used a regular expression and could not be inlined because of `search_path`, took about 4.9 seconds and wrote a sort of about 6 MB to disk. Carrying the whole product row through that grouping made the function take about 11 seconds. The replacement groups only the id, price, stock, seller, and name, then loads photographs and offer JSON for the 24 groups on the page. Seller counts are calculated for that page only. A name plus collector number uses separate trigram lookups, one for the listing text and one for the catalogue text, so both sides stay indexed. No summary table was added.

Indexes, all partial to active in-stock listings except the catalogue name index:

- `products_available_price_idx` on price and id
- `products_available_created_idx` on created time and id
- `products_available_game_price_idx` on game, price, and id
- `products_available_seller_idx` on seller and price
- `products_available_catalogue_idx` on catalogue id, price, and id
- `products_market_trgm_idx` and `catalogue_cards_market_trgm_idx`, GIN trigram indexes on the lower-case search text

The price index returns 24 priced rows in 0.164 ms. Two trigram conditions for Pikachu and 025 return 499 rows in 3.4 ms. A language index was not added. The language filter on 100,000 rows took about 98 ms without one.

Measured on this Windows laptop, local trust-auth PostgreSQL, one connection, after `ANALYZE`. These are not production timings. The synthetic rows use 12 sellers, repeated names, English, Japanese, Korean, and French, graded and raw copies, sealed boxes, manual listings, and catalogue links. The 100,000-row mixed run leaves most listings ungrouped. A second 100,000-row run attached every listing to 100 English catalogue cards.

| Inventory | Old full read | Old payload | New page, median | New payload |
| --- | ---: | ---: | ---: | ---: |
| 41-row fixture | 3 ms | 3 KB | 9 ms | 37 KB |
| 1,000 mixed | 3–4 ms | 89 KB | 12 ms | 53 KB |
| 10,000 mixed | 6 ms | 894 KB | 30 ms | 44 KB |
| 100,000 mixed | 22–28 ms | 8.9 MB | 216 ms | 44 KB |
| 100,000 linked | 28–39 ms | 8.9 MB | 219 ms | 169 KB |
| 1,000,000 mixed | 220–231 ms | 89.5 MB | 2,740 ms | 44 KB |

On the mixed 100,000-row set, five repeats gave a browse median of 216 ms (215–221), a Giovanni median of 356 ms (353–371) for 27,156 results, and a name plus collector number median of 502 ms (498–507) for 357 results. Page 2 was 205–209 ms. A Japanese filter was 97–99 ms. A price band was 50–52 ms. A set name present on almost every row was 374–448 ms. With every listing linked, Giovanni was 232–245 ms and the name plus number was 139–149 ms. Four overlapping clients on 10,000 rows finished the same script together in 225 ms. The homepage rails call, including the sealed scan, was 249 ms. The earlier function took 10,988 ms, 7,966 ms, and 3,427 ms for browse, Giovanni, and the name plus number. One million mostly ungrouped listings is outside the 500 ms target: browse 2,732–2,760 ms, Giovanni 2,146–2,216 ms, and a name plus number 815–864 ms. That is still one 44 KB page rather than an 89.5 MB download. These figures are PostgreSQL time and the JSON size. The Next.js route was not pointed at this database. No summary table was added. The live shop has 44 listings, where the same query takes about 9 ms.

`scripts/market-search-check.sql` passed again after the final query change: Giovanni, Pikachu plus collector number, language, graded, sealed, sports, price bounds, page 1 and page 2 with no repeated keys, out-of-stock and inactive copies hidden, and the privilege split. A one-card lookup returns the three English non-foil copies and the cheapest listing id. `supabase/permission-audit.sql` passed on this local database after row-level security was enabled on the test tables. `scripts/market-query-check.ts` passed. The earlier security, Stripe event, permission, catalogue language, and audit-stage scripts passed. TypeScript passed. `npx next build` passed: 34 routes, homepage 11.5 kB and 183 kB first load. The result rows were checked in PostgreSQL. The homepage was not loaded against this database in the browser. When the market cannot load, the count says results are unavailable.

Files in the repository for this phase:

- `supabase/market-search.sql` and `supabase/market-search-rollback.sql`
- `supabase/permission-audit.sql`
- `app/api/products/route.ts`, `app/api/catalogue/[slug]/route.ts`, and `app/card/[slug]/card-screen.tsx`
- `app/page.tsx` and `app/globals.css`
- `lib/market-query.ts`
- `scripts/market-search-check.sql`, `scripts/market-listing-check.sql`, and `scripts/market-query-check.ts`

The synthetic load and explain scripts stayed on this computer. They are not part of the deployed shop. No new paid service. `pg_trgm` is a PostgreSQL extension. Supabase did not have it installed; the migration created it in the `extensions` schema. The indexes use the current database storage.

The migration file ran once as a single transaction. The functions were present, and the permission audit passed, but the first search failed because `similarity` lives in `extensions` and the function’s search path was only `public`. A second transaction changed that search path to `public, extensions` for `market_search` and `market_text_ids`. It did not rebuild the indexes and did not change listings. After that correction, a production search reported 44 listings and the Giovanni search reported 1. `anon`, `authenticated`, and `PUBLIC` cannot execute the search functions. `service_role` can.

The Next.js app talks to Supabase, not to a raw PostgreSQL address, so it was not pointed at the local copy. The restored copy was checked in PostgreSQL: 44 active listings, pages of 24 and 20 with no shared keys, Giovanni and “Giovanni 174” each returned one group, English, Near Mint, and Pokémon filters returned all 44, a basket id lookup returned the two requested active listings, and the seller drawer for Giovanni returned one offer. Every current listing is £0.99, so a price sort does not change the displayed price.

Live checks on https://grandmastertcg.co.uk, after the app deploy, used ordinary browsing and a handful of requests. No load test was run, and no payment, refund, or seller transfer was created. The homepage loaded all 44 listings. Giovanni returned one card. “Giovanni 174” returned that same card. Pokémon, English, Near Mint, and a maximum of £1 kept that result, and sorting by price stayed in the address. Clearing the filters returned to `/` with 44 listings. Page 2 showed 20 different listings, and the browser Back button returned to the first page. The existing basket still held its one card after those changes. The seller drawer opened the Giovanni listing and showed its one seller; Load more stays hidden when there is nothing further to load. Asking the API for the next seller page now returns 200 with no further offers and the same total of 1. The signed-in seller dashboard opened, including the sell form and the 3.5% fee with the £150 cap. The catalogue page still shows 0 cached Pokémon printings and 44 listings that need a look. Import, linking, and checkout were not used. The live response headers still allow Stripe payment on this site and the Stripe payment pages, and they do not use an empty payment policy.

These are single response times measured from this computer to the live site, including the network. They are not database-only times and they are not a load test.

| Request | HTTP | Time |
| --- | ---: | ---: |
| Homepage | 200 | 180 ms |
| First page of 24 | 200 | 191 ms |
| Second page of 24 | 200 | 1,353 ms |
| Giovanni | 200 | 1,113 ms |
| Giovanni 174 | 200 | 891 ms |
| English | 200 | 932 ms |
| Near Mint | 200 | 849 ms |
| Pokémon, lowest price | 200 | 770 ms |
| £0.01 to £5 | 200 | 423 ms |
| Catalogue list | 200 | 328 ms |
| One seller’s first offer page | 200 | 1,873 ms |
| That seller’s next offer page | 200 | 996 ms |

None of those responses included a business legal name, address, or contact. The first products request during deployment was slower, about 3.4 seconds, while the new application was coming online. The times above are the later ordinary requests.

The local limits still stand. A name plus collector number on 100,000 mostly ungrouped listings had a median of 502 ms. One million mostly ungrouped listings took about 2.7 seconds for a page. The live shop has 44 ungrouped listings, all at £0.99, so price sorting has no visible price difference. Completed-parcel and postage sorts on a catalogue card still reorder only the offers already loaded. No summary table was added. The PostCSS finding is unchanged: stay on Next.js 15.5.29 until a 15.x release depends on PostCSS 8.5.23 or newer.

Rollback, if it is needed: deploy the previous application first and confirm the live code no longer calls `market_search`. Then run `supabase/market-search-rollback.sql`. That drops the new functions, including `market_text_ids`, and the seven indexes. It does not drop listings, orders, `stripe_events`, `rate_limits`, or `pg_trgm`.

## Google search, live

Phase 4 is live on commit `0006853`. Vercel reported that deployment successful. The first push, `89736e7`, failed in the Vercel build because `next/font` could not load Google Fonts. `f55bc69` replaced those fonts with the bundled DM Sans and Space Grotesk files. `0006853` serves the sitemap at `/sitemap.xml`, the address advertised in `robots.txt`. The production database was not changed. `supabase/seo-directories.sql` was not applied. No DNS record was changed, no catalogue review was approved, and no catalogue card was created. Payments, postage, commission, payouts, request limits, security headers, catalogue language, and marketplace search are unchanged.

Checked on https://grandmastertcg.co.uk on 7 December 2026:

- The public product list reports 44 groups and 44 listings. None of those groups is linked to a catalogue card, and the response does not include a legal name, postal address, or contact email. Page 2 returns the remaining 20.
- The signed-in catalogue screen still has 44 rows under “Needs a look” and no card requests. Nothing was approved, dismissed, imported, or linked.
- The signed-in seller page still lists 44 listings. The basket still holds one of the seller’s own listings and blocks checkout of that listing. No payment was made.
- The homepage, Pokémon page, Ascended Heroes (27 listings), and Destined Rivals (17 listings) return 200 with self-referencing canonical URLs. Unknown games and empty graded, sealed, and sports browse pages return 404.
- A search for Yanma returns that listing. Page 2 of the unfiltered market is indexable and its canonical URL is `/?page=2`. A combined filter is `noindex, follow` with the homepage as its canonical URL. The checkout return is `noindex, nofollow`.
- Login and account send `noindex, follow`. `robots.txt` allows `/` and does not disallow those pages, so Google can see the `noindex` tag. Account and admin data stay behind sign-in.
- Two listing pages, one from each set, show £0.99 and one in stock. Their JSON-LD price is 0.99 GBP, availability is InStock, and the seller is the listing’s business seller. The page says GrandmasterTCG runs the marketplace and is not the seller. Open Graph carries the name, image, set, and shop name, and does not carry a price.
- `/icon.svg` returns the gold G mark. The homepage links to it. Styles come from the site itself. DM Sans and Space Grotesk are in that stylesheet as `woff2`, and `fonts.googleapis.com` is not requested. The content-security policy was not weakened.
- `/sitemap.xml` returns 200, `application/xml`, and 53 URLs: the homepage, terms, privacy, Pokémon, both sets, page 2 of the market and of Pokémon, and all 44 listing URLs. It contains no account, login, admin, checkout, or catalogue-card URL. `Cache-Control` is `public, s-maxage=3600, stale-while-revalidate=86400`.

Sitemap reads use the Supabase maximum of 1,000 rows and keyset pagination on id. A short page before the count is reached fails the request instead of publishing a partial file. Files split at 45,000 URLs, under Google’s 50,000 limit. The current shop is one file. A listing that is later grouped onto a catalogue card in the same language keeps its `/listing/{id}` page at HTTP 200, sends `noindex`, and uses `/card/{slug}` as its canonical URL, so the old address still opens that seller’s price. That path is covered by the unit tests. It was not exercised on the live shop, because none of the 44 listings is linked and no catalogue card was created.

Google’s Rich Results Test, run on 7 December 2026 against two public listing URLs, crawled both successfully. Each reported three valid items: product snippets, merchant listings, and breadcrumbs. The product-snippet notes are the optional missing `aggregateRating` and `review` fields. The merchant-listing notes are the optional missing global identifier and the optional missing `shippingDetails` and `hasMerchantReturnPolicy` fields. Those fields were left out on purpose: there are no reviews, postage is not one number on the page, and no product identifier was invented. The detected seller is the listing’s own seller, not GrandmasterTCG. This test shows that Google could read the markup. It does not show that Google has indexed the pages.

A signed-in Google account can open Search Console, and that account has no property for this site yet. Adding a domain property requires DNS verification, so that was not done. An empty domain was rejected by Google as invalid and no property was created. The prepared method is a URL-prefix property for `https://grandmastertcg.co.uk`, then the HTML verification method Google offers, then submission of `https://grandmastertcg.co.uk/sitemap.xml`, then URL Inspection of `/`, `/games/pokemon`, one set URL, and one `/listing/` URL.

Next.js puts the title, description, and canonical link in the first `<head>` for crawlers on its HTML-limited list. That list was replaced with the same crawlers plus Googlebot, so Googlebot, Bingbot, Applebot, and the social preview crawlers still receive blocking metadata. A live Googlebot request to the homepage has the description, robots instruction, and canonical URL inside `<head>`.

Live mobile Lighthouse, using the production shop, measured the homepage at performance 99, accessibility 95, best practices 100, and SEO 100. Largest Contentful Paint was 1.1 seconds, Cumulative Layout Shift was 0, and Total Blocking Time was 10 ms. The same lab run on one listing page measured 100 in all four categories, with Largest Contentful Paint at 0.8 seconds, Cumulative Layout Shift at 0, and Total Blocking Time at 10 ms. Interaction to Next Paint is not part of either lab run. The homepage accessibility deduction is `role="table"` on the market list, whose children are articles rather than rows. A 390-pixel-wide layout of the homepage does not overflow horizontally. Homepage first-load JavaScript remains 184 kB. Security headers are unchanged.

## Multilingual catalogue, local

The design below is what was deployed. No catalogue card was imported into the live database, and none of the 44 pending reviews was approved, dismissed, or linked. Listings, prices, stock, photographs, commission, postage, and payouts were not changed. Stripe was not changed. DNS was not changed. The production result is recorded in the following section.

The twelve catalogue languages are English `en`, Japanese `ja`, Traditional Chinese `zh-tw`, Simplified Chinese `zh-cn`, Korean `ko`, French `fr`, German `de`, Spanish `es`, Italian `it`, Portuguese `pt` (the Brazilian paper catalogue), Indonesian `id`, and Thai `th`. A blank search still uses the English endpoint. `Chinese`, `zh`, `pt-br`, and any other unknown value do not become English. Pokémon TCG Pocket, `pt-pt`, Dutch, Polish, and Russian are not connected. Prices and marketplace ids are not stored.

### Set migration

`supabase/catalogue-sets-language.sql` adds `language` to `catalogue_sets`, fills existing rows with `en`, and replaces the primary key with `(language, id)`, so English `base1` and French `base1` can both exist. It adds `selected` on each set, a pause flag and a single-flight lock on `catalogue_sync`, and `catalogue_import_languages`. Every language starts paused and unselected, so applying the file does not start an import. The new table has row-level security and is granted to `service_role` only. The local PGlite test inserted English `base1` with its cursor at card 40, applied the migration, inserted Japanese `base1`, and both rows remained. The same test ran `supabase/permission-audit.sql` successfully. `supabase/catalogue-sets-language-rollback.sql` refused while the Japanese row existed and, after that row was removed, restored the English-only primary key without deleting the English set. It does not delete catalogue cards, listings, prices, stock, photos, orders, or reviews.

`supabase/catalogue-more-languages.sql` remains a function-only change. It teaches `catalogue_language` and `market_language` the Indonesian, Thai, and Brazilian Portuguese aliases. It does not rewrite rows. It is tested locally and is not on the live database. Indonesian and Thai catalogue writes fail the live identity guard until it is applied.

### Import behaviour

The batch importer now walks only languages an administrator has selected and resumed, and only the sets selected for that language. It saves its place after each slice of eight cards. The existing provider pace is 30 requests a minute, with three attempts. A second import cannot take the lock while the first lock is under three minutes old. A lock older than that can be recovered. The same provider id or identity key is not inserted twice. `retireMissing` runs only when the provider returned every card it claimed and no card read failed. An empty list, a short list, a missing total, or a failed card read leaves existing cards in place and does not mark the set finished. The scheduled catalogue route still has no rate limit. With nothing selected, a run finishes without reading cards.

The administrator catalogue screen lists each language with available cards, imported cards, available sets, selected-set progress, the last successful update, and the last error. An administrator can refresh counts, choose languages and sets, pause one language or every import, and resume later. Saving a selection does not import cards. Preview, apply, approve, and dismiss are still separate actions and were not used.

### Pilot and storage

The pilot used a separate local database, not the live shop. It read TCGdex on 8 December 2026 and stored only the permitted fields.

- English set `bog`: the first 8 cards became 8 English printings.
- Japanese set `PMCG1`: the first 8 cards became 8 Japanese printings. The two languages stayed in separate rows.
- Importing those cards a second time did not add rows.
- Japanese card `PMCG3-001` has no picture. Its stored image address is null.
- English `base1-4` Charizard produced two printings, Holofoil and 1st Edition, with source ids `tcgdex:en:base1-4:holo` and `tcgdex:en:base1-4:firstEdition` and two different identity keys. No price was stored.
- An empty or short card list does not satisfy the retire check.

Storage, including indexes:

- PGlite, 2,016 rows and the btree indexes: 1,449,984 bytes, 720 bytes per printing. That build could not create `pg_trgm`.
- Local Postgres 17.12 database `gmphase5pilot`, 2,000 distinct printings, the same btree indexes, and the name trigram index: table 557,056 bytes, indexes 761,856 bytes, total 1,351,680 bytes, 676 bytes per printing.

The safeguard uses the higher figure, 720 bytes. Its planning budget is 500 MB, with 256 MB reserved for listings, orders, security records, and growth. That leaves room for 355,350 printings. One printing for each of the 165,930 available card records is about 114 MB. Two printings for every record is about 228 MB and still fits. A third printing for every record would be refused before the reserved space is used. These are local measurements, not a reading of the live Supabase disk, and the 500 MB figure is a planning cap rather than a claim about the current plan. The import stops when the next batch would pass 355,350 printings.

The 16-card pilot was one printing per card. Charizard shows that some cards are two. The import does not assume a ratio. It counts stored printings.

### Review suggestions

The public product list still reports 44 groups. A local script compared each listing title with the English TCGdex set list. All 44 match one card by set name and collector number: Destined Rivals is `sv10` and Ascended Heroes is `me02.5`. The suggestions are in `scripts/catalogue-review-suggestions.json`. `applied` is false. No catalogue id was written, and no review was approved, dismissed, or linked.

### Shop checks

Seller listing creation still requires a language from that game’s list. A CSV row with a language keeps that language, and a row without one stays unknown. English and Japanese offers do not share a marketplace group. Offer pagination, price history, catalogue URLs, and the sitemap rules are covered by the existing checks, which passed again. Catalogue card pages keep their URLs. TCGdex pictures are not shown: `TCGDEX_ARTWORK_DISPLAY_PERMITTED` is false, and `displayableImage` returns null for `assets.tcgdex.net`. Seller photographs on other addresses still show. The card page says the picture is hidden because the MIT licence does not cover Pokémon artwork and a hotlink is not permission to display it.

The MIT licence covers the TCGdex database text, Copyright (c) 2021 TCGdex. It does not grant commercial rights to Pokémon artwork. TCGdex attributes that artwork to The Pokémon Company. Storing an image address is a reference. Displaying the picture needs a separate permission, which is not confirmed. Seller-uploaded photographs are the seller’s own files and are unchanged.

### Homepage and Search Console

`role="table"` was removed from the homepage market list and the inventory list. Their children are articles, so the table role was invalid. The production build no longer contains that role. The live homepage still has the old markup until this local work is deployed, so the live accessibility score of 95 is unchanged.

A signed-in Google account can open Search Console and still has no property. The URL-prefix form was opened for `https://grandmastertcg.co.uk`. The domain tab, which requires DNS, was not submitted. One attempt sent an empty address and Google rejected it as an invalid site URL. No property was created. The verification step was not reached, so no HTML tag was added to the site and DNS was not changed. Completing verification still needs a later approval to place Google’s HTML check on the site, or another method that does not use DNS.

### Checks

Passed locally on 8 December 2026: `scripts/audit-stage-check.ts`, `scripts/catalogue-more-languages-db-test.ts`, `scripts/catalogue-sets-language-db-test.ts`, `scripts/catalogue-language-db-test.ts`, `scripts/security-phase-check.ts`, `scripts/stripe-events-check.ts`, `scripts/permission-audit.ts`, `scripts/security-grants-db-test.ts`, `scripts/market-query-check.ts`, and `scripts/seo-check.ts`. `tsc --noEmit` passed. `next build` passed on Next.js 15.5.29. Homepage first-load JavaScript remains 184 kB.

### Files

Changed: `app/account/page.tsx`, `app/admin/catalogue/page.tsx`, `app/api/admin/catalogue/route.ts`, `app/api/catalogue/import/route.ts`, `app/api/catalogue/route.ts`, `app/card/[slug]/card-screen.tsx`, `app/home-market.tsx`, `app/terms/page.tsx`, `components/inventory-list.tsx`, `lib/catalog.ts`, `lib/catalogue-providers/tcgdex.ts`, `lib/catalogue-providers/types.ts`, `lib/catalogue-save.ts`, `lib/language-normalise.ts`, `lib/tcgdex-import.ts`, `lib/tcgdex.ts`, `licenses/TCGdex-MIT.txt`, `scripts/audit-stage-check.ts`.

Added: `lib/catalogue-capacity.ts`, `lib/catalogue-sync.ts`, `lib/tcgdex-languages.ts`, `scripts/catalogue-more-languages-db-test.ts`, `scripts/catalogue-pilot.ts`, `scripts/catalogue-review-suggestions.ts`, `scripts/catalogue-review-suggestions.json`, `scripts/catalogue-sets-language-db-test.ts`, `scripts/catalogue-storage.sql`, `scripts/catalogue-storage.ts`, `supabase/catalogue-more-languages.sql`, `supabase/catalogue-sets-language.sql`, `supabase/catalogue-sets-language-rollback.sql`.

### Deployment order, after approval

1. Deploy the application first. The new importer looks for the language columns. Until the migration exists it stops with an error and does not retire cards. The scheduled import finds nothing selected, so it does not download the catalogue.
2. Run `supabase/catalogue-sets-language.sql` once. Do not re-run `tcgdex.sql`, `catalogue-language.sql`, or `market-search.sql`.
3. Run `supabase/catalogue-more-languages.sql` once, before any Indonesian or Thai card is written.
4. Leave every language paused. Do not import the full catalogue as part of deployment. An administrator selects languages and sets afterwards, and the 355,350 printing ceiling remains in force.
5. Do not approve the 44 suggestions as part of deployment.

Rollback, if the new import must be removed: deploy the previous application first and confirm it is no longer writing set rows. Then run `supabase/catalogue-sets-language-rollback.sql`. It refuses while any non-English set row exists, and it does not delete cards or listings. Restoring the previous `catalogue_language` and `market_language` functions is a `CREATE OR REPLACE` of the definitions that are already live. Do not re-run `catalogue-language.sql` or `market-search.sql` to do that. Do not drop listings, orders, or photos.

## Multilingual catalogue, live

Phase 5 is live. The application commit is `0963ede`, “Separate each Pokemon language in the catalogue and keep imports paused until a language is chosen.” Vercel reported that production deployment Ready. The previous production deployment, `0006853`, remained Ready until this one replaced it.

Fresh backup, taken before the migration and restored into the separate local database `gmphase5verify`:

`C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261208-002654.dump`

The file is 482,804 bytes. The live shop and the restore matched: 44 listings, 44 catalogue reviews, 0 orders, 0 catalogue cards, 0 Stripe event rows, and 5 request-limit rows. The price, stock, photograph, and catalogue-link fingerprints were `78b04be1084eea40d3c9db9d6953cb95`, `6865fb8b7d2b651e9417c6142a8d8016`, `07e8aa2fec60f999577c7a0b34ada600`, and `12122e813d0e0aca9899de3a54d26c33`.

Before the push, the lock, storage, and provider checks passed. An expired import can renew its lock only while its token is still the current token. After another worker replaces that token, the expired worker’s update changes no row and writes no card. The storage check refuses a batch when either the estimated catalogue rows or the measured database size would leave less than 256 MB inside the 500 MB planning budget. Provider requests share one database allowance of 30 a minute, so two import workers do not each get 30. Catalogue artwork stays hidden, and TCGdex prices are not stored. The automated checks, migration tests, TypeScript check, and Next.js 15.5.29 production build passed before the push.

After Vercel reported `0963ede` Ready, `supabase/catalogue-sets-language.sql` ran once, as one transaction. `supabase/permission-audit.sql` passed. `supabase/catalogue-more-languages.sql` then ran once, as one transaction, and the permission audit passed again. The catalogue set primary key is `(language, id)`. All 12 import languages are paused and unselected. The shop was unchanged: 44 listings, 44 pending reviews, 0 orders, 0 catalogue cards, and the same four fingerprints. No bulk import was started.

Checked on https://grandmastertcg.co.uk after the migration:

- The homepage returns 200. Its scripts do not contain `role="table"`. At a 390-pixel width the page scroll width is 390.
- The public market returns 44 English listings. A Japanese filter returns 0. An unspecified Chinese filter returns 0 and does not return the English listings.
- A catalogue search for Pikachu in English returns 12 English cards. A search for ピカチュウ in Japanese returns 12 Japanese cards. A search for Pikachu marked only Chinese returns 0. None of those responses contains a third-party price.
- The signed-in seller page lists the 12 Pokémon languages, including Indonesian and Thai, and still shows 44 listings at £0.99.
- The signed-in catalogue screen lists all 12 languages as paused, with 0 imported cards, and still has 44 rows under “Needs a look”. No language was selected. Import, pause, preview, link, approve, and dismiss were not clicked.

The catalogue cron remains the daily 08:00 route and was not called by hand. With every language paused and unselected, that route’s importer finishes before it downloads a card.

## Additional catalogues, live

Phase 6 infrastructure is live. The application commit is `50ae71a`, “Prepare catalogue provider columns and keep Magic downloads off until Scryfall permission is confirmed.” Vercel reported that production deployment Ready in 46 seconds. The previous production deployment, `4a15a1c`, remained Ready until this one replaced it.

Scryfall’s API page was read on 8 December 2026 at https://scryfall.com/docs/api. The “Use of Scryfall Data and Images” section offers the data as part of the Wizards of the Coast Fan Content Policy. That page does not give a separate permission for a marketplace that takes a commission. The Fan Content Policy was not treated as that permission. Magic searches, one-card imports, language selection, refresh, resume, and bulk import stay switched off in the application. The administrator can still see the paused Magic rows. Artwork stays hidden, and no Scryfall price is stored. MTGJSON was not connected: its MIT notice covers MTGJSON’s own files, and its data is gathered from Gatherer, Scryfall, and TCGplayer, so that notice is not a licence for the underlying cards or for prices.

API TCG was not connected. Its free plan is 1,000 requests a month, its responses include market prices, and it does not publish a licence from the games it aggregates. Paid plans were not purchased. YGOPRODeck, lorcana-api.com, the OPTCG API, digimoncard.io, fabdb, and the Star Wars Unlimited card endpoints were read. None of them grants the publisher’s copyright for storing that game’s catalogue. Those games stay on manual listings. No competing marketplace was scraped.

| Game | Provider | Commercial permission | Artwork | Coverage | Cost | Status | Restriction |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pokémon | TCGdex | MIT for the database text. Copyright (c) 2021 TCGdex. Not a Nintendo or Pokémon artwork licence. | Hidden | 12 paper languages. Pocket sets skipped. | Free, no key. 30 requests a minute, shared by every worker. | Live and paused | No prices. No pictures. |
| Magic: The Gathering | Scryfall | Unresolved. The API page relies on the Wizards Fan Content Policy and does not confirm a commission marketplace. | Hidden. Wizards owns the pictures. | Ten language rows exist and stay unused. | Free, no key. The application does not call Scryfall. | Live structure. Downloads, search, and import are off. | No prices. No pictures. No bulk download. |
| Magic: The Gathering | MTGJSON | MIT covers MTGJSON’s files, not Wizards’ text or TCGplayer prices. | Not used | Full printings file, including prices. | Free download | Not connected | Do not import it. |
| Yu-Gi-Oh! and Yu-Gi-Oh! Rush Duel | YGOPRODeck, evaluated | Free to call. No Konami licence to copy the catalogue. | Rehosting is requested and is not permission. | Not used | Free. 20 requests a second. | Manual | Do not rehost pictures. |
| One Piece | OPTCG API, evaluated | A personal server asks callers not to overload it. No publisher licence. | Not established | Not used | Free, unofficial | Manual | |
| One Piece Carddass | None with a licence | Not established | Not established | Not used | | Manual | |
| Lorcana | lorcana-api.com, evaluated | MIT covers the API software. Disney and Ravensburger own the cards. Community copies say access to that content must stay free. | Not established for this shop | Not used | Free | Manual | |
| Digimon | digimoncard.io, evaluated | No Bandai licence found. | Not established | Not used | | Manual | |
| Dragon Ball Super | None with a licence | Masters and Fusion World are not separate shop games. | Not established | Not used | | Manual | |
| Flesh and Blood | fabdb, evaluated | Client libraries are openly licensed. That does not grant the card text. | Not established | Not used | | Manual | |
| Star Wars Unlimited | SWU API and SWU-DB, evaluated | Public card endpoints. No Lucasfilm licence found. | Not established | Not used | | Manual | |
| Weiss Schwarz, Union Arena, Riftbound, Gundam, Gundam Arsenal Base, Final Fantasy, Cardfight!! Vanguard, and the other named shop games | None with a licence | Not established | Not established | Not used | | Manual | |
| Sports cards | None purchased | Paid price services are non-commercial on their free tiers. | Not established | Not used | No subscription bought | Manual | |
| Several games | API TCG, tcgapi.dev, JustTCG | No publisher licence. Free tiers are quotas or non-commercial. Responses include prices. | Not used | Not used | Paid plans were not bought | Not connected | |

The live set primary key is `PRIMARY KEY (provider, game, language, id)`. Import rows use `(provider, game, code)`. Pokémon source ids stay `tcgdex:{language}:{card}:{printing}`. A Magic source id would look like `scryfall:en:{uuid}:foil` if that provider is switched on later. The printing ceiling stays one shared allowance of 355,350 printings, from the same 500 MB planning budget and 256 MB reserve. The administrator catalogue screen reported that ceiling and a database size of 12,703,411 bytes. The row count used for the ceiling is every catalogue card, not one allowance per game. Provider requests still share one database allowance of 30 a minute. Magic code does not call Scryfall while permission is unresolved, so the daily catalogue cron finishes the Pokémon check and does not request Magic cards.

A local PGlite pilot, run before the Magic switch was turned off, mapped Limited Edition Alpha Lightning Bolt, Delver of Secrets, a Japanese Lightning Bolt, and a promotional Sol Ring. Those rows were not written to the live database. None of the mapped fields contained a price or a Scryfall picture address. `scripts/catalogue-providers-db-test.ts` confirmed that an existing Pokémon set cursor survives the migration, that a Magic set with the same set code can sit beside it, and that rollback refuses while a Scryfall card exists.

Before the push, the automated checks, both earlier catalogue migration tests, the provider migration test, the TypeScript check, and the Next.js 15.5.29 production build passed.

Changed files in `50ae71a`: `lib/catalogue-lock.ts`, `lib/scryfall.ts`, `lib/scryfall-import.ts`, `lib/catalogue-providers/scryfall.ts`, `lib/catalogue-providers/http.ts`, `lib/catalogue-providers/index.ts`, `lib/tcgdex-import.ts`, `lib/tcgdex.ts`, `lib/language-normalise.ts`, `lib/catalog.ts`, `app/api/catalogue/route.ts`, `app/api/catalogue/import/route.ts`, `app/api/admin/catalogue/route.ts`, `app/api/cron/catalogue/route.ts`, `app/admin/catalogue/page.tsx`, `app/account/page.tsx`, `scripts/audit-stage-check.ts`, `scripts/catalogue-providers-db-test.ts`, `scripts/catalogue-providers-pilot.ts`, `supabase/catalogue-providers.sql`, and `supabase/catalogue-providers-rollback.sql`.

Fresh backup, taken before the push and restored into the separate local database `gmphase6verify`:

`C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261208-103054.dump`

The file is 486,342 bytes. The live shop and the restore matched: 44 listings, 44 pending catalogue reviews, 0 orders, 0 catalogue cards, 0 Stripe event rows, and 6 request-limit rows. The price, stock, photograph, and catalogue-link fingerprints were still `78b04be1084eea40d3c9db9d6953cb95`, `6865fb8b7d2b651e9417c6142a8d8016`, `07e8aa2fec60f999577c7a0b34ada600`, and `12122e813d0e0aca9899de3a54d26c33`. The set-progress and card-source fingerprints were the empty digest, so there was no Pokémon set cursor and no catalogue card to move.

After Vercel reported `50ae71a` Ready, `supabase/catalogue-providers.sql` ran once, as one transaction. `supabase/permission-audit.sql` passed. The same four fingerprints, the empty set-progress fingerprint, and the counts stayed the same. All 12 Pokémon languages remained paused and unselected. All 10 Magic languages were inserted paused and unselected. No language was selected. Catalogue cards stayed at 0.

Checked on https://grandmastertcg.co.uk after the migration:

- The homepage returns 200. It has no `role="table"` and no `role="row"`. At a 390-pixel width the page scroll width is 390. The visible page does not mention Scryfall. Page 1 shows 24 listings and page 2 shows 20, which is the existing 44. An English filter shows 24 on the first page. A Japanese filter shows 0. An unspecified Chinese filter shows 0.
- The public product API returns 200 and does not include business legal name, address, or contact fields.
- A catalogue search for Pikachu in Pokémon English returns 12 cards. The same search for Magic and for every other supported game returns the manual-listing response and 0 cards.
- The signed-in seller form lists all 75 supported games. A create request for each game, sent without photographs and without a catalogue id, was refused with the photo message before a row could be saved. An unknown game was refused as unsupported. The seller’s listing count stayed 44.
- The signed-in catalogue screen shows 12 paused Pokémon languages, 10 paused and unselected Magic languages, the shared ceiling, and 44 rows under “Needs a look”. Magic downloads are shown as switched off. Import, refresh, resume, preview, link, approve, and dismiss were not clicked.

Commission, postage, payouts, Stripe, and the security headers were left as they were. No paid catalogue plan was bought. No complete catalogue was imported.

Rollback: deploy the previous application first. Then, only if no Magic set has been recorded, no Magic language has been selected or refreshed, and no Scryfall card exists, run `supabase/catalogue-providers-rollback.sql` once. It does not delete listings or Pokémon cards. Do not re-run `supabase/catalogue-sets-language.sql`.

## Professional seller tools, live

Phase 7 is live. The seller tools are in commit `b4a6f81`, “Add seller inventory tools that stay idle until the shop migration is applied.” The sales report query was corrected in `0953d75`, “Load the sales report from orders and parcels without asking for more rows than the database returns.” Vercel reported `0953d75` Ready in 1 minute 2 seconds. That commit contains the sales-report fix and was Production until this audit record replaced it. This record does not change the shop code. `b4a6f81` had been Ready in 48 seconds and was Production until `0953d75` replaced it. The production deployment immediately before the tools was `4e316a8`.

No listing, review, order, Stripe event, or catalogue card was created. The 44 listings and 44 pending catalogue reviews were not changed. No existing listing was paused and no seller was placed on vacation. Commission stays 3.5% of the card prices with a £150 cap (`COMMISSION_CAP_PENCE` is 15000). Postage, payouts, and Stripe settings were not changed. No paid service was bought. No eBay or Shopify account was connected. No payment, refund, or seller transfer was created. Phase 8 has not started.

The existing account page still creates, edits, imports, and removes listings. The new tools are extra pages: `/account/inventory`, `/account/analytics`, and a public shop at `/seller/{slug}`.

What a signed-in seller can do after the migration:

- Search, filter, and page their own listings on the server. Filters cover game, set, language, condition, minimum price, maximum price, stock state, and the words in the name, set, collector number, or SKU. Status filters are active, paused, out of stock, and removed. A seller can select one listing, the current page, or every listing that matches the filter. A match of more than 500 listings has to be narrowed before a bulk change.
- Preview a price change, then confirm it. The change can be a percentage, a fixed amount, or one price for the selection. A minimum price is required and defaults to the amount the seller types, with 1p as the floor inside the calculator. The preview shows the current price, the proposed price, and the marketplace commission for a basket that contains only that card. That line is labelled marketplace commission and says it is not a Stripe card-processing fee, not postage, and not profit. The £150 cap is unchanged. Percentages use integer pence and half-up rounding: 99p plus 10% is 109p, and 1p plus 50% is 2p. A zero, negative, or above-£2,500 price is rejected. The save updates a row only while its price is still the price the seller saw. If a newer price is already stored, that row is reported as failed and is not overwritten.
- Download the matching inventory, or the selected listings, as CSV. The columns are card name, game, set, collector number, language, condition, edition, finish, grader, grade, price, quantity, SKU, listing status, listing id, and the front and back photograph addresses. A cell that starts like a spreadsheet formula is prefixed with a quote. The existing CSV import can read an exported row that still has photograph addresses. Importing that file creates new listings. It does not update the exported listing id. A row with no photograph is skipped by the existing importer. The file contains no customer, credential, or payment data, and the query is limited to the signed-in seller.
- Pause or resume one listing or a selection without deleting it. Pause changes only the pause flag. Price, stock, photographs, SKU, catalogue link, and past sales stay. A paused listing is not offered for a new purchase. Resume clears the pause flag only while the listing is still active and the stock is still the stock the seller saw. A removed listing is not put back on sale, and resume does not put sold copies back. Already-paid orders still go through the existing stock deduction. Checkout uses the same “no longer available” message for a paused listing, a shop on vacation, a removed listing, and a quantity the stock cannot cover.
- Set, increase, or decrease stock for a selection. An exact quantity is saved only while the stock is still the quantity the seller saw. An increase or decrease reads the latest stock and retries up to five times, so a purchase that lands during the edit is not replaced by an old total. Stock cannot go below 1 through this tool. Taking a listing off sale is pause or remove. A graded listing stays at one copy. The existing checkout deduction was not rewritten.
- Turn vacation mode on for the shop. That flag does not rewrite listing rows. Listings that were already paused, removed, or out of stock stay that way when vacation ends. Orders, refunds, disputes, and payouts are not hidden. A new checkout that includes one of that seller’s listings is refused. The public shop says it is not taking orders and does not show cards for sale. The count of listings that can return is still shown.
- Publish a shop page with the display name, a description of up to 500 characters, an optional profile image uploaded through the existing photograph route, and a confirmation that the seller has the right to use that image. The page lists only that seller’s available cards, with search and a game filter, the count of listings that can be bought when the shop is taking orders, and the count of paid card lines that have not been refunded. A private shop does not show an email or address. A business shop shows the legal name, postal address, and contact the seller saved. There is no review, rating, or invented sales figure. The page has a canonical address, a Store structured-data block, and a sitemap entry once the profile exists.
- Open a sales report from paid orders. It shows gross card sales, postage derived from the parcel proceeds, marketplace commission, Stripe processing fees where a fee was stored, refunds, pending payouts, completed payouts, order counts, the bestselling cards, and sales by day. A date filter and a CSV download are included. Pending money and completed payouts are separate. The page says these figures are not profit. A period with no orders shows zeros and empty states.

Future inventory connections, investigated and not built:

- eBay’s Sell Inventory API, documented at https://developer.ebay.com/api-docs/sell/inventory/overview.html, uses an inventory item with a seller SKU and an offer that becomes the listing. Quantity changes use `bulkUpdatePriceQuantity`. The quantity on the listing is the lower of the inventory quantity and the offer quantity. A future connection needs the seller to authorise the shop with a user token for `sell.inventory`. An application-only token cannot change that seller’s stock. eBay’s selling fees are charged by eBay if the seller lists there. No eBay application was created and no account was connected.
- Shopify’s Admin GraphQL `inventorySetQuantities` mutation, documented at https://shopify.dev/docs/api/admin-graphql/latest/mutations/inventorySetQuantities, needs the seller’s own shop, `write_inventory`, and a compare-and-swap quantity so a stale update does not overwrite a sale. Shopify meters the call by query cost. The Admin API is part of the seller’s own Shopify plan. No Shopify app was created and no plan was bought.
- Neither connection writes stock, and neither should be switched on in a later phase without a separate approval. The shop’s own stock deduction remains the source of truth for a GrandmasterTCG sale.

Database files, each applied once:

- `supabase/seller-tools.sql` adds `products.paused`, default false, and `seller_profiles`. It enables row-level security on the new table, revokes it from `public`, `anon`, and `authenticated`, and grants select, insert, update, and delete to `service_role`. It does not grant delete or truncate on products. `listing_offered` is executable by `service_role` only. An index on `(seller_id, created_at)` supports the seller’s own inventory list. Existing prices, stock, photographs, orders, and payouts are not updated.
- `supabase/seller-tools-search.sql` replaces the current market-search function bodies so a paused listing or a shop on vacation is not offered. It does not recreate indexes. `listing_offered` is not used inside an index predicate. The file is generated from the current `supabase/market-search.sql` by `scripts/build-seller-search-sql.ts`.
- `supabase/seller-tools-search-rollback.sql` restores those function bodies without the new predicate.
- `supabase/seller-tools-rollback.sql` refuses while any listing is paused or any shop is on vacation, then drops the profile table, the pause column, and `listing_offered`. Run it only after the search functions have been restored.

Request limits added for the new routes, and not for the Stripe webhook or the cron routes: inventory reads 120 per 5 minutes, bulk changes 30 per 10 minutes, inventory downloads 12 per 10 minutes, shop-profile saves 30 per 10 minutes, and sales reports 60 per 5 minutes. Each limit is per signed-in user.

Files in `b4a6f81` and `0953d75`: `app/account/page.tsx`, `app/account/inventory/page.tsx`, `app/account/analytics/page.tsx`, `app/seller/[slug]/page.tsx`, `app/listing/[id]/page.tsx`, `app/globals.css`, `app/api/account/listings/route.ts`, `app/api/account/inventory/route.ts`, `app/api/account/inventory/bulk/route.ts`, `app/api/account/inventory/export/route.ts`, `app/api/account/shop/route.ts`, `app/api/account/analytics/route.ts`, `app/api/checkout/route.ts`, `app/api/products/route.ts`, `app/api/products/[id]/route.ts`, `app/api/catalogue/[slug]/route.ts`, `lib/seller-tools.ts`, `lib/seller-inventory.ts`, `lib/seller-analytics.ts`, `lib/seller-store.ts`, `lib/public-market.ts`, `lib/sitemap-document.ts`, `lib/seo.ts`, `lib/rate-limit.ts`, `scripts/build-seller-search-sql.ts`, `scripts/seller-tools-check.ts`, `scripts/seller-tools-db-test.ts`, and the four SQL files above. `0953d75` changes only the sales-report query.

Tests run before the push, all passing:

- `scripts/seller-tools-check.ts`: pence rounding, the 3.5% rate and £150 cap, the CSV import warning, the commission label that separates it from a Stripe fee, minimum and negative prices, graded stock, formula-safe CSV, a round trip through the existing CSV import, a zero sales report, and a check that the generated search SQL hides paused stock without creating an index.
- `scripts/seller-tools-db-test.ts` on a separate in-memory PGlite database: the migration, `supabase/permission-audit.sql`, pause keeping price and stock, resume of a removed listing changing no row, vacation changing no listing, a stale price changing no row, a stock decrease applied after a concurrent sale, and an old absolute quantity changing no row. A filtered count of 5,000 of that seller’s rows took 6 milliseconds. That timing is the in-memory database, not the live shop.
- The existing automated checks, the security-grant test, the catalogue language test, the provider migration test, both earlier catalogue migration tests, the TypeScript check, and `npx next build` on Next.js 15.5.29.

Fresh backup, taken before the push and restored into the separate local database `gmphase7verify`:

`C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261208-110641.dump`

The file is 486,756 bytes. The live shop and the restore matched: 44 listings, 44 pending catalogue reviews, 0 orders, 0 catalogue cards, 0 Stripe event rows, and 7 request-limit rows. The pause column and the shop table were absent. The price, stock, photograph, and catalogue-link fingerprints were `78b04be1084eea40d3c9db9d6953cb95`, `6865fb8b7d2b651e9417c6142a8d8016`, `07e8aa2fec60f999577c7a0b34ada600`, and `12122e813d0e0aca9899de3a54d26c33`. The set-progress and card-source fingerprints were the empty digest. All 12 Pokémon languages were paused and unselected. All 10 Magic languages were paused and unselected.

`b4a6f81` was deployed first. It tolerates a missing pause column and a missing shop table, so checkout continued while the migration was still waiting. After Vercel reported that commit Ready, `supabase/seller-tools.sql` ran once, as one transaction, and `supabase/seller-tools-search.sql` ran once, as one transaction. `supabase/permission-audit.sql` passed. The post-check matched the backup: 44 listings, 44 pending reviews, 0 orders, 0 catalogue cards, 0 Stripe event rows, the same four fingerprints, the empty set and card digests, 12 paused unselected Pokémon languages, and 10 paused unselected Magic languages. `listing_offered` is present. Paused listings were 0, shops on vacation were 0, and shop profiles were 0. `0953d75` did not run either SQL file again.

Checked on https://grandmastertcg.co.uk while signed in, without confirming a bulk change, saving a shop, starting vacation, uploading a CSV, or paying:

- The homepage market shows 44 cards and 44 listings. Page 1 and page 2 both load. The visible fee copy is still 3.5% and never more than £150.
- The account page shows 44 listings in stock, the £150 cap, and the warning that importing a CSV always creates new listings. No file was uploaded.
- Inventory search for Yanma returned the one matching listing. The paused filter returned 0. Page 1 shows 24 listings and page 2 shows 20, which is the existing 44.
- A price preview of that Yanma listing, £0.99 plus 10%, proposed £1.09. The marketplace commission for a basket containing only that card moved from 3p to 4p, and the preview says that figure is not a Stripe card-processing fee, not postage, and not profit. A stock preview proposed 1 to 2. A pause preview kept the price at 99p and the stock at 1. Resume reported that the listing was already available. A re-read after each preview showed the stored price and stock unchanged.
- A listing id that does not belong to the signed-in seller was refused with “That listing is not yours.”
- The Yanma CSV download returned 200. The header is Name, Game, Set, Card Number, Language, Condition, Edition, Finish, Grader, Grade, Price, Quantity, SKU, Listing Status, Listing ID, Front Image, Back Image. The file has two lines, the data row is not a formula, and it contains no email address and no payment secret.
- A direct listing URL for Yanma returned the £0.99 price, 1 in stock, and “Sold by grandmastertcg1, a business seller.” The page snapshot contained no street address. `/seller/not-a-real-shop` returned 404, which matches the post-check of 0 shop profiles. The public product API returned 200 and did not include business legal name, address, or contact fields.
- The existing basket still held one of the signed-in seller’s own listings. Opening it showed the card, Large Letter postage of £2.90, a total of £3.89, and the refusal “You cannot buy a card you listed.” The item was not added, removed, or checked out.
- A checkout request for a product id that does not exist returned 400, “A card is no longer available in that quantity,” and did not return a Stripe Checkout session.
- The first signed-in sales request, while `b4a6f81` was still Production, returned 500, “The sales report could not be loaded.” `0953d75` loads order lines and parcels separately, 1,000 rows at a time, and retries a parcel read that lacks a stored Stripe fee column. After Vercel reported that commit Ready, the same request returned 200 with every total at zero. The sales page shows “No sales in this period,” marketplace commission and Stripe processing fees as separate £0.00 lines, pending and completed payouts, and the statement that the figures are not profit.
- Inventory and the sales page at a 390-pixel width both have a scroll width of 390.

No genuine listing was paused and no shop was put on vacation, so the live site was not used to hide one of the 44 cards. The purchase block for a paused listing, a shop on vacation, and a stale stock or price write was exercised on the separate test database. Checkout on the live site was exercised only with a missing product id and with the seller’s own listing already in the basket. Orders stayed at 0.

Operating cost of this phase is nothing new. Profile images use the existing photograph bucket. eBay and Shopify were not called. No plan was purchased.

Limitations:

- A selected CSV download is capped at 500 listings. A full download reads up to 20,000 rows. A bulk change is capped at 500.
- Vacation mode needs a saved shop profile first, because the flag lives on that profile. No profile was saved during this deployment.
- The sales report reads at most 1,000 order lines and 1,000 parcels. Postage is calculated from parcel proceeds, card totals, and commission. It is not its own stored column. A parcel with no stored Stripe fee is counted separately and is not given a guessed fee.
- Re-importing an inventory CSV creates new listings. It does not update the exported rows. The inventory page and the account import page say so.
- The public shop does not show a seller’s private email or address. Business details appear only after the seller marks the shop as a business and saves them.
- eBay and Shopify remain a written plan. Neither account is connected, and neither can change stock.

Rollback, if these tools must be removed: deploy the previous application first. Then run `supabase/seller-tools-search-rollback.sql` so search no longer reads `products.paused`. Run `supabase/seller-tools-rollback.sql` only after that, and only when no listing is paused and no shop profile exists. If any listing is paused, or if any shop profile exists, that file stops and leaves the pause flags and shop profiles in place. Do not delete those records automatically. Do not drop `products.paused` while the new search functions still mention it. Do not delete listings, orders, photographs, or catalogue rows as part of the rollback. Do not re-run `supabase/seller-tools.sql`, `supabase/seller-tools-search.sql`, or `supabase/market-search.sql`.

## Card scanner, live

Phase 10 is live. Commit `18dc5b2` (`Add a beta card scanner that reads text on the device and asks the buyer to confirm the printing.`) was pushed to `main`. GitHub reported the Vercel status for that commit as success. https://grandmastertcg.co.uk serves the scanner. No production SQL was written or run. No catalogue card was imported, no listing was created, and no photograph was published. The public market still reports 44 listings. The signed-in catalogue queue still returns 44 pending reviews. Stripe settings, the 3.5% commission, the £150 cap, postage, and seller payouts are unchanged. No paid recognition service was added. The operating cost of the scanner is £0: the model runs in the visitor’s browser and the files are static assets on the existing host.

The scanner is at `/account/scan`, linked from the account page and the collection page. It is a private account page (`noindex, follow`, covered by the existing `/account` robots rule). `PRIVATE_PATHS` stays at five entries. The homepage and the marketplace do not reference Tesseract or `/ocr/`. The scan page’s first JavaScript is the small page shell. The scanner component, the Tesseract library, the worker, the WebAssembly file, and the English model load only after the visitor opens the scanner and asks it to read a card.

Recognition uses tesseract.js 7.0.0 and tesseract.js-core, both Apache License 2.0. The English file is the Tesseract 4.0.0 integer LSTM model used by tesseract.js, also Apache License 2.0. `public/ocr/NOTICE.txt` names those licences and the MIT and BSD-3-Clause notices carried inside `worker.min.js` (buffer, regenerator-runtime, zlib.js, and ieee754). The browser is pointed at `/ocr/worker.min.js`, `/ocr/tesseract-core-lstm.wasm.js`, and `/ocr/eng.traineddata.gz`. `workerBlobURL` is false, so the worker is same-origin. The non-SIMD LSTM build is the one shipped, so a browser without SIMD can still run it. SIMD builds were not copied. The measured file sizes are:

| File | Bytes |
| --- | ---: |
| `worker.min.js` | 111,307 |
| `tesseract-core-lstm.wasm.js` | 3,896,484 |
| `tesseract-core-lstm.wasm` | 2,855,361 |
| `eng.traineddata.gz` | 2,952,873 |
| Scanner component chunk | 24,890 |
| Tesseract library chunk | 14,758 |

The first read therefore downloads about 9.8 MB, almost all of it the local worker, WebAssembly, and English model. `/ocr` files are sent with `Cache-Control: public, max-age=604800`. The browser also keeps the language data in IndexedDB after the first read. Later reads in the same tab reuse the one worker. Cards in a batch are read one after another. The queue holds 12 cards. Cancel terminates that worker. A new read can start another. The project is on Vercel Hobby, whose published included Fast Data Transfer is the first 100 GB each month, with no charge inside that allowance. About 9.8 MB is one first-time scan. A repeat visit that still has the file cached does not download it again. Exceeding the included Hobby allowance pauses usage for the billing period. It does not add a paid OCR subscription. The current month’s usage was not read from the Vercel dashboard.

The only OCR language file is English. On this computer, with an empty cache directory, creating the Node worker and loading that file took 163 ms. Reading one generated fixture then took 42–96 ms. These are Node timings. A phone browser was not measured. The clear Arial fixture “POKEMON / PIKACHU / 25/102” was read as Pikachu, 25/102, Pokémon, with text confidence 96. “YANMA / 002/182” stayed a different card, confidence 94. Dim text and a white band across the fixture were still read as Pikachu 25/102, confidence 96. A blurred fixture kept the name Pikachu, confidence 92, and the number was read as `25M102`, so the collector number was left blank. A 90-degree fixture scored confidence 46 and was not copied into the form, because the form only accepts a reading at confidence 70 or above. The same fixture upright scored 96. An accented line “Pokémon / Évoli / 4/102” was read as “Evoli”, confidence 92, so French and the other catalogue languages are not enabled for OCR. Japanese, Korean, and Thai script already present in text can label the language. The English model is not claimed to read those scripts. Latin text is not assumed to be English. The word Pokémon can suggest the game. Set, edition, finish, condition, and grade stay blank until a person or a confirmed catalogue match supplies them.

Text confidence and printing identification are separate. A name plus a collector number is not treated as the printing when more than one set, edition, or finish shares that name and number. Similar names, such as Pikachu and Pikachu V with no number, stay as separate choices. A different number does not attach to the other card. The page is labelled Beta. The visitor must tick a confirmation before a collection save or a listing draft, including when only one suggestion is shown. Nothing is labelled Near Mint by the scan. The page says the reading does not authenticate a card, detect a counterfeit, or decide a professional grade. Manual search stays on the page when the reading is refused.

Three photographs already published on the shop were read locally and were not uploaded again: Yanma, Erika’s Oddish, and Team Rocket’s Giovanni, all modern English commons or uncommons from Destined Rivals and Ascended Heroes, about 791 by 1,090 pixels. Text confidence was 51, 49, and 63. All three are below the floor of 70, so the form stays empty and the visitor types or searches. The raw text contained fragments of the names and, for Oddish, the number 001/217, but also misread Yanma’s number as 002/152 and Giovanni’s as 174/152. A darkened, glare-banded, blurred, and 90-degree copy of the Yanma photograph scored 57, 52, 20, and 33, all below the floor. The shop has no listed holographic, reverse-holographic, or older-card photograph, so those finishes and ages were not read from a real card. Android Chrome and iPhone Safari were not available on this computer.

Search goes through signed-in `POST /api/account/scan`, limited to 30 searches per 5 minutes for that account (`scan-search`). It reads the local catalogue, then asks the existing TCGdex provider for Pokémon only when the chosen language is one of the authorised TCGdex languages. A blank language does not fall through to English. Scryfall stays off. The response has no catalogue import id, no source id, and no artwork URL. A TCGdex suggestion is stored as a manual card until someone imports it through the existing catalogue tools. Other games search the local catalogue and can be typed by hand.

Adding to a collection uses the existing collection create route. Quantity, condition, purchase price, and notes come from the form. Condition has to be chosen; it is not pre-filled. The button stays disabled while a save is in flight. A repeated printing in the queue has to be confirmed as an extra copy. Ownership and the private collection headers are unchanged.

Preparing a listing writes text only to `sessionStorage` under `gmtcg-scan-listing` and opens the existing listing form. The form receives the name, game, set, number, language, quantity, and a real catalogue id only when one exists. Condition and price are empty, so the seller has to choose them. Edition and finish are shown in a message because products have no columns for them. The photograph is not attached, and a catalogue image is not used as a listing photograph. The listing is published only by the existing “List this card” submit, which still requires the seller’s own front and back photographs and a valid condition.

Photographs over 8 MB are refused. A larger picture is drawn down so its longest side is at most 1,600 pixels. The preview is a canvas, so the original file and its metadata are not what gets read. Scanner images are not uploaded and are not written to application logs. The camera starts only from Use camera, with `audio: false`, and falls back to video without audio if the facing mode is unavailable. Tracks stop when the scanner unmounts, when the camera is closed, and on `pagehide`. A denied camera stays off and the upload and typing paths remain. Microphone and location stay denied.

The shop Content Security Policy and Permissions Policy are unchanged: `camera=()`, no `wasm-unsafe-eval`. `/account/scan` is the only route with `camera=(self)`, `worker-src 'self'`, and `'wasm-unsafe-eval'`. Microphone and geolocation stay `()`. Links into and out of the scanner use a full page load, because a client-side route change would keep the previous document policy. Stripe, frame ancestors, and the other sources are the same. On the live site, `/` and `/account` keep the camera denied and block WebAssembly compilation. `/account/scan` allows the camera for this site and WebAssembly compilation, and still denies the microphone and location. `/ocr/eng.traineddata.gz` is 2,952,873 bytes with `Cache-Control: public, max-age=604800`. The WebAssembly file is 2,855,361 bytes. The scan page is `noindex, follow`. Its first HTML does not include the OCR files.

Signed in on the live site, opening Scan a card from the account page was a full navigation. WebAssembly compilation was blocked on the account page and allowed on the scanner. The same happened from the collection page. Leaving the scanner through Account blocked compilation again and the camera permission reported denied. Use camera started a video track only, at 640 pixels wide, with no audio track. Close camera ended that track. The page is labelled Beta. Condition starts at “Choose a condition”. A search for Pikachu returned several TCGdex printings, marked not imported, and the page said the match was not certain. Add to my collection, without the confirmation tick, stayed on the page and said to confirm the printing. The review queue accepted one unsaved card. No OCR file was downloaded, because Read this card was not pressed. No collection row and no listing were created.

The collection currently has no cards, so the sell form inside a collection row was not on screen. At 390 pixels the collection page document width stayed 390. The empty table fits in the panel. Android Chrome and iPhone Safari were not available. The desktop file chooser was not driven, so upload, crop, and rotate were not clicked on the live page. Those image controls are covered by the local pixel tests.

The existing check scripts, both catalogue language database tests, the permission audit, TypeScript, and `next build` on Next.js 15.5.29 passed after these changes.

Changed files: `app/account/scan/page.tsx`, `app/account/scan/scanner.tsx`, `app/api/account/scan/route.ts`, `app/account/page.tsx`, `app/account/collection/page.tsx`, `app/globals.css`, `lib/card-scan.ts`, `lib/scan-image.ts`, `lib/scan-ocr.ts`, `lib/rate-limit.ts`, `lib/security-headers.ts`, `next.config.ts`, `package.json`, `package-lock.json`, `public/ocr/worker.min.js`, `public/ocr/tesseract-core-lstm.wasm.js`, `public/ocr/tesseract-core-lstm.wasm`, `public/ocr/eng.traineddata.gz`, `public/ocr/NOTICE.txt`, `scripts/card-scan-check.ts`, `scripts/card-scan-ocr-check.ts`, `scripts/security-phase-check.ts`, and this audit.

Known limits: the scanner stays in Beta because real listing photographs scored below the text floor and phone browsers were not tested. The catalogue is empty, so a live match will usually be a TCGdex suggestion and is not imported. Edition and finish are confirmed on the scan screen and are not columns on a listing. English is the only OCR language. Generated type can be read; the three real photographs above could not be filled in safely. A holographic, reverse-holographic, or older card was not among the 44 listings. A sideways card has to be rotated before it is readable. Blur can keep a name on clean type and drop the number. The 44 catalogue reviews remain pending.

Checks that passed: the existing security, catalogue, collection, basket, seller, SEO, and scanner scripts; both catalogue language database tests; the permission audit; TypeScript; and `next build` on Next.js 15.5.29. Generated English text was read as above. Live header, cache, listing count, review count, Beta label, confirmation block, camera stop, and full-page policy changes were checked on https://grandmastertcg.co.uk.

Checks that could not be performed: Android Chrome, iPhone Safari, a holographic card, a reverse-holographic card, an older card, and the collection sell form on a narrow screen. The live shop photographs are modern commons and uncommons from two recent sets, and the collection has no rows. No production SQL was run. No review was approved, no card was imported, and no payment was made.

Rollback: deploy commit `0eb48ee` again. There is no scanner SQL to reverse. Redeploying that application removes the page, the route, and the local OCR files. Collection records, listings, orders, and the catalogue stay as they are. Phase 11 is recorded in the next section and is separate from the scanner deployment.

## Offers

Phase 11 is live. Commit `c22a94c` (`Add private offers with a 24 hour payment window and reserved stock.`) was pushed to `main`. GitHub recorded the Vercel status as success, with the description “Deployment has completed”, for `c22a94cb2f4bb0a5306b1c88444ab24702886f6d`. `supabase/offers.sql` was then applied once, as the single transaction already written in that file. A second read-only run of `supabase/permission-audit.sql` on the live database passed. No offer row was created. No payment was taken. The 44 listings and 44 pending catalogue reviews were unchanged. Commission stays 3.5% of the card price, capped at £150 (`COMMISSION_CAP_PENCE` 15000). Postage stays `parcelQuote`. Seller payouts, the £2,500 card ceiling, and the Stripe Checkout Session (`mode: payment`, GBP, no destination charge) are unchanged. Offers are one price for one copy. The migration has no auction, bidding, or reserve-price field. A seller’s private minimum is a floor for that single offer.

Before that SQL, a fresh custom-format backup was taken through the session pooler and restored into a new local database, `gmphase11verify`. The dump is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261208-235946.dump` and is 505,818 bytes. The live database and the restored copy both had 44 products, 44 catalogue reviews, 44 of them pending, 0 orders, 0 order items, 0 catalogue cards, and 0 collection rows. The price, stock, photograph, and catalogue-link fingerprints matched the values recorded before this phase. The offer tables were absent from both. The older local check databases were left in place.

After the migration the same fingerprints, the 44 products, the 44 pending reviews, the empty orders, and the empty collection were unchanged. `offers` exists. It has 0 rows. `listing_offer_settings` has 0 rows, so every existing listing stays with offers off until that seller turns them on.

A seller turns offers on or off for one listing at a time from `/account/offers`. The same page sets a private minimum, a price that is accepted automatically, and an expiry from 1 to 168 hours. The default expiry is 48 hours. Those three settings are stored only for that seller. The public listing response is `{ enabled, own }`. It does not include the minimum or the automatic price. A buyer’s offer history also omits the note that an offer was below the minimum. The seller can see that note.

A buyer offers one price for one copy, and the price has to be below the current asking price. The server reads the pounds-and-pence text and stores integer pence. The buyer can withdraw a waiting, countered, or accepted unpaid offer. The seller can accept, decline, or counter a waiting offer. The buyer can accept or decline the counter. The buyer does not send a counter. Each change is appended to `offer_events`. The offers page groups sent offers, received offers, counteroffers, offers awaiting payment, declined offers, expired offers, paid offers, and in-app updates. Updates can be marked read. No email is sent, and no mail provider was added.

An accepted offer reserves one copy for 24 hours. A waiting offer does not. `offer_try_accept` locks the listing row and accepts only when free stock remains. The payment deadline is always 24 hours from acceptance. The listing’s own expiry still applies while the offer is waiting or countered. Both the buyer and the seller see “Pay by” that deadline. Checkout of an accepted offer sends the offer id and the listing id. The server loads the stored accepted amount, ignores any price in the request, and refuses a second checkout while the first session’s hold is open. It checks the buyer, the listing, the status, the deadline, vacation, pause, and free stock, then builds the existing Stripe line, postage, and commission from that amount. The offer session expires after 31 minutes. Its stock hold lasts 45 minutes, so a payment that is still processing keeps the copy after the 24 hour deadline. A failed payment, an abandoned session, or the hold time passing releases that extra hold. The 24 hour reservation itself ends when `expires_at` passes, even if no job has changed the status. `take_listing_stock` uses the same lock. A normal basket counts every live reservation. When the offers table is missing, checkout treats reservations as zero and keeps today’s stock update.

Expiry is applied when someone opens or changes offers. An offer with an open checkout is left accepted until that checkout hold passes, so a delayed payment is not cleared while it is still processing. A hold is ignored as soon as its timestamp has passed, even if the status row has not been updated. There is no new scheduled job. A private-minimum decline blocks that buyer from another offer on the same card for 24 hours. The message does not contain the minimum. The Stripe webhook and the catalogue and payout cron routes are still not rate limited. `checkout.session.expired` and `checkout.session.async_payment_failed` release the checkout hold. Reading offers is 120 requests per 5 minutes for the signed-in account. Sending or changing an offer is 30 per 5 minutes. The public on/off check uses the existing `market-read` limit.

The new tables are `listing_offer_settings`, `offers`, `offer_events`, `offer_notifications`, `offer_checkouts`, and `offer_blocks`. Row level security is on. `anon` and `authenticated` have no privileges. `service_role` can select, insert, update, and delete those tables and cannot truncate them. The offer functions are executable by `service_role` only. The migration does not update existing product, order, postage, or catalogue rows. The permission audit checks those functions when they exist, and that check passed on the live database after this migration.

Cost is £0. Offers use the existing database, the existing Stripe account, and the existing site. No subscription, recognition service, or email service was added.

Checks that passed on this computer: `scripts/offers-check.ts` (own listing, vacation, pause, a removed listing, sold out, below the asking price, private minimum, automatic acceptance, reserved stock, counteroffers, the fixed 24 hour payment deadline, unpaid payment, stranger access, the cooldown wording, commission of 23p on £6.50, the £150 cap, postage kept out of the commission, and checkout using the stored accepted price); `scripts/offers-db-test.ts` on a disposable PGlite database (the second acceptance of the only copy returns `stock`, paying the reserved offer takes it, a following checkout does not, an expired unpaid offer releases the copy, a paused listing cannot be accepted, an open checkout hold after the deadline still blocks another buyer, the paying buyer can still take that copy, releasing the session frees it, beginning payment on an expired offer returns `expired`, a second probe is blocked, a second open offer and a seller-as-buyer row are rejected, a signed-in role cannot read the minimum, rollback stops while an offer exists, and the listing remains after the empty rollback). `scripts/offers-concurrency-test.ts` used separate database connections against a temporary local database that was dropped afterwards. Two acceptances of the last copy produced one `accepted` and one `stock`. An acceptance and a normal checkout competing for that copy produced one winner. Two payment starts produced one `ready` and one `busy`. Two declined offers from the same buyer produced one placed offer and one block. The existing security, scanner, collection, basket, seller, SEO, market, Stripe, catalogue, grant, and permission scripts passed, including both catalogue language database tests. TypeScript passed. `next build` passed on Next.js 15.5.29.

Signed in on https://grandmastertcg.co.uk, the market showed 44 cards and 44 listings. The account page showed the existing seller controls and an Offers link. The offers page showed empty sent, received, counteroffer, awaiting-payment, declined, expired, paid, and update sections. Its listing selector contained all 44 active listings. A read of that account’s offer settings found 0 enabled, 0 private minimums, and 0 automatic prices. The public Yanma listing still showed £0.99 and 1 in stock, and the page contained no offer form and no private threshold. The public offer check returned `{ "enabled": false, "own": false }`. The catalogue queue returned 44 pending reviews and the page rendered them. No review was approved, dismissed, linked, or imported. No offer setting was saved, no offer was submitted, and no checkout was opened. At 1,280 pixels the offers document scroll width was 1,265 and the settings panel was 843, with no horizontal overflow. At 390 pixels the scroll width was 390, the page was 358, and the settings panel was 321. The form controls stayed inside the panel.

Checks that could not be performed: Android Chrome, iPhone Safari, a live vacation toggle, a live stock change, and a real card payment. There is no accepted offer on the live site, so the “Pay by” line was not on screen. That label is the accepted-offer line in the offers page, and the 24 hour deadline is covered by the database tests. The shop grid still shows stored stock until a reservation exists. One below-minimum attempt can still show that the price was declined. The next attempt on that card waits 24 hours.

Known limits: the shop grid still shows the stored stock. The listing page and checkout subtract live reservations. A private-minimum decline and a waiting offer are different results, so one attempt reveals that the price was too low. The next attempt on that card waits 24 hours, and the response never contains the minimum. An automatic acceptance tells the buyer that their price was high enough, without stating the seller’s threshold. Vacation mode blocks a new offer, a new acceptance, and payment. An offer that was already accepted stays until the 24 hour payment deadline or the seller returns. One buyer has one open offer on a listing. An offer buys one copy of that listing. A waiting offer does not reserve a copy. If the seller reduces stock below the reserved count, payment is refused. A checkout that is still processing holds the copy for up to 45 minutes after it starts. After that, a very late webhook completes the sale only when the copy is still free, and the existing oversold refund runs when it is not. Offer updates stay in the account page.

Rollback: deploy commit `85b79cf` to return the application to the scanner release. While `offers` and `offer_notifications` are both empty, `supabase/offers-rollback.sql` drops the offer functions and the offer tables, including `offer_blocks`. If either table has a row, that file stops and leaves the rows in place. Do not delete a negotiation in order to roll back. The file does not change products, orders, postage, commission, or catalogue rows. Do not run `supabase/offers.sql` again. Phase 12 is live in the next section and is not part of the offers deployment.

## Messages, reviews and moderation

Phase 12 is live. Commit `de78e95` (`Add private messages and verified reviews.`) was pushed to `main`. GitHub reported the Vercel status as success, with the description “Deployment has completed”. `supabase/trust.sql` then ran once, as the transaction already written in that file. The production permission audit passed immediately afterwards. A fresh backup was taken before that migration and restored into the separate local database `gmphase12verify`. The restore matched 44 products, 44 pending catalogue reviews, 0 orders, 0 offer rows, and the price, stock, photograph, and catalogue-link fingerprints. The dump does not contain the messaging tables. The file is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261209-002828.dump`, 532,754 bytes. It was not restored into the live database. After the migration the live database still had 44 products, 44 catalogue reviews, 44 of them pending, 0 orders, 0 offer rows, 0 messages, 0 seller reviews, and 0 moderation records. The same fingerprints matched. The database size was 13,678,259 bytes. No message, review, report, or moderation row was created. No payment was taken. Commission stays 3.5% of the card price, capped at £150. Postage, seller payouts, and the Stripe Checkout Session are unchanged. There is no auction and no bidding. No paid email, SMS, or messaging service was added. The cost of this phase is £0.

A buyer can open a text conversation from a listing, from a seller’s shop page, or from an existing parcel. The same two people have one conversation for a listing, one for an order, and one for the shop itself. The inbox shows the history, the time, and the unread count. Either person can archive a conversation or block the other person. A block stops a new message and leaves the history in place. A participant can report another person’s message as spam, a scam, abuse, or something else. The page warns people to keep payment on GrandmasterTCG and not to share card numbers or passwords. An email address or a telephone number typed into a message is replaced with “[removed]” before it is stored. The account email is not selected into a conversation. Messages are text. The pages render that text as text.

A review can be saved only by the buyer of a paid parcel that has been delivered or marked received, and that has not been refunded. The rating is 1 to 5 stars. Condition, packaging, delivery, and communication are optional. One buyer can review one seller once for that order. A second insert is rejected by the database. A seller cannot review their own sale, and a seller cannot delete a review. The seller can post one public reply. The public shop page labels those rows “Verified purchase”. A new seller is named as a new seller, with no average and no positive percentage, until a real review exists. The average, the review count, the positive share, the count of paid sales that have not been refunded, the member date, the share of paid parcels with a dispatch time, and whether the seller is a business or a private seller are calculated from stored rows. GrandmasterTCG does not authenticate the card and does not guarantee the seller. No paid badge was added.

The moderation page is under `/admin`. It lists open message reports, open review reports, scam reports, abuse reports, active messaging restrictions, and the moderation history. An administrator can open a conversation only when that conversation has a report, and that opening is written to `moderation_actions`. Hiding a message or a review, keeping a report, restricting messages for 30 days, and lifting a restriction each require a written reason and are logged. A hidden review stays in the database and leaves the public average. A seller has no control that hides or deletes it.

`supabase/trust.sql` adds `conversations`, `messages`, `user_blocks`, `message_reports`, `seller_reviews`, `review_reports`, `user_restrictions`, `moderation_actions`, and `trust_notifications`. Row level security is on. `anon` and `authenticated` have no privileges. `service_role` can select, insert, update, and delete those tables and cannot truncate them. The file does not update products, orders, postage, or catalogue rows, and it does not insert a review. The existing permission audit already refuses a public table without row level security or a public grant, and it passed after this file on the disposable database. New messages are limited to 20 in 5 minutes, reviews to 10 an hour, and reports to 10 an hour, using the existing database limiter. Reading messages uses the same style of account limit as offers. The Stripe webhook and the cron routes stay unlimited. In-app notifications cover a new message, a review reminder when a completed parcel is still unreviewed, a seller’s public reply, and a moderation decision. Nothing is emailed.

The privacy notice now says what a message and a review contain, that a signed-in member can download their own copy, and that automatic deletion is not switched on. A data-protection adviser still has to approve how long a message is kept after an order or a dispute is finished, and what an account-deletion request deletes when tax records must stay. That approval is not claimed here. The terms say payment stays on the shop, a review follows a completed order, and a seller cannot delete it.

A typical message is planned at 72 bytes plus the characters in the text. That planning figure is not a disk reading. On an isolated local database, 100,000 short messages used 17,653,760 bytes including 5,013,504 bytes of indexes. Growing that table to 1,000,000 messages used 163,586,048 bytes in total, of which 117,932,032 bytes were the table and 45,588,480 bytes were indexes. Ten thousand notification rows used 1,867,776 bytes including 491,520 bytes of indexes. Inserting the first 100,000 messages took 1,063 ms and counting them took 14 ms. Inserting the next 900,000 took 8.6 seconds and counting one sender’s 900,000 rows took 121 ms. The database was dropped afterwards. An in-memory unread count of 100,000 sample messages took 14.4 ms. A plain web address stays in the message as text. HTML tags are removed. An ordinary email address or telephone number is removed, and a spaced-out address such as “buyer at example dot com” is not. The filter does not catch every attempt. A saved review stays in place if the parcel is later refunded or disputed, and it is not rewritten to a higher rating. A new review still cannot be added to an unpaid, cancelled, or refunded order. A block stops a new conversation on a listing, a shop page, and an order. Reporting still works after a block or an archive. Opening a reported conversation writes a moderation record. A seller with no reviews is labelled “No reviews yet” and “New seller”, with no star rating. Business and private are the account type the seller saved. They are not a check by GrandmasterTCG.

Checks that passed on this computer: `scripts/trust-check.ts` and `scripts/trust-db-test.ts`. The database test used separate buyer, seller, and administrator identifiers on PGlite. It rejected a second conversation for the same listing, a self-review, a second review of the same order, and a message over 2,000 characters. A signed-in role could not read `messages`. The permission audit passed. Rollback stopped while a message existed and, after the rows were removed, dropped the new tables and left the sample listing in place. The existing security, scanner, collection, basket, seller, SEO, market, Stripe, catalogue, offer, grant, and permission scripts passed, including the offer concurrency test and both catalogue language database tests. TypeScript passed. `next build` passed on Next.js 15.5.29.

The messages, reviews, and moderation pages were opened locally, signed out. The messages page showed the payment warning, the inbox, archived conversations, and updates, and it asked the visitor to sign in. The reviews page said a review follows a delivered paid parcel and that a seller cannot delete it. The moderation page listed reports, scams, abuse, restrictions, and history, and it asked for an administrator. At 1,280 pixels the messages page was 880 wide and the document did not overflow a 1,280 pixel window. At 390 pixels the messages, reviews, and moderation documents were 390 wide, the page content was 358, and the moderation reason field was 358. The public contact check returned `{ "ready": false, "own": false }` because this local server has no database connection, so the message button stays hidden until `supabase/trust.sql` has been run. No message was sent and no review was saved.

Checks that could not be performed: a second signed-in buyer, Android Chrome, iPhone Safari, and a real delivered order. There is no completed paid parcel, so a live review could not be saved, and a later refund of a published review was checked in the rules and the database tests rather than on a live order. No public seller profile exists, so the shop page that says “No reviews yet” was not rendered. A block, a report, and an administrator opening a reported conversation were checked in the application rules. They were not exercised against a real member.

Known limits: the contact button and the public reputation block appear only after the migration. Until then the shop pages stay as they are. The contact filter does not catch every way of writing an email address or a telephone number. A long number in a message, such as a certificate number, can be removed by the same rule that removes telephone numbers. A plain web address remains visible as text. If an account has no display name, the name shown is the part of the email before the @ sign, which is the same rule the shop already uses for a seller name. The domain is not shown. A moderator can hide a review, and that review then leaves the public average, but the row and the log remain. A seller cannot do that. A refund or a dispute after publication does not delete the review and does not change its stars. The count of paid sales that have not been refunded no longer includes that parcel. One review covers one seller on one order. There is no automatic deletion. A data-protection adviser still has to set the retention period and the account-deletion rule, and a solicitor still has to advise on UK data protection and any Online Safety Act duties for user-to-user messages and reviews. The shop grid is unchanged.

The migration has been run. Before it, the public contact check returned `{ "ready": false, "own": false }`. After it, the same Yanma listing returned `{ "ready": true, "own": false }` for a signed-out request. The public product API did not contain conversation or review fields. `robots.txt` still allows the public site, and the sitemap lists the shop, the terms, the privacy notice, the games, and the 44 listings. It does not list `/account/messages` or `/account/reviews`. Those pages, and `/admin/moderation`, carry `noindex`.

Signed in on https://grandmastertcg.co.uk, the market showed 44 cards and 44 listings. Messages showed the payment warning, an empty inbox, an empty archive, no updates, 0 unread, and the download button. Reviews said a review follows a delivered paid parcel and that a seller cannot delete it. There was no completed order waiting for a review, no review written, and no review of a sale. Moderation loaded for the administrator and showed no open message reports, review reports, scam reports, abuse reports, restrictions, or history. The reason field was empty and no decision was saved, so no moderation record was written. The Yanma listing still showed £0.99 and 1 in stock. Because that signed-in account is the seller, the page showed “Your messages” and did not show a box for writing to itself. No message was sent. The catalogue queue showed 44 Dismiss buttons. None was clicked, and nothing was imported, approved, or linked. There is no public seller shop page, so the “No reviews yet” heading was not on screen. That heading is in the seller profile component and is covered by the local checks. At 1,280 pixels, messages and reviews were 880 wide inside a 1,280 window with no overflow. Moderation was 880 wide, the reason field was 880, and the document scroll width was 1,265. The listing scroll width was 1,265. At 390 pixels, messages, reviews, moderation, and the listing all scrolled at 390. The page content was 358, the moderation reason field was 358, and none overflowed.

Rollback: deploy commit `404d95c` to return the application to the offers release. While `messages`, `seller_reviews`, and `moderation_actions` are empty, `supabase/trust-rollback.sql` drops only the messaging and review tables. If any of those three tables has a row, that file stops and leaves the rows in place. Do not delete a message or a review in order to roll back. The file does not change products, orders, postage, commission, or catalogue rows. Do not run `supabase/trust.sql` again.

## Remaining priorities

- Ask a data-protection adviser about the earlier public read of business seller details.
- Add the legal name and address to the terms when those details are supplied.
- Leave Magic downloads off until Scryfall, or Wizards, confirms that a commission marketplace may store the card facts. The Fan Content Policy on its own is not that confirmation.
- Leave every other non-Pokémon provider disconnected until that game’s publisher permission is confirmed. The table above is the current list.
- Keep every catalogue language paused until an administrator deliberately selects it. Do not import the full catalogue without a separate decision.
- Keep running `supabase/permission-audit.sql` after each shop migration.
- Finish the Search Console URL-prefix property for `https://grandmastertcg.co.uk` when an HTML check can be placed on the site. Do not change DNS for it.
- Phase 7 seller tools are live. Do not run `supabase/seller-tools.sql` or `supabase/seller-tools-search.sql` again.
- Phase 8 basket optimisation is live. No SQL was required.
- Phase 9 collection manager is live. Do not run `supabase/collection.sql` again.
- Phase 10 card scanner is live on `18dc5b2`. It stays labelled Beta. No scanner SQL was added.
- Phase 11 offers are live on `c22a94c`. `supabase/offers.sql` has already been applied. Do not run it again.
- Phase 12 messaging, reviews, and moderation are live. Do not run `supabase/trust.sql` again.

## Smart basket

Phase 8 is live. Commit `4d1f88e` (`Add basket optimisation that leaves the saved basket unchanged until the buyer accepts it.`) was pushed to `main`. Vercel reported that production deployment Ready in 44 seconds, and the blue Production assignment moved from `3b95d88` to `4d1f88e` on https://grandmastertcg.co.uk. No listing, order, or payment was created. Commission, postage prices, Stripe settings, seller payouts, and the catalogue were left as they are. No database migration was added, and no production SQL was run.

The basket drawer can optimise the current basket. The buyer can ask for the lowest total, or for the fewest sellers and deliveries, and can set a preferred minimum condition and preferred sellers. Language, edition, and printing stay as they are. A replacement is never a worse condition than the card already in the basket. The comparison shows the original and optimised card cost, postage, seller count, and total, plus the saving in pounds and as a percentage. Each proposed replacement shows its seller, price, condition, language, and photographs. The saved basket stays until the buyer chooses Use this basket. If nothing is cheaper, or if a delivery preference finds no smaller set of sellers, the basket stays and the screen says why.

Use this basket asks the server to read the proposed listings again. It checks price, stock, postage inputs, whether the listing is active, whether it is paused, and whether the seller is on vacation. It also checks that the saved basket is still the basket that was optimised. A changed basket asks the buyer to optimise again. A changed listing is priced again and shown for review. The server does not reserve stock and does not call Stripe. Checkout still runs its own validation before payment.

A replacement must match the game, set, collector number, language, edition, finish, printing, condition, product type, and bundle size and quantity. A verified catalogue identity is used when the catalogue language matches the listing. A normal card is not swapped for a reverse holographic, holographic, promotional, or first-edition card. A blank finish, edition, or collector number is not treated as a match. A graded card, including a condition outside the raw sale grades, stays on the chosen listing. An unverified catalogue link stays on the chosen listing. Several sellers can supply one quantity. The same unit of stock is not used twice, and a listing is not asked for more cards than it has.

Postage is `parcelQuote` in `lib/shipping.ts`, once per seller. That is the function checkout uses. The buyer total is the card prices plus that postage. Commission stays 3.5% of the card prices, capped at £150, and is not added on top of the buyer total. A seller whose cards would pass £2,500 is excluded. That ceiling is `MAX_CARD_PENCE` (250000), the same limit checkout uses. An equal total keeps the current listings. A result is described as the lowest total only when every compared combination was priced. Larger baskets say the result is not guaranteed to be the cheapest.

The search reads at most 80 listings for a card and compares at most 12 offers, always keeping the current listing and sellers already in the basket. Exact pricing is used when there are at most 12 lines and at most 20,000 supply plans. Larger baskets use a bounded search: current listings, one pass per seller up to 40 sellers, then three local passes. The route accepts at most 50 lines, the same cap as checkout. The request limit is the existing `basket-optimise` rule, 30 looks per 5 minutes for a signed-in buyer, and the same limit by address otherwise. The Stripe webhook and the cron routes are not covered by that rule.

Measured on this computer, in process, with synthetic offers rather than a live database. The five-card result matched an independent exhaustive total.

| Cards | Search | Time | Response | Optimised total |
| --- | --- | --- | --- | --- |
| 5 | Exact | under 1 ms | 1,539 bytes | 1140 pence |
| 20 | Bounded | 1 ms | 5,423 bytes | 3775 pence |
| 50 | Bounded | 2 ms | 13,177 bytes | 9635 pence |
| 100 | Bounded | 5 ms | 26,229 bytes | 18135 pence |

The 100-card measurement calls the optimiser directly. The basket route still stops at 50 lines. These times do not include a database round trip. A lookup that hits the 80-listing or 12-offer cap is marked incomplete, so it is not called the cheapest.

`scripts/basket-optimise-check.ts` passed before the push. It covers exact printing and finish, graded cards, condition upgrades without downgrades, postage consolidation, Special Delivery, quantity splits, overlapping stock, preferred sellers, fewer deliveries, a five-card exhaustive comparison, the four basket sizes, stale prices, an unchanged basket, the £2,500 cover, the commission cap, the incomplete-search wording, and the higher-cost warning. `npx tsc --noEmit --pretty false --incremental false` passed. The existing check scripts passed: seller tools, audit stage, security phase, SEO, market query, and Stripe events. The local database tests passed: seller tools, security grants, catalogue language, catalogue providers, catalogue set language, more catalogue languages, and `scripts/permission-audit.ts`. `npx next build` passed on Next.js 15.5.29 and includes `/api/basket/optimise`.

Live checks on 8 December 2026, after `4d1f88e` was the current production deployment:

- The homepage returned HTTP 200 and showed 44 cards and 44 listings.
- A search for Yanma returned 1 card and 1 listing.
- The existing basket was still there after a reload: one Near Mint card at £0.99, Large Letter postage £2.90, and a total of £3.89.
- The basket showed Lowest total cost, Fewest sellers and deliveries, the minimum-condition choice, and a preferred-seller choice.
- Signed in as the listing's own seller, Optimise basket returned the existing own-listing message and left the quantity at 1. Checkout stayed disabled with “Remove your own listings”.
- A signed-out optimisation of the public Yanma listing kept that listing. Cards were 99 pence, postage was one Large Letter at 290 pence, the seller count stayed 1, and the saving was 0. The reason was that no other listing matches the game, set, collector number, language, edition, finish, condition, and bundle. The listing was active, not paused, and the seller was not away. Its catalogue link is empty.
- An invalid listing id and an empty basket each returned HTTP 400, “Your basket is empty or invalid.”
- Accepting a result after the basket quantity had changed returned HTTP 409 and asked for the basket to be optimised again. It did not report the result as accepted.
- Accepting a result with a stale price returned the current 99 pence price and asked for the revised basket to be reviewed. It did not report the result as accepted.
- At a 390px width the basket drawer filled the screen and still showed the optimise controls. The page itself did not scroll sideways.

No second seller offers the same printing, and no live listing is linked to the catalogue. Live seller replacements, paused listings, and vacation shops were therefore not observed on the shop. Those cases were covered by the synthetic tests. The live Yanma response did include pause and vacation fields, both false. No payment, refund, or seller transfer was created.

Database requirement: none. Phase 8 adds no table, column, function, or grant.

Files: `lib/basket-optimise.ts`, `app/api/basket/optimise/route.ts`, `app/home-market.tsx`, `app/globals.css`, `lib/rate-limit.ts`, `scripts/basket-optimise-check.ts`, and this audit.

Rollback: deploy `3b95d88`. Baskets already saved in a browser stay as they are. There is no database change to undo. Do not run SQL as part of the rollback.

## Collection manager, live

Phase 9 is live. Commit `2e065c6` (`Add a private collection that stays closed until its tables exist and keeps sold copies in step with stock.`) was pushed to `main`. GitHub recorded the Vercel check as successful for that full commit. The Vercel deployment `AeCUQjPpb` is Ready, its environment is Production and Current, and its domains include `grandmastertcg.co.uk`. The live page serves `/account/collection` with `noindex, follow`, and its shared build file matches the local production build. No catalogue card was imported, the 44 pending catalogue reviews were not approved, and no payment, refund, seller transfer, or marketplace listing was created. Commission stays 3.5% of the card prices, capped at £150. Postage, Stripe settings, and seller payout rules are unchanged. No paid notification service was added.

Before the push, a fresh backup was taken through the session pooler and restored into a new local database, `gmphase9verify`. The earlier local copies were left in place. The dump is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261208-223828.dump`, 491,249 bytes. The restored copy matched production: 44 products, 44 pending catalogue reviews, 0 orders, 0 order items, 0 catalogue cards, 0 Stripe events, 12 paused Pokémon languages, 10 paused Magic languages, 0 selected languages, and the price, stock, photograph, and catalogue-link fingerprints. The live database was 12,793,523 bytes. Collection tables and purchase-time sale columns were absent.

`supabase/collection.sql` was then applied once, as one transaction. `supabase/permission-audit.sql` passed with no findings. The five collection tables have row level security. `anon` and `authenticated` have no privileges on them. `service_role` can select, insert, update, and delete them, and cannot truncate them. After the migration the same marketplace counts and fingerprints were unchanged, the collection tables were empty, and the database was 13,047,475 bytes. The order item table gained `sale_catalogue_id`, `sale_condition`, `sale_language`, and `sale_grade` for purchases made after this migration. Existing orders were already zero, so nothing was backfilled from current listings.

A valuation reads those purchase-time columns and only delivered, non-refunded parcels. It does not read the listing as it stands later. Fewer than three matching completed sales, a missing snapshot, or a manual card returns “Valuation unavailable”. A linked sale reduces both the listing stock and the owned collection quantity by the linked copies sold. A cancellation before payment does not take stock, so the collection stays as it was. A refund does not restore marketplace stock, so it does not put the collection copies back. Only the oversold rollback restores the copies that sale had removed. A manual stock edit does not change the owned quantity. One listing cannot be attached to two collection rows, and the linked quantity cannot exceed the owned quantity.

Collection writes check the live database size. A bulk import is refused when that size cannot be read or when the next rows, plus the 256 MB shop reserve, would pass the 500 MB database budget. A single card can still be saved when the size cannot be read. The row cap is 20,000 and one import stops at 10,000. Until the tables exist, the page and API say “Collection storage is not ready yet.” Checkout still works if those tables or the sale columns are absent.

Signed-in collectors get a private My collection page at `/account/collection`. A card can record the game, name, set, collector number, language, edition, finish, condition, grade, quantity, purchase price, purchase date, and a note. A catalogue id is copied only when that printing exists and has a verified language. Otherwise the card is stored as a manual entry, including for Magic and every other game without a catalogue provider. Adding a card writes `collection_items` only. It does not insert a product and does not list the card for sale.

The dashboard counts cards owned, unique printings, sets being collected, duplicate printings, recently added cards, and the purchase spend recorded on the cards that have a price. Cards with no purchase price are counted separately and are not given a guessed price. The list can be searched, filtered, sorted, and paged at 24 cards.

Set goals store the game, set, language, edition, finish, and either standard or master completion. A percentage is shown only when the shop catalogue lists the slots for that choice. Languages and editions stay apart: a blank choice is not treated as every language or every edition, and the page says to choose one instead of showing a combined percentage. Standard completion counts each collector number once for that language and edition. Master completion counts each finish, and it shows no percentage when any catalogue printing has a blank finish. The live catalogue has no cards, so a set goal currently says the catalogue coverage is incomplete and shows no percentage. The page does not invent a set size.

Missing cards are listings that are active, in stock, not paused, and not in a vacation shop. A verified catalogue printing matches only that catalogue id. A manual card matches only when the game, set, number, language, edition, and finish are all present and equal. The collector can filter by a minimum condition, and a worse condition is left out. The page shows the seller and price. Preview completion cost calls the existing `/api/basket/optimise` route, so the postage is the same `parcelQuote` checkout uses. Nothing is written to the basket until the collector chooses Add the selected cards to my basket, or separately chooses the reviewed cheaper cards. The optimiser does not accept a replacement by itself.

A wishlist stores the printing, desired condition, quantity, and an optional target price. Available sellers are shown when a listing matches that printing and condition. One seller can be added on its own. Several can be previewed and then added with a separate button. Neither path changes the basket before that click.

In-app alerts can say that a wishlist card is available, that the lowest current price is at or below the target, or that a missing catalogue card has stock. The same alert is not inserted twice. One refresh stores at most 20 new alerts. The collector can turn alerts off, mark one read, and record an email opt-in. The email choice defaults to off. No collection email is sent, because the shop has no collection mail sender and no paid mail service was added. Alerts are created when the alerts page is opened. There is no new cron.

Duplicates are extra copies of one verified printing, or of one fully entered manual printing. A different finish, edition, language, or condition stays on its own row. The collector marks each row keep or sell. That mark does not create a listing.

Sell opens the existing listing form with the card's name, game, set, number, and language filled in. The seller still has to confirm the price, quantity, and condition, provide front and back photographs, and meet the existing seller checks. The listing is created only by that submission, through `/api/account/listings`. Linking is a second explicit step. The linked quantity cannot exceed the owned quantity or the listing stock, and one listing cannot be linked to two collection cards. The owned quantity is not added on top of the listing stock. A later sale of that listing removes the linked copies from the collection. A manual reduction of listing stock lowers only the linked count.

A value is the median of completed GrandmasterTCG sales for the same verified catalogue printing, condition, language, and grade. A sale counts only when its parcel is delivered and not refunded. Three matching sales are required. The result shows the number of sales and the valuation date. Current asking prices are not used. Fewer than three sales, a manual card, or a different condition, language, or grade shows Valuation unavailable. The tests used sale figures in memory. No synthetic sale was inserted into the local shop database or production.

CSV export prefixes a cell that starts with a spreadsheet formula. CSV import checks the header, the game, the quantities, the dates, and formula cells, then shows a preview. An existing printing and condition is skipped unless that line is ticked to merge. Saving the import writes collection rows only. It does not create listings. Another collector's rows are not included.

`collection_items`, `collection_goals`, `wishlist_items`, `collection_alerts`, and `collection_settings` enable row level security. `anon` and `authenticated` have no privileges on them. `service_role` can select, insert, update, and delete them, and cannot truncate them. The collection page is under `/account`, so the account layout's `noindex` covers it. It is not added to the public sitemap, and the public product API does not read these tables. Every collection route starts from the signed-in user and filters `owner_id` to that user. The new limits are `collection-read` (120 per 5 minutes), `collection-write` (60 per 5 minutes), and `collection-import` (6 per 10 minutes), all scoped to the user. The Stripe webhook and the cron routes are not rate limited.

A collection is capped at 20,000 rows, and one import at 10,000. The planning figure is 480 bytes a row, so 1,000 rows are about 0.48 MB and 10,000 rows are about 4.8 MB. That sits inside the 256 MB reserve kept for shop data and does not use the catalogue printing ceiling. It is a planning figure, not a reading of the live disk. The catalogue search on this page reads the shop catalogue only and does not call a card provider.

Measured in process, with the cards built in memory rather than inserted into a database: 1,000 cards in 1.6 ms and 10,000 cards in 14.4 ms. Those times cover the dashboard totals and the duplicate groups.

`scripts/collection-check.ts` passed. It covers language, finish, and edition separation, missing identity fields, dashboard totals, duplicate rows, standard and master completion, incomplete catalogue coverage, mixed languages and editions, minimum condition, verified printing matches, valuation from three synthetic sales and the refusal below that, formula-safe CSV, import preview and merge, alert deduplication, the 20-alert cap, disabled alerts, and the 1,000 and 10,000 card timings. `scripts/collection-db-test.ts` applied `supabase/collection.sql` on PGlite, ran `supabase/permission-audit.sql`, rejected a linked quantity above the owned quantity, rejected one listing linked to two cards, rejected a direct read by the `authenticated` role, and stopped `supabase/collection-rollback.sql` while a collection row existed. After the row was removed, the rollback dropped only the collection tables.

Before deployment, `scripts/collection-check.ts` passed, including the purchase-time valuation, linked sale and restore, storage room, removal, and the closed-until-migrated checks. One thousand cards took 1.7 ms and 10,000 cards took 15.5 ms, both in memory. `scripts/collection-db-test.ts` passed on PGlite, including the permission audit and the rollback guard. The existing basket, seller, security, SEO, market, Stripe, catalogue, and grant checks passed. TypeScript passed. `npx next build` passed on Next.js 15.5.29.

Signed in on the live site, the checks used one reversible collection and then removed it. The dashboard showed 1 card, then 2 owned copies and £3.00 after the quantity was edited, with the recent card named. Search found that card. A damaged-condition filter hid it. A set goal for the same set said the catalogue has no cards for that language and showed no completion percentage. The wishlist saved the same printing, said it was not in the basket, and found no matching listing. Notification settings saved with in-app alerts on and email off, and the page said collection email is not sent. There were no alerts. A CSV preview showed one new card and left out a formula row. The preview was not saved. The export contained the owned card, quantity 2, purchase price 150 pence, and `X-Robots-Tag: noindex`. Show valuation said “Valuation unavailable”. Sell opened the confirmation form. Submitting it without the confirmation checkbox stopped at “Confirm the price, quantity, condition and photographs before creating a listing.” No listing was created. The public market still listed 44 listings and did not mention a collection or wishlist. The sitemap did not mention a collection. An unsigned collection request returned 401. At 390 pixels the filters stack and the document does not grow wider than the screen, but the card table and the open sell form clip inside the row. Remove my collection then cleared the test card, wishlist, set goal, and alerts. The shop basket already in the browser was left unchanged.

The only live listing belongs to the signed-in seller. A smart-basket preview of that listing was refused with the existing own-listing message, and it did not change the basket. There is no second seller, so a live replacement and a missing-card offer could not be shown. The collection page still calls the existing optimiser and writes the basket only after an explicit button.

Outstanding limits: the catalogue is empty, so set percentages stay unavailable. There are no completed sales, so valuations stay unavailable until future delivered sales have purchase-time snapshots. Collection email is stored and not sent. The collection table can scroll sideways on a narrow screen. The sell form inside a row was not rechecked because the collection has no cards. The 44 catalogue reviews remain pending. Phase 10 is live and labelled Beta.

Rollback: deploy `a6a61f5` only if this SQL had not been applied. Now that it has, `supabase/collection-rollback.sql` drops the collection tables only when they are empty. If a collection card, wishlist card, set goal, or alert exists, that file stops and leaves the rows in place. Do not delete a collector's rows as part of a rollback. Do not drop products, orders, or catalogue rows. Do not run `supabase/collection.sql` again.

## Phase 14

Commit `3d31e36` is deployed. It makes the popular-set line say “listings”, names each Add button with the card, and stacks the collection table under 700 pixels. Vercel reported the deployment successful. On the live homepage the set buttons read “27 listings” and “17 listings”, and the Add buttons include the card name. At 390 pixels the page scroll width was 390. At 1,280 pixels it was 1,265. The collection CSS is on the live site. The collection has no cards, so a filled row was not measured there. A read-only check after deployment still shows 44 listings, 44 pending catalogue reviews, 0 catalogue cards, and all 12 Pokémon languages unselected and paused. No listing was edited, no review was approved, and no card was imported. Commission remains 3.5 percent with a £150 cap. Postage, payouts, schedules, and the Stripe charge-then-transfer design were not changed.

The production project is on Vercel Pro. The cycle 9 December 2026 to 9 January 2027 showed $0.00 of the $20.00 included credit used. Observability Plus is on and is priced at $1.20 per million events, with no base fee. This cycle has 1 event. Flat Rate CDN’s included tier is 1 million requests and 1 TB. This cycle has 24 requests and 93 kB. Neither was purchased or changed. The team spend budget is $200 with $0 used. A budget alerts. It does not stop usage unless “Pause production deployments” is on, and that pause takes the site offline. The lowest practical hard stop is about $20 of on-demand usage past the included credit, with pause on. That setting was not changed. `vercel.json` was not edited.

No `sk_test` key is on this machine, so the Stripe test API was not called and the buyer, seller, refund, dispute, and payout dashboard tests were not run. The Stripe dashboard did not load in the automation browser, so this account’s Connect pricing choice is not verified. Stripe’s published UK pages say “You handle pricing” is £2 per monthly active connected account plus 0.25% + 10p per payout, and “Stripe handles pricing” has no platform account or payout fee. Standard UK cards are published at 1.5% + 20p. No live key was used and no charge was created. A test must use a separate database and a test webhook, never the production project.

Commit `80de71b` is deployed. Vercel reported that deployment successful. It went out after the database functions and the finish column were already in place. The fresh backup is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261209-130755.dump`, 555,953 bytes. It was restored into the new local database `gmphase15verify`. The shop rows matched production before either change: 44 products, 44 pending reviews, 0 orders, 0 offers, 0 messages, 0 seller reviews, and 0 catalogue cards. The price, stock, photograph, and catalogue-link fingerprints were still `78b04be1084eea40d3c9db9d6953cb95`, `6865fb8b7d2b651e9417c6142a8d8016`, `07e8aa2fec60f999577c7a0b34ada600`, and `12122e813d0e0aca9899de3a54d26c33`. The local restore skipped Supabase’s vault extension and hosted roles. It was not restored into the live database. The older local check databases were left in place.

`supabase/market-available-stock.sql` ran once and committed. The production permission audit passed. `market_available_stock` and `market_hold_counts` are security invoker. Only `service_role` can execute them. Buyer-facing search, offers, facets, and rails now use stock that is not held by an accepted offer. Seller inventory still shows stored stock. `supabase/catalogue-finish.sql` then ran once in its own transaction. The permission audit passed again. All 44 finishes were still empty, all 44 reviews were still pending, and none was linked. The same fingerprints were still true. Twelve TCGdex languages and ten Scryfall languages stayed paused and unselected.

To roll the search back, deploy `b985db8` and then run `supabase/market-available-stock-rollback.sql`. It restores the previous search functions and drops the two helpers. It does not change listings or offers. `supabase/catalogue-finish-rollback.sql` drops the finish column only while every value is still empty. If a finish has been saved, that file stops. Do not restore the dump into the live database.

After the deploy, the public market API still reports 44 groups and 44 listings. The homepage still says 27 listings and 17 listings, and the Add buttons still include the card name. Seller inventory still says 44 matching listings. Croconaw still shows stored stock 2 and Yanma still shows stored stock 1. Catalogue administration shows 44 reviews, each “Not selected.”, and no saved finish. No Normal, Reverse Holo, Dismiss, Import, Approve, Preview, or Link button was clicked. The live shop has 0 offers, so a reserved copy disappearing from the grid was proven on the local test and not on a live offer.

The 44 suggestions match English TCGdex cards. Each of those 44 has only a normal variant and a reverse variant. The two-set pilot is 539 cards: Destined Rivals `sv10` has 244 and Ascended Heroes `me02.5` has 295. Those sets also contain holofoil cards. `sv10-200` is holofoil only. The 44 reviews are not asked to choose it. A blank finish is shown as Not selected, never as Normal. The import itself is recorded in the next section.

A local test covered two reservations, the reserved buyers paying their own copies, a failed checkout, a delayed hold, and an expired offer. Concurrent purchases passed in the existing offer test. On a local database the page search took 18 ms at 1,000 listings, 57 ms at 10,000, and 366 ms at 100,000. That measurement database was dropped.

Search Console still has no property. Three attempts submitted the empty domain form, and Google rejected each one. DNS was not changed. The manual URL-prefix step and the later Stripe profile read are in the order-email section. Submit `https://grandmastertcg.co.uk/sitemap.xml` only after the URL-prefix property is verified.

The legal name, postal address, company number, and VAT number are still absent. They were not invented. The solicitor, accountant, and data-protection questions are in `GRANDMASTERTCG_LAUNCH_AUDIT.md`. Nothing in this record says the shop is legally compliant. The Supabase organization is on the Free plan. On 9 December 2026 the dashboard showed Nano compute, a healthy database, 27.82 MB of the 0.5 GB database allowance, no file storage used, 0.011 GB of 5 GB egress, and 2 monthly active users. The spend cap is on. Scheduled backups are not included on this plan, and a Free project can pause after a week without activity. Nothing was purchased.

The front photograph of each of the 44 listings was reviewed the same day. None shows a holofoil picture. A reverse holo of these cards is a light pattern on the frame and text, and these photographs do not show that pattern clearly enough to choose. All 44 reviews stay Not selected. No finish was saved, and no review was approved.

The Connect profile was later read in the sandbox and left unchanged. Stripe fee collection is the platform. Test charges, seller onboarding, refunds, disputes, transfers, payouts, and webhooks remain outstanding. No live key was used and no charge was created. The detail is in the order-email section.

The postage figures still match Royal Mail Tracked 48 online prices read on 9 December 2026: Large Letter £2.90, Small Parcel £3.75, Medium Parcel 2kg £5.70, and Medium Parcel 10kg £7.55. The live terms now name Royal Mail Tracked 48 and say packaging is not included. Special Delivery still starts above £75 and the compensation amounts were not changed. No postage amount was changed. The existing test suite, the two catalogue language database tests, TypeScript, and `npx next build` on Next.js 15.5.29 passed before the deploy. The production permission audit passed after each migration. The later email check is in the section below.

## English catalogue pilot

On 9 December 2026 the approved English-only pilot was stored. The backup before it is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261209-132934.dump`, 558,783 bytes. It was restored into `gmphase16verify` and the shop fingerprints matched: 44 products, 44 pending reviews, 0 orders, 0 offers, 0 messages, 0 catalogue cards, and the same price, stock, photograph, and catalogue-link hashes.

The live Import button was then tried. It saved nothing. The importer sends `variant`, and `catalogue_cards` has no `variant` column. The 539 cards were fetched from the English TCGdex API, 541 requests in total, and stored with the fields the importer is allowed to keep: name, set, number, rarity, finish, edition, language, source id, and a TCGdex image address. No price was stored. Destined Rivals has 416 printings and Ascended Heroes has 485. The finishes are 307 normal, 343 Reverse Holofoil, and 251 Holofoil. `sv10-127` is normal and reverse. `sv10-200` is Holofoil only. Every row is English.

After the commit the same four fingerprints were unchanged. There are still 44 products, 44 pending reviews, 0 chosen finishes, and 0 linked listings. English is selected and paused. Only `sv10` and `me02.5` are selected, and both are synced. The other eleven TCGdex languages and Scryfall are paused. The catalogue sync row is paused, so the 08:00 job will not download another set. A second insert of an existing source id is rejected. The public market still shows 44 listings. Croconaw still has stock 2 and is not linked. Before the importer deploy, the public Holofoil card page had no image tag and the picture address was still in the page data.

The backup after the import is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-after-pilot-20261209-133859.dump`, 610,846 bytes. Restoring it into `gmphase17verify` ignored the usual hosted-role errors and matched those counts. The restored database is 14,513,843 bytes. The catalogue table, including indexes, is 1,171,456 bytes. Neither dump was restored into the live database. The older local check databases were left in place.

Rolling the pilot back means deleting only the 901 English rows for these two sets and clearing their selected and synced flags. That was not run. The insert fix is recorded in the next section and is now deployed.

The same day’s automated tests passed, including the offer, stock, and catalogue language tests. TypeScript passed. `npx next build` passed on Next.js 15.5.29. No commission, postage, payout, or schedule figure was changed. No DNS record was added. No Stripe charge was created. Search Console still has no property. The legal name, postal address, company number, and VAT number are still absent and were not invented. The email check is in the section below.

## Importer alignment

The live importer failed because `catalogueCardFields` keeps a printing key named `variant` for the source id and for a slug clash, and `saveCards` copied that whole object into the insert. `catalogue_cards` has no `variant` column. Finish, edition, and `source_id` already separate Normal, Reverse Holofoil, and Holofoil. No column was added. `catalogueInsertFields` now removes `variant` before the insert. The single-card import and the Scryfall insert already listed their columns and did not send `variant`. An incomplete provider list, a short read, or a failed card read cannot mark a set synced.

`presentCatalogueCard` removes a TCGdex or Scryfall picture address from the public catalogue search, the public card page, its metadata, and the signed-in single-card import response. Seller photographs are unchanged. Prices are still not stored.

Commit `1c9c870` was pushed to `main` on 9 December 2026. Vercel reported that production deployment Ready on `grandmastertcg.co.uk`. The same automated suite, both catalogue language database tests, TypeScript, and `npx next build` on Next.js 15.5.29 passed before the push and again after it. The production permission functions were not changed, so `permission-audit.sql` was not run again. The local grant test passed. No production SQL was run.

After the deploy, the public Murkrow search returned the normal, Reverse Holofoil, and Holofoil rows with no picture address and no price. The Holofoil card page has no image and shows the TCGdex text notice. The Yanma listing still shows the seller’s front and back photographs. The market still reports 44 groups and 44 listings. A seller search showed the three Murkrow printings, and choosing Holofoil filled the unsaved listing form with that finish. The collection search and the scanner showed both Ascended Heroes Croconaw `042` printings from the shop catalogue. The wishlist form is typed fields and was not saved. Nothing was added to a collection, wishlist, or listing. The admin page still shows 44 reviews, all Not selected, and no approve button was used. English remains the only selected TCGdex language, its two sets are finished, and every language import is paused. Scryfall stays switched off. No further set was imported.

The isolated repeat test stored three English printings and one Japanese printing, imported the English card again without adding rows, and rejected a duplicate source id.

## Order email

On 9 December 2026 Resend already had `grandmastertcg.co.uk` verified on the free plan. Transactional allowance is 3,000 a month and 100 a day. Receiving was off and sending was on. No plan was bought. No DNS record was added. Receiving was turned on on 15 December 2026. The current record is in the support inbox section at the end of this file and in `GRANDMASTERTCG_FULL_AUDIT.md`. The published records, which must stay as they are, are the DKIM TXT at `resend._domainkey.grandmastertcg.co.uk`, the CNAME `rsend.grandmastertcg.co.uk` to `rsend-euw1.forge.rmta.net`, and the CNAME `send.grandmastertcg.co.uk` to `send.forge.rmta.net`. `send` is Resend Forge’s own verified sending name. Do not put another record on it. On 9 December 2026 the root had no TXT and no MX. The MX added on 15 December 2026 is recorded at the end of this file. DMARC stays `v=DMARC1; p=none;`. The full DKIM value is in `GRANDMASTERTCG_LAUNCH_AUDIT.md`.

A sending-only key named `production-orders`, limited to this domain, is the Vercel Production value of `RESEND_API_KEY`. The value is not written here. The local copy and the clipboard were cleared. The two older Resend keys were left in place. `ORDER_FROM_EMAIL` is unset because the code already sends as `GrandmasterTCG <orders@grandmastertcg.co.uk>`.

Vercel production deployment `EhHc7r9fJxCeVg5Nkci6GBTJaekt` is Ready. It redeploys the current `main` commit with that Production setting. The domain is `grandmastertcg.co.uk`. No application file changed.

One message was sent to the mailbox that owns the Resend account. Resend id `01a25b26-fb64-77a4-a45e-42667c2cfa10`, subject “GrandmasterTCG order notification test”. It arrived in that inbox. Usage then read 1 of 3,000 and 1 of 100. No customer was emailed and no order was created.

The six application templates were then sent to that same mailbox, with no production order and no customer recipient. The isolated sale was 1 × Isolated test card at £1.00, commission 4p, Large Letter postage £2.90, buyer total £3.90, and seller proceeds £3.86. The ship-to line was a synthetic test address. The tracking number was `ISOLATEDTEST0001`. Resend accepted every message, and each one was opened in the inbox:

- Your GrandmasterTCG order, `01a25b34-f043-73e7-be15-a6199f1b4fea`. Payment received for £3.90. Links to `/account` and `/terms`.
- You have a GrandmasterTCG sale to post, `01a25b34-f0cd-7bba-9fdc-308b68161d85`. You receive £3.86.
- Your GrandmasterTCG parcel has a tracking number, `01a25b34-f14f-77a3-b361-f018d63f8269`. Royal Mail: `ISOLATEDTEST0001`. No Royal Mail tracking URL.
- Your GrandmasterTCG parcel has been refunded, `01a25b34-f1c8-7cc1-b24b-29e8881dea10`. No pound amount.
- A GrandmasterTCG sale was refunded, `01a25b34-f242-7715-92da-b943ced6e2bc`. “You are not paid for this parcel.” No pound amount.
- You have been paid for a GrandmasterTCG sale, `01a25b34-f2b9-7c02-8ef6-e8a91fcce4f6`. £3.86 sent to the Stripe payout account.

None of the six includes an order id. They are plain text. A print view of the order email and of the payout email each fitted one sheet, with the links on their own lines. A phone-width browser was not used. The temporary sending key used for these six was deleted. `production-orders` and the two older keys remain. Usage after the six sends was not re-read.

A local check of the mail, fulfilment, and shipment code confirmed that payment and stock, the tracking number, the transfer, and the refund are saved before the corresponding email. A thrown network error and an HTTP error are caught and do not undo those steps. `deliver()` does not read the HTTP status, so a rejected send is ignored after the payment is saved. A missing key still returns without sending and without a buyer-visible error.

Search Console was tried again the same day. URL prefix was selected and `https://grandmastertcg.co.uk` was entered. The Continue control under that field was not the control that submitted, and Google rejected an empty domain. That was the third rejection. No property exists. The sitemap was not submitted and DNS was not changed. The next step is manual: Add a website, choose the URL prefix tab, confirm the field, and press Continue under that field, then choose the HTML tag. Do not use the Domain tab. No token exists, so no deployment is requested yet.

The sandbox Connect platform profile was read and not edited. Stripe warned that those settings affect live mode. The page titles the rows as recommended defaults for the integration. It shows buyers purchasing from the platform, sellers paid individually, platform liability for refunds and chargebacks, with that acknowledgement completed on 4 December 2026, and Stripe fee collection by the platform. Onboarding is hosted by Stripe, the dashboard is Express, and seller compliance is Stripe. The optional compliance acknowledgement was not clicked. The pricing tool still has no application fee. Get started was not clicked. Checkout does not set an application fee. Commission is kept by reducing the later transfer. Plans and fees showed a Radar custom plan of £0.08 per screened transaction, £0.75 per monthly active connected account, and £0.004 per abuse event. No card rate was shown, and the Fees tab said there are no fees yet. Connect volume was £0.00 and new accounts were 0. The 19 November full-access test key was not revealed and remains the only active test key. A key named sandbox-check was created and expired unused the same day. The test-mode shell then measured one charge and one refund, recorded in the fee section. Two Express test accounts were then created. The shop’s Accounts v1 create call was rejected, and the dashboard switch that would allow it was not changed. A £1 transfer was refused because the transfers capability is not enabled. No bank payout was sent. A dispute was measured and is recorded in the fee section. No webhook was created. No live setting was changed. The 901 printings, 44 listings, and 44 pending reviews were not changed.

## Fee split, 9 December 2026

The terms say the seller pays the card fee. The profile says the platform collects Stripe’s fees. The code does both. Stripe deducts `balance_transaction.fee` from the platform. `applyStripeFee` then reduces each seller’s proceeds by that seller’s share of the same fee, split by cards plus postage, and capped at the proceeds. The transfer is the reduced proceeds. Commission stays with the shop. No fee setting was changed.

The figures use one raw card. Postage and commission come from the code. The card fee is Stripe’s published UK rate of 1.5% + 20p on the buyer’s total, not a fee this account has charged. A completed sale leaves the shop with the commission. A full refund returns the card price and postage to the buyer and only the net proceeds from the seller, so the shop loses the processing fee if Stripe keeps it. Stripe’s pricing page says that processing fee is not returned. The published Connect payout fee of 0.25% + 10p, and the £2 monthly account fee, were not shown on this account. The Radar prices above were shown and have not been charged.

| Card | Buyer pays | Commission | Estimated card fee | Seller receives | Shop keeps on a completed sale | Shop loses on a full refund |
| --- | --- | --- | --- | --- | --- | --- |
| £0.99 | £3.89 | £0.03 | £0.26 | £3.60 | £0.03 | £0.26 |
| £5.00 | £7.90 | £0.18 | £0.32 | £7.40 | £0.18 | £0.32 |
| £10.00 | £12.90 | £0.35 | £0.39 | £12.16 | £0.35 | £0.39 |
| £25.00 | £27.90 | £0.88 | £0.62 | £26.40 | £0.88 | £0.62 |
| £50.00 | £52.90 | £1.75 | £0.99 | £50.16 | £1.75 | £0.99 |
| £100.00 | £110.35 | £3.50 | £1.86 | £104.99 | £3.50 | £1.86 |
| £500.00 | £510.35 | £17.50 | £7.86 | £484.99 | £17.50 | £7.86 |
| £2,500.00 | £2,520.35 | £87.50 | £38.01 | £2,394.84 | £87.50 | £38.01 |

Postage is £2.90 at £50 and under, £10.35 at £100 and £500, and £20.35 at £2,500. If the published payout fee applied to the 99p sale, the shop would be about 8p down after the 3p commission. That fee was not on the account. A dispute debits the platform first. The seller’s transfer is reversed, and the dispute fee is recorded against the next payout, except on a parcel the shop sold. Two sellers at £5 and £10 produce a 53p commission, a 51p estimated card fee, and seller receipts of £7.54 and £12.22. That 51p is the published estimate. On 9 December 2026 a test-mode £3.89 card payment, livemode false and with no application fee, was charged 32p. The net was £3.57. The full refund of £3.89 had a refund fee of 0, and the pending balance became −£0.32. The 26p in the table is the published UK domestic estimate, not the fee this test card was charged. A declined card returned card_declined. An unconfirmed payment stayed unpaid. A £20.80 test payment was then charged 86p, with a net of £19.94 and no application fee. The shop code splits that measured 86p into 33p and 53p by cards plus postage. The sellers would receive £7.40 and £12.01, the shop would keep 53p, and a second pass does not deduct the fee again. Whole-parcel refunds remain £7.90 and £12.90. A £1.00 refund and the remaining £19.80 refund each had a refund fee of 0, so the 86p stayed with Stripe. The shop refunds one whole parcel. It does not refund a chosen amount inside one parcel, and that was not changed. A separate £3.89 card opened a dispute. Stripe withdrew £3.89 and charged a £20.00 dispute fee. The net of that entry was −£23.89. No seller had been paid, so the platform held it. Two Express test accounts were created. Accounts v1 creation was rejected and the dashboard switch was not changed. A £1 transfer was refused because the capability is not enabled. No bank payout and no webhook were created. The app was not connected to a database, so offers, stock, and delivery were not written. The public market still reports 44 listings. After the tests the sandbox balance was −£23.89 available and £2.39 pending, together −£21.50. That is the 32p and 86p kept on the refunds, the 32p on the disputed charge, and the £20 dispute fee. The live balance was not changed.

The terms return the card-fee share to the buyer and recover only the net paid to the seller. Stripe kept the 32p and the 86p, so the shop currently bears those unrecovered fees. The terms do not say that in those words. The £20 dispute fee is, under the terms, taken from the seller’s next payout except on a parcel the shop sold. Until that payout exists, the platform carries it. No refund rule was changed.

The working copy of the order emails includes the order and parcel ids, the refunded amount, and a carrier tracking link. A phone-width preview kept those lines wrapped and readable. The new text was not sent. Search Console is waiting for the HTML token.

Resend remembers an idempotency key for 24 hours. The same key and the same message do not send a second email during that window. A timeout, 408, 409, or 5xx is stored as uncertain and is not retried automatically. An administrator can check it only inside 24 hours. A definite rejection can be sent later. The first worker to insert the key owns the send. The log does not store the recipient, the address, or the message, and a missed email does not repeat a payment, refund, or payout. The migration and permission audit passed on an empty local database and on the restored copy. `anon` and `authenticated` have no access. `service_role` can select, insert, and update only.

The production dump `grandmastertcg-20261209-153427.dump` is 610,824 bytes. The local restore matched 44 products, 44 pending reviews, 901 catalogue cards, 0 orders, and the four listing fingerprints. A rolled-back stock call reduced one listing from 2 to 1 and left the stock total at 48. The live database matched that restore. The email table was applied once, the production permission audit passed, and the counts were unchanged.

`POST /v1/accounts` was rejected in test mode because Accounts v1 creation is disabled for this new Connect platform. Stripe’s guide says that switch controls account creation only. The shop’s seller registration uses that call, and no seller account exists yet, so the first registration would fail in the same way. The switch was not enabled, because enabling it for test mode is described as applying to live mode as well. The payout code was not moved to Accounts v2. The v2 test accounts could not receive a transfer.

For 100 assumed sales, with no production orders to measure a real rate, a 99p refund costs the measured 32p. A 99p dispute costs £20.32 when the transfer comes back and the £20 fee does not, or £23.86 when the £3.54 transfer stays with the seller. At 5% that is £1.60, £101.60, or £119.30. A £10 sale at the published 39p fee is £1.95, £101.95, or £162.75 at the same 5%. One 99p payout cannot repay a £20 dispute fee. A planning buffer of £200 covers those 100-sale cases. It is not an accounting provision, and the refund terms were not changed.

## Accounts v2, local only, 9 December 2026

The working copy can create a seller with Accounts v2 and send that seller to Stripe’s hosted onboarding. It is not deployed. No production SQL was run and no live Stripe setting was changed. The Accounts v1 creation switch was not enabled. The live registration still uses the v1 create call that Stripe rejected. Catalogue counts stay 901 printings, 44 listings, and 44 pending reviews. Commission, postage, and payout schedules were not changed.

The new account request uses Stripe-Version `2026-11-18.preview`, country `GB`, dashboard `express`, the recipient configuration, and `stripe_transfers` requested. Both fee and loss collection stay with the platform. There is no application fee and no destination charge. Hosted onboarding uses `POST /v2/core/account_links` and asks Stripe to collect `eventually_due`, which includes the identity and bank account. An existing seller still gets the Express login link when Stripe accepts it. The browser is only sent an `https` address on `connect.stripe.com` or `accounts.stripe.com`. Charges, transfers, reversals, refunds, and disputes stay on their current v1 calls. The separate transfer still uses `source_transaction`. The bank-debit flag is still requested, first by the existing v1 account update and then, only if that write fails, by balance settings. The payout interval is not set. Those two writes were not confirmed in the sandbox this session.

The admin transactions page now has a read-only exposure section. It shows refunded parcels, card fees recorded on those parcels, open chargebacks, and seller debt already marked for a later payout. A Stripe balance, when a key is configured, is labelled live or test. Nothing is collected automatically. The £200 line remains a planning estimate.

The test-mode shell was open. It rejected `stripe accounts retrieve` with a positional account id, and it does not offer `stripe get`. The API explorer lists Accounts v2, Account Links v2, and Balance Settings, but the Accounts v2 choice was covered by the workbench tray and the request was not sent. No new payment, transfer, payout, refund, dispute, or webhook was created. The two existing test accounts were left as they are and still cannot receive a transfer. No webhook points at the live site.

Stripe CLI 1.56.1 and Supabase CLI 3.5.0 are installed locally. The Supabase checksum matched. Rancher Desktop 1.25.0 is installed, with Kubernetes off. It failed to start because WSL could not register a distribution. No restart was performed, and the local Supabase stack was not started. No production credential or customer record was used. There is no test secret on this computer, so the app could not take a sandbox payment or receive a webhook.

Seller registration, onboarding, payout eligibility, buyer checkout for one seller and for two, an accepted offer, stock reservation and reduction, a failed or abandoned payment, delivery, a transfer, a bank payout, a refund, a dispute, a reversal, repeated webhooks, and order email were not run through the application. The earlier sandbox balance was not read again. It remains a test-mode figure, last measured at −£21.50 combined, and it is not live pricing.

All 16 check scripts passed. The security check still requires the onboarding response to be the link and not the account id. TypeScript passed. The production build passed on Next.js 15.5.29. The new admin section was not opened in a browser because this copy has no isolated login and the live site does not have the change.

No extra subscription was bought. The sandbox figures stay separate from the published rate table above.

Solicitor questions still open: who bears a card fee Stripe does not return, and whether the terms should say so; whether a seller who never sells again can be pursued for the dispute fee and an unpaid transfer while listings stay off; whether a 14-day cancellation changes that; and whether platform liability is compatible with recovering only where the law allows and only the amount paid to the seller.

Accountant questions still open: whether the unreturned fee is a cost of sale or a reduction of commission; what reserve is appropriate, since £200 is only the planning figure; VAT with no VAT number; whether losses must be tracked per seller; and confirmation that commission is on cards only, not postage, and stops at £150.

Rollback: restore `app/api/account/connect/route.ts`, `lib/seller-payout.ts`, `app/admin/page.tsx`, and `scripts/security-phase-check.ts` from `67f9602`, and delete `lib/connect-account.ts`, `lib/finance-report.ts`, `app/api/admin/finance/route.ts`, and `scripts/connect-account-check.ts`. Leave `app/layout.tsx` out of that undo. Nothing was written to production, so there is no database rollback. Removing Rancher Desktop or the CLIs does not affect the live shop. Do not deploy until the isolated shop and a sandbox checkout have both been completed.

## Isolated Accounts v2 test, continued 9 December 2026

The Windows restart let the local stack start. Nothing in this section was deployed. No production SQL was run, no live Stripe setting was changed, and the live account was not selected. The live catalogue was not opened, so the 901 printings, 44 listings, and 44 pending reviews are unchanged.

WSL2 runs the existing rancher-desktop distribution. Kubernetes stays off. The Rancher Desktop application still does not start, because it misreads the WSL list. Docker 29.9.2 and Compose 2.32.4 run inside the distribution, and Supabase CLI 3.5.0 serves Auth, Postgres, and PostgREST on 127.0.0.1. The gitignored local env points at that API and at the named sandbox only. It does not contain the production database host or a live key. The local database has the shop schema and no catalogue rows, listings, orders, or offers. Its permission audit passes after the extra default grants added by the local Supabase install were removed. Those grants were not changed on the live database.

The Stripe CLI is authorised only for GrandmasterTCG sandbox, acct_1Ud6ML11j2oHmMDK. A balance read returned livemode false, with £2.65 available and nothing pending. That sandbox is separate from the live account's test mode, where the earlier fee measurements were taken. Webhook forwarding goes to the local app only. The signing secret stays in the gitignored env.

Two sellers and one buyer were registered with synthetic example.com addresses. Both sellers were created by the application with Accounts v2. Both are livemode false, country GB, and dashboard express: acct_1Uko7T11j2p4rb5c and acct_1Uko7l11j2MMnE7p. Neither can be paid yet.

Hosted onboarding opened on connect.stripe.com in test mode. The test phone number and the test code 000000 were accepted, and the business-type page was shown. The Continue button sits inside a Stripe frame, and the automated browser could not press it. Stripe will not accept the terms through the API, because Stripe collects those requirements. A v1 update of the person and bank account was refused. A v2 identity update for the first seller succeeded and stayed livemode false. That seller still needs a bank account and the terms date and IP. The second seller still needs the business URL, the person, the bank account, and the terms. The published test bank account was not stored. Payouts are disabled and transfers are inactive, so the shop will not accept a listing or a checkout yet.

These steps were not run, because onboarding is unfinished: one-seller and two-seller checkout, an accepted offer, a successful, declined, or abandoned payment, stock reservation and reduction, delivery confirmation, a transfer, a simulated bank payout, a refund, a dispute, a transfer reversal, a duplicate or delayed webhook, an order email, and a new measured fee. The 3.5% rate and the £150 cap were not exercised on a new charge. No new charge, transfer, refund, or dispute was created. Commission, postage, and the payout schedule were not changed.

All 16 existing checks passed. TypeScript passed. The production build passed on Next.js 15.5.29, with 54 pages. That build was made while the local env was present, so it must not be deployed. The built output does not contain the production database host or a live key.

The integration is not ready for production approval. The remaining block is the hosted onboarding Continue step, which a person has to press, and the checkout tests that follow it. The solicitor and accountant questions in the section above are unchanged.

## Sandbox checkout, 9 December 2026

This continues the section above. Both synthetic sellers finished hosted onboarding in GrandmasterTCG sandbox only. Each is livemode false, Express, with transfers active, payouts enabled, and no outstanding requirements. Stripe’s published test bank was stored. A used onboarding link returns to the local refresh address, a new link continues, and an Express login link opens the test dashboard. The existing bank-debit setting was accepted through the current v1 settings write. No live Stripe setting was changed.

One £0.99 listing was bought through the local shop. The buyer paid £3.89: the card plus £2.90 Tracked 48 Large Letter. Commission was 3 pence, on the card only. Stock fell from 2 to 1 once. The processing fee was 32 pence and was recorded on the later confirmation, because the balance transaction was not ready when the first webhook arrived. Seller proceeds were 354 pence. A repeated confirmation and a resent checkout event did not reduce the stock or the fee again. An invalid webhook signature was rejected. Account-status events were accepted and ignored. Eligibility is still read from Stripe when a purchase is attempted.

The buyer then requested a refund before any transfer. The shop refunded the whole £3.89 once. A second refund call did not refund it again. Stock stayed at 1. The 32 pence fee remained, and the sandbox pending balance moved to −32 pence while £2.65 stayed available. The finance report showed one refunded parcel, 32 pence of unrecovered fee, no dispute, and no seller debt. The £200 figure stayed the planning estimate.

A £5.00 listing was then bought for £7.90. Commission was 18 pence. The processing fee was 45 pence. Proceeds were 727 pence. Stock fell from 1 to 0 once. The shop approved the payout with no delivery scan, and Stripe created a livemode-false transfer for exactly 727 pence. Vacation mode and a paused listing both refused a new checkout. A seller cannot buy their own listing. Two extra sessions for the last card were expired before payment, and those expiry events were accepted. Local order emails were recorded as failed because this environment has no Resend key, and the payment and refund still completed once.

The sandbox login then expired. The stored sandbox credential was refreshed and the local app was restarted. The £7.90 charge was refunded in full and the 727 pence transfer was reversed in full. The 45 pence fee stayed on the parcel. No seller debt was recorded because the reversal succeeded.

A two-seller basket was then paid in the sandbox, livemode false. The cards were £10.00 and £25.00. Commission was 123 pence, split 35 and 88. Postage was £5.80, two Large Letters. The buyer paid £40.80. The processing fee was 149 pence, split 47 and 102 by the largest remainder. Proceeds after the fee were 1,208 and 2,600 pence. Both seller transfers were created for those amounts. Only the smaller parcel was refunded: the buyer received £12.90 back, that 1,208 pence transfer was reversed in full, and the £40.80 charge shows £12.90 refunded. The 2,600 pence transfer is still outstanding. Stock fell from 2 to 1 on each of those two listings and did not fall again when both paid checkout events were resent.

The £150 cap was checked on unpaid sessions and those sessions were expired. Two cards priced at £2,500.00 and £1,785.58 produced a £4,326.28 session and commission of 15,000 pence. One penny less, £2,500.00 and £1,785.57, produced £4,326.27 and commission of 14,999 pence. Both local orders are still pending and stock was not taken. Separate unpaid sessions confirmed the integer rounding already measured at £0.99, £5, £10, £25, £50, £100, £500, and £2,500. A £1.00 payment was declined, the session was expired, and that listing stayed at stock 1. Other abandoned sessions were expired. Expiry does not cancel the local pending order and does not reserve stock. A late expiry event for an order that was already paid left that order paid, and a second delivery of the same event was ignored. An invalid signature was rejected.

An offer below the seller’s minimum was declined. A £6.00 offer was countered to £8.00 and accepted. Another buyer was then refused. The buyer who held the offer paid £10.90, which is the £8.00 card plus £2.90 postage. Commission was 28 pence and the fee was 54 pence. Stock fell from 1 to 0 once. A separate offer was moved past its expiry and the offers list marked it expired.

The remaining seller balance is £0.00 available and £26.00 pending. A payout of £1.00 was refused because the available balance is too low. The platform has no GBP bank account, so its existing £2.65 available balance was not paid out. The preset dispute and immediate-balance payment methods are not present in this sandbox, and raw card numbers are rejected, so no dispute was opened on a shop charge. An older dispute-opened event was delivered after a won dispute had already been recorded. It was skipped and no parcel was held. Both transfer reversals that were attempted succeeded, so the unsuccessful-reversal and seller-debt paths were not exercised. There is no debt marker.

The finance report matches the database and Stripe. Three refunded parcels, 124 pence of unrecovered fees (32 + 45 + 47), no open dispute, and no seller debt. The £200 line is still only the planning figure. The platform balance is livemode false, £2.65 available and £10.00 pending. The pending £10.00 is the untransferred £10.90 offer after its 54 pence fee, plus 41 pence left from the two-seller charge after its refund, fee, and remaining transfer, minus the 32 pence and 45 pence fees Stripe kept on the two fully refunded charges.

Order, seller, payout, refund, hold, tracking, delivery, and arrival emails were recorded locally as failed. No provider id was stored and a retry did not repeat a payment. No Resend key is configured and no authorised mailbox was given, so nothing was sent. The local shop database had no `orders.paid_at` column, so that column was added locally and the buyer emails then recorded as failed. The production backup does not have the column. The parcel email query no longer selects it. `supabase/paid-at.sql` was not run on production.

All 16 check scripts passed. The local permission audit passed and changed nothing. TypeScript passed. The production build passed on Next.js 15.5.29, with 54 pages. That build loaded `.env.local` and must not be deployed. Commission, postage, refund rules, dispute liability, and the payout schedule were not changed. The live catalogue was not opened. Nothing here is approved for production. The solicitor and accountant questions are unchanged.

Local requests send Stripe-Context and Stripe-Livemode false only when `STRIPE_ACCOUNT_CONTEXT` is set. Production has no such variable, so its requests are unchanged. `.env.local` is ignored by `.env.*`. The sandbox token and the synthetic shop are not in any tracked file.

## Accounts v2 deployment, 9 December 2026

The deployment was approved with the safeguards in this section. Production `orders.paid_at` is absent. The parcel email query no longer selects it, so this deploy does not depend on that column. `supabase/paid-at.sql` remains the exact addition and was not run. Its rollback is `alter table public.orders drop column if exists paid_at;`. Other reads of that column already return no rows or use `created_at` when the column is missing. Production has no orders, so those histories are empty either way.

The fresh backup is `grandmastertcg-20261209-220816.dump`, 613,425 bytes. It was restored on this computer. The restore has 901 catalogue cards, all English, 44 listings, 44 pending reviews, and 0 orders. The price, stock, photograph, and catalogue-link fingerprints match the recorded production values. The permission audit passed on that restore and changed nothing. No production SQL was applied.

Failed reversals, insufficient balances, disputes, seller debt, and payout statuses were tested with isolated simulated Stripe responses. An insufficient reversal is a shortfall. A reversal that Stripe says is already complete is not a new debt. A later payout repays only the recorded shortfall, and a smaller payout pays nothing and leaves the rest. A dispute before any transfer creates no seller debt. The same debt marker is counted once. Payout statuses pending, in transit, paid, failed, and canceled are not written onto a parcel, because the webhook does not apply them. The exposure report still totals the recorded sandbox parcels at 3 refunds and 124 pence of unrecovered fees. These simulations did not call Stripe, and they are not completed end-to-end Stripe tests.

Still unverified with Stripe: a dispute on a shop charge before the seller is paid, a dispute after the seller is paid, a reversal Stripe refuses because the seller balance is insufficient, that debt being deducted from a later live transfer, and a bank payout moving through pending, in transit, paid, or failed. In the sandbox the remaining seller balance was £0.00 available and £26.00 pending, and Stripe refused the payout. The sandbox does not provide the dispute test payment method.

`.env.local` is ignored by Git. A clean production build did not load it, and the built output did not contain the sandbox host, the sandbox account, or a webhook secret. That build was not uploaded. Vercel builds from Git. `STRIPE_ACCOUNT_CONTEXT` is not part of the deployment, so production Stripe calls do not send the sandbox context.

The live webhook route answers GET with 405 and a POST without a signature with 500. The Stripe dashboard was not changed. The sandbox has no webhook endpoints. Commission stays 3.5 per cent with a £150 cap. Postage, refunds, and the payout schedules are unchanged. Accounts v1 creation stays disabled. No connected seller, payment, or transfer is created by the verification.

Rollback: restore `app/api/account/connect/route.ts`, `lib/seller-payout.ts`, `lib/stripe.ts`, `lib/fulfillment.ts`, `lib/payment-guards.ts`, `lib/mail.ts`, `app/admin/page.tsx`, and `scripts/security-phase-check.ts` from `67f9602`. Delete `lib/connect-account.ts`, `lib/finance-report.ts`, `app/api/admin/finance/route.ts`, `scripts/connect-account-check.ts`, and `scripts/payment-simulation-check.ts`. This deploy does not change `app/layout.tsx`. There is no database rollback. Commercial launch still waits on the solicitor and accountant questions and on the unverified Stripe cases above.

## Launch-readiness review, 9 December 2026

No further development phase was started. No production SQL was run, no catalogue set was imported, no live Stripe setting was changed, no connected account was created, no payment was taken, and nothing was deployed or committed from this review.

The 16 existing checks and the payment-simulation check all passed again. The permission audit was run on the restored backup, not on production, and it passed without changing a row. The catalogue finish check still reports the pilot as not imported and still checks the 44 listings. Commission remains 3.5 per cent with a £150 cap. The stored catalogue remains 901 English printings. The 44 listings and 44 pending reviews were not approved, dismissed, or linked.

### Seller onboarding

The deployed registration route is the Accounts v2 route. It asks Stripe for an Express dashboard, a GB identity, the shop as the collector of fees and losses, and the transfer capability. It does not set an application fee or a payout schedule. The hosted link is accepted only when it is HTTPS on connect.stripe.com or accounts.stripe.com, and the response is the link alone. An existing seller is sent to a login link first. A POST to the live route without a signed-in user returns 401, and the admin finance route returns 401. The button was not pressed, so no live connected account was created. The sandbox context header is added only when that variable is set. It was not part of the deployment.

### Production environment

What the running site shows: the home, account, terms, and privacy pages return 200. robots.txt allows `/` and names the sitemap at https://grandmastertcg.co.uk/sitemap.xml. The public client uses a supabase.co host. The words localhost and 127.0.0.1 in the client bundle are the database client's own allow-list, not the shop's configured host. The sandbox account id is not in the client bundle. The live home page has no Google verification meta tag.

What was not re-listed tonight: the Vercel CLI has no saved login, and the login prompt was stopped rather than connecting a new session. The server values therefore were not read again. Before the first real order, the Vercel production environment needs a look at the names only: `STRIPE_SECRET_KEY` must be the live secret, `STRIPE_ACCOUNT_CONTEXT` must be absent, `STRIPE_WEBHOOK_SECRET` must be set, `NEXT_PUBLIC_SITE_URL` must be https://grandmastertcg.co.uk, `NEXT_PUBLIC_SUPABASE_URL` must be the production Supabase host, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and `CRON_SECRET` must be the production values, and `GOOGLE_SITE_VERIFICATION` must stay unset until a real token is supplied. Do not paste those values into chat. A POST to the webhook without a signature still returns 500 with the not-configured message, and that same message is returned when the signature is missing even if the secret is set, so that response does not prove the secret is absent.

### Stripe cases that still need a person

These five were simulated. They were not completed inside Stripe, and more code will not complete them.

- A dispute on a shop charge before the seller is paid.
- A dispute after the seller is paid.
- A reversal Stripe refuses because the connected balance is insufficient.
- That shortfall deducted from a later transfer.
- A bank payout moving through pending, in transit, paid, or failed.

The sandbox does not offer the dispute test method, and raw card numbers are refused. The remaining sandbox seller balance was £0.00 available and £26.00 pending, so a payout was refused. The platform balance has no GBP bank account, and the pre-existing available amount must not be paid out as if it were this sale. Further sandbox testing of these five needs a decision to enable the sandbox dispute cards, or to wait until the pending £26.00 can be paid to the test bank and then reversed. That work was not started.

### orders.paid_at

The column is absent in production. `supabase/paid-at.sql` is the prepared migration and was not applied:

```sql
alter table public.orders add column if not exists paid_at timestamptz;
```

Rollback, also not applied:

```sql
alter table public.orders drop column if exists paid_at;
```

Production has no orders, so there is nothing to backfill. Payment, stock, commission, the card fee, and the transfer do not need the column. The payout clock does not use it. A seller is paid an hour after the buyer confirms receipt, 14 days after a delivery scan, or after shop approval for a parcel over £500. The exposure report uses shipment refunds, fees, dispute holds, and debt markers, not this column. Parcel emails no longer select it.

It does matter for a precise payment time. Public sold prices skip a row that has no `paid_at`, so those histories stay empty until the column exists and a later order writes it. The admin transaction list and the seller analytics fall back to `created_at`, which is when the checkout was opened. The five-day unposted hold uses the same fallback. For a checkout paid in the same sitting, that is minutes, not a wrong payout. A checkout left open for days and paid later would start that five-day clock too early. Apply the migration before the first real order if sold prices and the payment timestamp should be exact. It is not required for the payment itself to succeed.

### English Pokémon catalogue, still paused

One public read of the English set list was taken and nothing was stored. TCGdex listed 221 English sets. The importer skips 15 pocket sets. The other 206 sets contain 21,667 cards, and the 539 cards already stored are inside that total. Those 539 cards became 901 printings, about 1.67 printings a card. The same ratio across 21,667 cards is about 36,000 printings. At the 720-byte planning figure that is about 25 MB. At the 426-byte measured floor it is about 15 MB. The ceiling stays 355,350 printings inside a 500 MB planning budget that keeps 256 MB free. That fits the current database. Artwork stays undisplayed and prices stay unread.

TCGdex needs no key and no paid plan. Every worker shares 30 requests a minute. A run lasts 25 seconds and fetches cards eight at a time, so one daily run at 08:00 saves on the order of 11 cards. The cards not yet stored would take on the order of five years on that schedule. Moving the catalogue job to every 15 minutes would be about 1,000 cards a day and about three weeks, and that schedule change is not made here. Progress is the set's `next_index` and `synced_at`, the language `last_success` and `last_error`, and the catalogue lock. While the lock is paused the route returns before it downloads a card. A second run does not start while the lock is held. Every language stays paused. The 44 reviews stay unmatched and `chosen_finish` stays empty. No extra service is required and none was purchased.

### Google Search Console

Use the URL-prefix property https://grandmastertcg.co.uk. Do not use the domain property, do not change DNS, and leave send.grandmastertcg.co.uk pointed at the existing mail host. The live site does not yet emit a verification meta tag. The local layout reads `GOOGLE_SITE_VERIFICATION` and that file is not deployed. The remaining step is to choose the HTML tag method in Search Console and supply the content token. After that token is approved, it can be set as the environment variable and the layout change can be deployed. Do not invent a token, and do not submit the sitemap until Search Console says the property is verified.

### Solicitor, accountant, and data protection

These are questions for those advisers. They are not decided in the code or in this review.

Solicitor:

- Who bears a card fee Stripe does not return, and whether the terms should say so.
- Whether a seller who never sells again can be pursued for the dispute fee and an unpaid transfer while new listings stay off.
- Whether a 14-day cancellation changes that recovery.
- Whether the shop's liability is compatible with recovering only where the law allows, and only the amount paid to that seller.
- Whether the UK Online Safety Act duties for user-to-user content apply to messages and reviews. The privacy notice already says this is unanswered.
- Whether the current chargeback-fee and bank-debit wording is what should be published.

Accountant:

- Whether a fee Stripe does not return is a cost of sale or a reduction of commission.
- What reserve is appropriate. The £200 line is only the planning figure.
- How VAT is handled while there is no VAT number.
- Whether a loss has to be tracked against the individual seller.
- Confirmation that commission is charged on the cards only, not on postage, and stops at £150.
- Whether the payment timestamp, rather than the checkout opening time, is the date the accounts should use.

Data protection, against the notice already published:

- The notice names the account, order, listing, message, and review records, the contract and legitimate-interest reasons, Stripe, Supabase, Resend, and Vercel, a six-year tax retention, no advertising cookies, and the ICO complaint route. Questions go to orders@grandmastertcg.co.uk.
- Still open: how long a message is kept after an order or dispute ends, and what an account-deletion request may remove while tax records have to stay.
- Still to collect: the processor terms for Stripe, Supabase, Resend, and Vercel, and a decision on any ICO registration that applies.
- Seller details used for an HMRC report stay limited to what that report requires.
- Search Console verification is a site-ownership tag. It is not a reason to add analytics cookies, and the sitemap stays unsubmitted until the property is verified.

### Launch checklist

Before the first genuine order:

- Record the solicitor answers and the accountant answers, including VAT and the reserve.
- Either complete the five Stripe cases with the sandbox help described above, or accept them in writing as untested.
- Confirm the Vercel production names listed above point at the live services, without copying the secrets into chat.
- Leave the catalogue paused, the 44 reviews pending, and the commission and postage rules as they are.
- Do not create a connected account, a payment, or a transfer as part of the check.

Already in place: Express onboarding is deployed and refuses an unsigned call. Checkout is a separate charge and a later transfer. Payouts run at 07:00 and every 15 minutes. The catalogue run at 08:00 returns immediately while paused. A missed email does not undo a paid order. The checks and the restored permission audit passed on this review.

### The first 100 genuine orders

Watch the orders. Do not add collection automation.

- For each order, confirm it is paid once, stock falls once, the commission and card fee are stored, and the transfer waits for the payout rule.
- Watch Stripe for `checkout.session.completed` and for dispute events. Stop if the webhook returns 500.
- Compare the finance report with the Stripe balance: refunded parcels, unrecovered fees, open disputes, and outstanding debt. The £200 line stays a planning note.
- Read `email_deliveries` for failed and uncertain rows. Do not retry a row that already has a provider id, and do not treat an email failure as an unpaid order.
- A short reversal is recorded as seller debt and listings stay off. Tell the shop owner. Do not start a collection process.
- Leave the 44 reviews pending and the catalogue paused. The only stock is the stock already on the 44 listings.
- After the first few orders, compare the Stripe charge, the local order, and the shipment proceeds before taking the next one.
- Stop and ask for a decision if stock falls twice, a transfer is created before the payout rule, a webhook signature fails, unrecovered fees rise without a matching refund, a dispute opens, a payout goes to an unexpected account, or an email is marked sent without a provider id.
- At 10, 25, 50, and 100 orders, write down the finance-report totals and the Stripe balance. Do not pay the platform balance out as a test.

### Blockers and optional improvements

Commercial launch blockers:

- The solicitor questions are unanswered.
- The accountant questions are unanswered, including VAT and the reserve.
- The five Stripe money paths above are not verified end to end.
- The Vercel production secrets were not re-listed on this review. The public site and the public database host are the live ones.

Optional improvements, not required for a payment to complete:

- Add `orders.paid_at` with the migration above before relying on sold-price history or an exact payment time.
- Import the rest of the English Pokémon catalogue under the plan above. It stays paused until approved.
- Finish Search Console with a real HTML token, then submit the sitemap only after verification.
- Move the catalogue cron to every 15 minutes only after that import is approved.
- Leave artwork undisplayed. Graded, sealed, and sports browse pages remain empty until those listings exist.
- Leave the 44 catalogue reviews unmatched until they are reviewed by hand.

## Launch preparation, 9 December 2026

No production SQL was applied, nothing was deployed, and no live Stripe setting was changed. Commission remains 3.5 per cent with a £150 cap. The catalogue remains 901 English printings. The 44 listings and 44 pending reviews were not changed. The solicitor and accountant questions remain unanswered.

### Payment timestamps, local only

The shop now takes the payment time from the Stripe charge. If the charge time is missing, it uses the verified webhook event time. It does not use the shop's own clock. A second confirm, a duplicate webhook, or a refund does not replace a timestamp that is already stored. A delayed payment is recorded only from `checkout.session.async_payment_succeeded`, after Stripe says the payment succeeded. The five-day posting deadline uses that timestamp when the column exists. It does not fall back to the moment checkout was opened. Seller payouts are unchanged: an hour after the buyer confirms, 14 days after a delivery scan, or shop approval over £500. Price history includes a sale only when it has that payment time, is not a test charge, and the parcel has not been refunded.

`scripts/paid-at-check.ts` passed. It covers a payment days after checkout opened, a duplicate event, a refund that must keep the original time, and the payout function not reading `paid_at`. TypeScript passed. The existing checks passed. This code is not deployed.

Migration, for approval, not applied:

```sql
alter table public.orders add column if not exists paid_at timestamptz;
```

Safe rollback, also not applied. It does not drop the column and does not clear stored times:

```sql
select paid_at from public.orders where false;
```

That statement is in `supabase/paid-at-rollback.sql`. Revert the application code if the feature has to come out. Leave every stored timestamp in the table.

### Stripe sandbox results, separate from the simulations

The payment-simulation check still does not call Stripe. Those results are simulated. The following were done in the sandbox with livemode false. They are not shop orders and they are not live payments.

Actual sandbox results:

- `pm_card_createDispute` and `tok_createDispute` succeed when the PaymentIntent is confirmed with a return URL. Two £1 charges were disputed at once as fraudulent, status `needs_response`, with a £20 dispute fee on each. No transfer was created on those charges. That is a dispute before the seller is paid. The shop webhook did not apply those events.
- A dispute after a transfer was not created. The dispute is already open when the charge succeeds, so there is no gap in which to pay the seller first.
- `tok_bypassPending` can mark a charge's own balance transaction available immediately. The platform available balance is negative after the dispute fees, and Stripe refused a transfer for insufficient available funds. No payout object was created. An insufficient reversal never ran, because the transfer was refused before it existed. A later debt deduction was therefore not observed.
- The earlier £26.00 seller transfer is still pending and becomes available on 16 December 2026. A bank payout through pending, in transit, paid, or failed was not observed.
- One further £40 bypass charge succeeded and did not lift the available balance. No more sandbox charges were created after that.

### Production configuration

The Vercel CLI is signed in as grandmastertcg and linked to grandmaster-tcg. Production variable names were listed. Secret values were not returned by Vercel and were not recorded.

Present for Production only, and withheld by Vercel: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, and `CRON_SECRET`. Their prefixes could not be read, so this check cannot see whether the Stripe secret begins with the live prefix. `STRIPE_ACCOUNT_CONTEXT` is absent. `NEXT_PUBLIC_SITE_URL` is https://grandmastertcg.co.uk. The public Supabase URL is a supabase.co host, not a local address. The database host is the direct Supabase host, not the transaction-pooler port. No sandbox account context is set.

### English catalogue, not started

The importer is ready and remains paused. It keeps an existing source id, skips a duplicate printing, does not store a price, and does not display artwork. It shares 30 requests a minute, stops at the storage ceiling, and returns without calling TCGdex once every selected set is marked complete. The plan is still about 206 non-pocket sets, 21,667 cards, and about 36,000 printings. Do not select those sets until there is a separate approval.

The recommended temporary schedule, not applied, is `*/15 * * * *` on `/api/cron/catalogue`. When the import reports that it is done, put the schedule back to `0 8 * * *`. `vercel.json` was not changed.

### Google Search Console

The local layout emits a Google HTML tag only when `GOOGLE_SITE_VERIFICATION` is set. That change is not deployed. The verification form was not submitted. The next step is still the HTML-tag content value for the URL-prefix property https://grandmastertcg.co.uk.

### Administrator checklist for the first 100 genuine orders

For every order:

1. The order is paid once, and `paid_at` is the Stripe charge time once that column is in production.
2. Stock falls by the quantity sold, once.
3. Commission is 3.5 per cent of the cards, never of the postage, and never more than £150 on the basket.
4. The card fee is stored on the order and split across the parcels.
5. Seller proceeds are the card price minus that seller's commission and fee share.
6. No transfer exists until an hour after receipt, 14 days after delivery, or shop approval for a parcel over £500.
7. A refund sets the parcel refund time, reverses only the unpaid-out or reversible transfer, and does not change `paid_at` or restore stock.
8. A dispute holds the parcel. It does not create seller debt before a transfer. After a transfer, a short reversal is debt and new listings stay off.
9. The buyer and seller emails are `sent`, `failed`, or `uncertain`. A failed email does not undo the payment. Do not retry a row that already has a provider id.
10. The payout cron does not pay a held, refunded, or already transferred parcel.

At orders 10, 25, 50, and 100, write down the finance-report totals and the live Stripe balance: refunded parcels, unrecovered fees, open disputes, and outstanding debt. Stop and ask before the next order if stock falls twice, a transfer is early, the webhook fails, a dispute opens, a payout goes to an unexpected account, or an email is marked sent with no provider id. Do not add collection automation. Leave the 44 reviews pending and the catalogue paused.

### What still blocks commercial launch

- The solicitor questions are unanswered.
- The accountant questions are unanswered, including VAT and the reserve.
- The shop has not handled a sandbox dispute after a transfer, an insufficient reversal, a later debt deduction, or a bank payout. The dispute-before-transfer result above is a Stripe charge only.
- The Vercel secret values are withheld, so the Stripe secret's live prefix still cannot be read. The sandbox context variable is absent, and the public site and database hosts are the production ones.

These remain optional until you approve them: applying `orders.paid_at`, deploying the timestamp code, the English catalogue import and its temporary 15-minute schedule, and Search Console after you supply the token.

## Read-only production checks, 9 December 2026

The production permission audit was run from `supabase/permission-audit.sql`. It passed and changed nothing. No migration was applied. The catalogue, listings, and reviews were not written.

A live Stripe balance read was not completed. Vercel still withholds the production secret, and the Stripe CLI is authorized only for the sandbox. Asking the CLI for the live account did not select it. A balance read taken while the CLI was still in the sandbox returned livemode false and is not the live balance. No live setting was changed and no payment was created.

The live webhook list could not be read for the same reason. The sandbox has no webhook endpoints. The deployed shop handles `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_failed`, and the dispute events `created`, `funds_withdrawn`, `funds_reinstated`, and `closed`. The local timestamp code, which is not deployed, also needs `checkout.session.async_payment_succeeded`. Whether the live endpoint is enabled and subscribed to those events is still unchecked.

Vercel two-factor authentication is not on yet. The authentication page asked for an emailed identity code before the authenticator app can be set up. That code was requested. The authenticator setup waits for the code to be entered on that page.

`scripts/paid-at-check.ts` passed again. The migration and the rollback that does not delete timestamps are unchanged and were not applied. The timestamp code was not deployed.

The English catalogue import is still paused. No set was selected and no card was imported. The temporary 15-minute schedule was not applied.

The sandbox seller balance is still £0.00 available and £26.00 pending, so the bank payout was not run. No new sandbox charge was created. A dispute after transfer, an insufficient reversal, and a later debt deduction remain untested. The payment-simulation check remains a simulation and was not presented as a sandbox result.

Commission remains 3.5 per cent with a £150 cap. The stored catalogue remains 901 English printings, with 44 listings and 44 pending reviews.

## Preparation continued, 9 December 2026

The payment-time migration was applied only to a new local database, `gmpaidatcheck`. The first update stored the payment time. A second update changed no row. The rollback select returned no rows and left the stored time in place. Production was not changed. The timestamp code is still not deployed.

The live Stripe dashboard now asks for the account password before Google sign-in can finish. That password was not entered. The live balance, connected-account settings, and webhook subscriptions are still unread. No live setting was changed and no payment was created. The Stripe CLI remains on the sandbox only.

The sandbox seller balance is still £0.00 available and £26.00 pending. The bank payout, a dispute after a transfer, an insufficient reversal, a later debt deduction, and a failed bank payout were not completed. They are not recorded as passed. No new sandbox charge was created.

Vercel authenticator setup is open and waiting for the 6-digit code from an authenticator app. The setup key and any recovery codes are not copied into this audit, Git, or the application.

The English catalogue import has not been started. Pocket sets stay excluded. The other languages and providers stay paused. Artwork and external prices stay off. The 15-minute schedule is still only a recommendation.

## Payment time applied, 9 December 2026

The approved `orders.paid_at` column was added once, after a fresh backup. Production counts matched before the backup: 901 catalogue cards, 44 listings, 0 orders, and 44 pending reviews. The price, stock, photograph, and catalogue-link fingerprints matched. The backup is `grandmastertcg-20261209-231021.dump`, 613,427 bytes. It was restored into a new local database, `gmlaunchcheck`, and those counts and fingerprints matched the live database. The migration then ran once. Afterwards the same counts and fingerprints were unchanged, the column existed, and no row had a payment time, which is expected because there are no orders. The production permission audit passed. The rollback remains a read of the column. It does not drop the column or clear a stored time.

The timestamp code is not deployed. Deployment waits until the live webhook subscriptions have been read. The Stripe dashboard is still asking for the account password, so the live balance, connected-account settings, and webhook list are still unread. No live Stripe setting was changed and no payment was created.

A checkout is not fulfilled before Stripe reports it as paid. The deployed webhook calls the fulfilment only for `checkout.session.completed` when `payment_status` is `paid`. Fulfilment reads the Checkout Session again and stops if it is not paid. The local code does the same for `checkout.session.async_payment_succeeded`. A failed delayed payment only releases the offer hold. `scripts/paid-at-check.ts` covers that guard. The full check suite passed, including the payment-time checks. TypeScript passed. The Next.js 15.5.29 production bundle compiled locally. That local build is not a deployment.

Vercel authenticator two-factor authentication is enrolled. A passkey is also registered. No authenticator secret or recovery code was copied into Git, this audit, or the application.

The sandbox was read again and no new charge, transfer, reversal, or payout was created. The platform available balance is 73 pence. One £40 sandbox charge has an available balance transaction, but that does not raise the platform balance above the dispute fees already taken. The seller balance used for the shop test is still £0.00 available and £26.00 pending until 16 December 2026. The connected payout list is empty. A dispute before a transfer was already created on two sandbox charges and is not a shop order. A dispute after a transfer, an insufficient reversal, a later debt deduction, and a failed bank payout were not completed and are not treated as passed. The payment-simulation check still says those cases are unverified.

The English catalogue import is prepared and has not been started. It would cover the physical English Pokémon sets from TCGdex and skip Pokémon TCG Pocket. The existing 901 printings stay, matched by source id, with language, edition, and finish kept apart. Duplicates are skipped. Artwork and external prices stay off. Other languages and Scryfall stay paused. TCGdex stays within 30 requests a minute, and the storage safeguard remains the 500 MB budget with a 256 MB reserve. The separate approval would temporarily change the catalogue cron from `0 8 * * *` to `*/15 * * * *`, then restore `0 8 * * *`. The importer already stops downloading when no selected set remains unfinished. That approval should also pause the catalogue once it reports done. `vercel.json` was not changed.

Google Search Console still needs the HTML verification token. The sitemap has not been submitted and DNS has not been changed.

The solicitor questions, the accountant questions, and the data-protection questions remain unanswered and were not decided in code.

Commission remains 3.5 per cent with a £150 cap. The stored catalogue remains 901 English printings, with 44 listings and 44 pending reviews.

## Webhook approval, 9 December 2026

Adding `checkout.session.async_payment_succeeded` to the existing production webhook is approved if that event is missing. Existing subscriptions, the endpoint address, and the signing secret stay as they are. The migration was not run again. The column was already confirmed present, with no stored payment times. The check suite, TypeScript, and the local Next.js 15.5.29 production build passed again. The timestamp code is still not deployed because the live webhook list has not been read. The Stripe page is waiting for the account password.

The sandbox was read again on 9 December 2026. The shop-test seller is still £0.00 available and £26.00 pending. The platform available balance is 73 pence. The payout and later dispute cases remain untested until the pending funds can move, which is not before 16 December 2026. They are not recorded as passed. The catalogue import stays paused. Search Console still needs the HTML token.

## Live webhook, 9 December 2026

The live GrandmasterTCG Stripe account was opened in the dashboard. Its payments balance is £0.00 GBP. No payment was created and no payout was started. The account has two connected accounts, one enabled and one restricted, both with a £0.00 balance. Neither account was opened or changed.

The production webhook is active at `https://grandmastertcg.co.uk/api/stripe/webhook`. It already listened to `checkout.session.completed`, `charge.dispute.created`, `charge.dispute.funds_withdrawn`, `charge.dispute.funds_reinstated`, and `charge.dispute.closed`. `checkout.session.async_payment_succeeded` was missing and was added. The address, name, API version, and signing secret were left unchanged. The secret was not revealed. After saving, the endpoint listens to those six events.

`checkout.session.expired` and `checkout.session.async_payment_failed` are still not subscribed. They were not added. Abandoned checkouts and failed delayed payments therefore do not yet reach the shop through this endpoint.

The `paid_at` migration was not run again. The timestamp code was pushed as `436a20f`. Vercel reported that production deployment Ready and aliased it to `https://grandmastertcg.co.uk`. The live homepage returned 200. An unsigned webhook request returned 500 and did not fulfil an order. A checkout is fulfilled only after Stripe reports the payment as paid. The five-day posting deadline starts from that payment time. A later webhook cannot replace a stored time, and rolling back the application does not delete stored times. Commission, postage, and payout timings are unchanged. The catalogue import stays paused.

## Remaining webhook events, 9 December 2026

`checkout.session.expired` and `checkout.session.async_payment_failed` were added to the same production endpoint. The six events already subscribed were left selected. After saving, the overview lists exactly these eight: `charge.dispute.closed`, `charge.dispute.created`, `charge.dispute.funds_reinstated`, `charge.dispute.funds_withdrawn`, `checkout.session.async_payment_failed`, `checkout.session.async_payment_succeeded`, `checkout.session.completed`, and `checkout.session.expired`. The address remains `https://grandmastertcg.co.uk/api/stripe/webhook`. The endpoint name, API version, and signing secret were not changed. The secret was not revealed. No other Stripe setting was changed and no live payment was created.

The earlier deployment returned HTTP 500, with the message that the webhook is not configured, when either the signing secret or the `stripe-signature` header was missing. Production has the secret, so that unsigned request was rejected because the signature was missing. The approved fix keeps HTTP 500 only when the secret itself is missing. A missing, blank, or invalid signature returns HTTP 400 with the invalid-signature message. The missing and blank cases return before the body is read and before an event is recorded. An invalid signature is rejected by Stripe's check before an event is recorded. None of those paths changes an order, a payment, stock, or a reservation. The fix was pushed as `e624e11`. Vercel deployment `dpl_2Tkh1bXeEpnpY47cS6wwEDzs9Eqz` is Ready and aliased to `https://grandmastertcg.co.uk`. Live checks then returned HTTP 400 and `Invalid webhook signature.` for a missing signature, a blank signature, and an invalid signature. No production SQL was run.

An isolated database, not production, ran the same offer-release function. An expired checkout on an accepted offer released that checkout hold, put the copy back on sale, and left the stored stock count unchanged. The pending order stayed pending and was not given a payment time. The same function was then called for a checkout whose offer and order were already paid. The offer stayed paid, the order stayed paid, the stored payment time stayed 6 December 2026, the checkout hold was not released, and the stored stock stayed unchanged.

In the Stripe sandbox, the official expired-checkout fixture created an unpaid checkout with status expired. It was test mode, and no webhook was pending, so it did not update the shop. The official failed-delayed-payment fixture reported success, but the sandbox event list contained no `checkout.session.async_payment_failed` event. That shop behaviour is covered by the application checks and the isolated database, not by a recorded Stripe event. Neither fixture created a successful payment. The sandbox payout, dispute-after-transfer, insufficient reversal, and failed-payout cases stay pending until 16 December 2026.

The automated checks passed, including the new rejection checks. TypeScript passed. The Next.js 15.5.29 production bundle compiled locally. The isolated reservation check passed separately. No production SQL was run. Commission remains 3.5 per cent with a £150 cap. The catalogue remains 901 English printings, 44 listings, and 44 pending reviews, and the import stays paused. Search Console, the solicitor questions, the accountant questions, and the data-protection questions remain outstanding.

## English catalogue awaiting approval, 9 December 2026

The full English Pokémon import is prepared and has not started. English stays selected and paused. Destined Rivals and Ascended Heroes remain the only synced sets, at 901 printings. Every other language stays paused and unselected. Scryfall stays off. Artwork and external prices stay off. The 44 listings and 44 pending reviews are not part of the import.

A separate approval would temporarily change only the catalogue cron from `0 8 * * *` to `*/15 * * * *`, then restore `0 8 * * *` when the import reports that no selected set remains. The payout schedules stay as they are. Each run keeps the shared TCGdex limit of 30 requests a minute. Pocket sets are skipped. The storage safeguard stays at a 500 MB planning budget, a 256 MB reserve, and 720 bytes per printing, which leaves a ceiling of 355,350 printings. The import stops when that ceiling or the measured database size would be crossed, and it stops fetching cards once no selected unsynced set remains. Matching an existing source id updates that printing instead of inserting another. A hand-edited or merged printing is left alone. A clashing identity or a duplicate insert is skipped. The language stays English. The current batch does not pause the catalogue by itself when it finishes, so the approval should include pausing it then. `vercel.json` was not changed.

## English catalogue import started, 10 December 2026

The import was approved. A fresh backup, `grandmastertcg-20261209-235048.dump`, is 613,469 bytes. Before it was taken the live database held 901 English printings, 44 listings, 0 orders and 44 pending reviews. The price, stock, photograph and catalogue-link fingerprints matched, and there were no duplicate source ids or identities. The database size was 15,996,595 bytes. The backup was restored into the local database `gmcataloguecheck` and those shop counts and fingerprints matched. The read-only production permission audit passed. No schema change was applied.

The importer already keeps a catalogue id, address and source id when it sees the same card again, leaves an edited or merged card unchanged, skips a duplicate insert, and refuses to mark a set finished when its card list is short or a card read fails. One lock stops a second worker, and a lost lock writes nothing. Those checks passed again, with the full check suite, TypeScript and the Next.js 15.5.29 production build.

The catalogue schedule is now `*/15 * * * *`. The payout cron remains `0 7 * * *`. The shared TCGdex limit remains 30 requests a minute. Reaching the 355,350-printing ceiling or the 500 MB planning budget pauses the import. When no selected set remains, the import pauses itself. That behaviour is deployed as `7825134`. Vercel deployment `dpl_7WFQq8T1fUnEHo4y6sTWdbfNp9gE` is Ready and aliased to `https://grandmastertcg.co.uk`.

While the import was still paused, all 221 English TCGdex sets were recorded. 206 physical sets are selected. 15 Pokémon TCG Pocket sets are skipped. Destined Rivals and Ascended Heroes stayed synced. Other languages and Scryfall stayed paused and unselected. Listings, reviews and the 901 printings were unchanged. English was then resumed.

The first scheduled run at 00:00 UTC returned HTTP 200 in 27 seconds and used 251 MB. Afterwards the catalogue holds 921 English printings, 3 selected sets are complete and 1 set is in progress. 203 sets remain. No error is stored. There are still no duplicate source ids or identities. Listings, reviews, orders and the four fingerprints are unchanged. The database is 16,062,131 bytes, about 15.3 MB, which is 64 KB above the backup reading and far inside the 500 MB budget. The import is still running. One run is too small to promise a completion time. At the observed 20 printings every 15 minutes it will take days, and larger sets may take longer. The daily 08:00 schedule will be restored after the import pauses itself. Artwork, external prices, other languages, Scryfall, commission, postage, refunds, Stripe settings and payout schedules are unchanged. No listing was linked and no finish was assigned.

## Catalogue monitoring, 10 December 2026

The 00:15 UTC run also returned HTTP 200, took 28 seconds and used 243 MB. No error was stored. The catalogue now holds 937 English printings. 5 of the 206 selected sets are complete and none is paused mid-set. 21,092 cards remain on the stored set counts. 15 Pocket sets stay skipped. Other languages and Scryfall stay paused and unselected. There are still no duplicate source ids or identities. Listings, pending reviews, orders and the four fingerprints are unchanged. The database is 16,094,899 bytes, about 15.4 MB, which is 96 KB above the backup and inside the 500 MB budget. The 355,350-printing ceiling has not been approached, so the import was not paused.

Vercel remains on the existing Pro plan. For 9–10 December the infrastructure estimate is $0.24, almost all of it build time from the deployments, and the balance due is $0.00. The catalogue runs are inside the existing allowance. No subscription was added.

Each run has about 25 seconds and shares the 30-request minute, so about 12 cards can be fetched each quarter hour. At that rate the remaining 21,092 cards take about 18 days, which points to 28 December 2026. The first two runs stored 36 printings and finished 3 small sets, which fits that limit. The date will move if later runs fetch more or fewer cards. The 15-minute schedule stays until all 206 sets are complete and the import pauses itself. The daily 08:00 schedule is not restored yet. Sandbox payout tests stay pending until 16 December 2026.

## Company identification, 10 December 2026

The Companies House record for company 17621175 was read the same day. It shows GRANDMASTERTCG LTD, a private limited company, incorporated on 6 December 2026, with its registered office at 66 Paul Street, London, England, EC2A 4NA, and nature of business 47910 and 63120. The record is https://find-and-update.company-information.service.gov.uk/company/17621175.

That identification is now on the footer, the terms (including the seller rules and the cancellation section), the privacy notice, https://grandmastertcg.co.uk/contact, the shop’s own seller line, the homepage Organization details, and the footer of every email the shop sends. There is no separate about page. Stripe’s own card receipt was not changed. Commission stays 3.5% and never more than £150. Postage, refunds, seller payouts and Stripe settings were not changed. The catalogue import and the marketplace records were not changed.

The sentence was read on the live footer, the terms, the privacy notice and the contact page. At 402 pixels the footer is one column and does not overflow. At 1280 pixels it stays four columns and does not overflow. Deployment `dpl_EqZH5WcaSNyfDDMQD3Xmb5ViAbkK`, commit `3f45fe2`, is Ready and aliased to https://grandmastertcg.co.uk.

No VAT number, ICO registration number, telephone number, or returns address is published. A confirmed inbox for customer replies has not been supplied. The solicitor’s review of the disclosure, the accountant’s review of VAT and the unreturned card fee, and the data-protection review of retention, deletion and processor terms all remain outstanding.

## Rarity selection, 10 December 2026

The rarity selection and filtering change is on the live shop. The database was updated before the application.

A fresh production backup was taken first and saved locally as `grandmastertcg-20261210-153300.dump` (697,955 bytes). It was restored into a local database named `gmraritypre`. The restore reported the usual Supabase role warnings and was checked by counts: 2,249 catalogue cards, 44 listings, 44 pending reviews, 0 orders, and the same price, stock, photograph, catalogue-link and rarity fingerprints as the live shop. The existing verify database was left in place.

At that reading the English Pokémon import had 206 physical sets selected, 23 synced and 183 remaining. It was not paused. No other language was selected. There were no duplicate source ids or identities.

`supabase/rarity.sql` was applied once. It adds a blank rarity column to collection items and wishlist items. It does not rewrite a product or a catalogue card. The production permission audit passed before that change and again after it.

`supabase/market-available-stock.sql` was reviewed and was not run again. That file had already been applied, and running it again would replace the stock-reservation helpers. The new search is the separate file `supabase/rarity-search.sql`. It replaces only `market_search`. It still calls `market_hold_counts` and `market_available_stock`, so an accepted offer still reduces the copies a buyer can see. The permission audit passed again after the search was replaced.

After the application was deployed, the same read was taken again. Listings stayed at 44, pending reviews at 44 and orders at 0. The price fingerprint `78b04be1084eea40d3c9db9d6953cb95`, stock `6865fb8b7d2b651e9417c6142a8d8016`, photograph `07e8aa2fec60f999577c7a0b34ada600`, catalogue link `12122e813d0e0aca9899de3a54d26c33` and product rarity `989d1d6a595cdb8dd9617bf2655b8614` were unchanged. The catalogue still held 2,249 cards, so its rarity fingerprint `b01798eed0a8bf58283bcb6b4e0e78e2` and finish fingerprint `47235a444b45a39ebefbb76abdb8d4d3` were unchanged as well. 23 sets were synced and 183 remained. The import was still running, and only English was selected. The catalogue administration page showed the same 2,249 printings, the 15:31 run, and English as the only selected language.

The automated checks passed, including the rarity check. TypeScript passed. The production build passed on Next.js 15.5.29. The reserved-stock, security-grant and offer database checks passed. The offer concurrency script was not run because its database port is not listening, and that server was not started.

Commit `e5f4b18` was pushed after the database changes. Vercel reported that deployment `HiATqZT2NA5JBzSYFa8Tk3rkz4KQ` had completed, and https://grandmastertcg.co.uk is serving it. The Pokémon market lists the Pokémon rarities, including Rare Holo LV.X, LEGEND, Mega Attack Rare and Mega Hyper Rare. Magic lists Mythic Rare, Timeshifted and Masterpiece. Football lists Base, Insert, Short Print, Super Short Print, Numbered and One of One. One Piece Carddass and Hololive list only Other and Unknown. Common on its own returned 22 listings, all badged Common. Common and Uncommon together returned 44 listings and 44 cards. Finish, edition, condition and grade stay in their own fields.

A listing page shows the condition and an Uncommon badge separately. The catalogue page for the reverse-holofoil Abomasnow printing shows Reverse Holofoil as the finish and Uncommon as the badge. Catalogue administration shows the stored rarity on each printing. A stored name that is not on the official list, such as Pikachu Rare or None, stays selected and is not rewritten. The create, edit, collection, wishlist, inventory and scanner forms have the game’s rarity list, and a blank choice is left blank. The inventory page can filter by rarity and can download a CSV. The account page has the CSV file control. The collection page has an export control and an import tab. No listing was created, edited, imported or removed, and the import was not paused.

The browser was already signed in as the shop account, which can sell and administer the catalogue. Those screens were opened and the controls were used without saving. A separate buyer account was not created, and nothing was added to the basket or checked out. At 1,280 pixels the market does not overflow. At 402 pixels the rarity list is one column, 220 pixels tall and scrolls inside the filter, the long names stay on one line, and the page does not overflow.

Commission stays 3.5% and never more than £150. Postage, refunds, seller payouts and Stripe settings were not changed. No subscription was added. The 15-minute catalogue schedule stays until the import pauses itself.

To put the previous search back, run `supabase/rarity-search-rollback.sql`. It restores the single exact rarity match and keeps `market_hold_counts` and `market_available_stock`. It does not remove a saved collection or wishlist rarity. `supabase/market-available-stock-rollback.sql` restores an older search from before reserved stock, so it is not the rollback for this change. To remove the new columns, run `supabase/rarity-rollback.sql` only when no collection or wishlist row has a rarity saved. That file stops if one does, so a collector’s choice is not deleted. Deploy the previous application before restoring the previous search when that application is the one that will stay live.

The solicitor’s review, the accountant’s review and the data-protection review remain outstanding.

## Loss prevention, local only, 10 December 2026

This work is on this computer only. It has not been committed, deployed, or applied to the live database. Stripe settings were not changed. No paid service was bought. The English Pokémon import was not paused. The 44 listings and 44 pending reviews were not edited. Commission stays 3.5% of the card prices in a basket, and it still stops at £150. Postage stays outside that commission. A card fee is not added to the buyer’s price.

The shop already takes Stripe’s reported card fee once from the seller’s proceeds on a completed sale. The fee is `balance_transaction.fee`. It is stored on the order and split across parcels only while those fee fields are still empty, so a second pass does not deduct it again. Each share is capped at that seller’s proceeds. Any remainder stays with the shop. Commission is calculated separately and is not part of that fee. A seller email now names the commission and the card fee as two amounts.

On a full refund the buyer receives the cards and the postage. The seller returns only the net proceeds. Stripe keeps the original processing fee, and the test refund itself added no further fee, so the shop loses that processing fee. Commission is included in the buyer’s refund and is not kept. That buyer refund is unchanged.

The test-mode charges, which were not live invoices, were 32p on a £3.89 payment and 86p on a £20.80 payment. The 86p split is 33p and 53p, and a second allocation deducts nothing. A dispute on the £3.89 test cost £20, and the payment plus the dispute fee was £23.89 against the shop. The published UK domestic card rate used in the model is 1.5% plus 20p. That rate is not this account’s invoice. It estimates 26p for the £3.89 charge and 51p for the £20.80 charge, so the model can understate a real fee. The plans page showed Radar at 8p a screened payment, 75p a monthly active connected account, and 0.4p an abuse event. It did not show an invoice, and it is not known whether the 8p is already inside the measured card fee. The published “you handle pricing” Connect cost of £2 a monthly active account, and 0.25% plus 10p a payout, was not on this account’s pages and has not been measured. Hosting is a confirmed $20 invoice for 9 December 2026 to 9 January 2027. £16 is only an assumption at £0.80 to the dollar.

What the shop absorbs today is every cost that is not deducted from a seller. On a completed sale the card fee comes off the seller, so the shop keeps the commission when the fee fits inside the proceeds. On a refund the shop loses the card fee. Connect and payout costs are not deducted. A dispute fee is recorded against the seller’s next payout, except the shop’s own parcels. If the transfer reversal fails, the existing debt marker carries it until a later sale. A new Stripe account would have had that marker at zero. The prepared `seller_recovery` table follows the same debt by seller, so a replacement payout account does not clear it. The table is not a wallet, it does not hold funds, and it does not collect money by itself. Until `supabase/loss-prevention.sql` is approved and applied, a missing table changes nothing.

The proposed minimum is £5 of cards from one seller, excluding postage. A cheaper card can still be listed. Checkout, an accepted or countered offer, and basket optimisation all use the same minimum, but only after an administrator turns it on. The setting starts off, including when the settings table is missing, so an accidental deployment does not block a small checkout. The administrator can set another amount up to £2,500 or turn it off. One £2 card plus £2.90 postage has 7p of commission and an estimated 27p card fee, so a full refund costs more than the commission once about 20.6% of those sales are refunded. At £5 the figures are 18p and 32p, and the estimate turns negative after about 36.0% are refunded. At £10 they are 35p and 39p, and the estimate turns negative after about 47.3%. A higher minimum reduces the number of fixed 20p fees if the same cards still sell. It does not estimate baskets that are never bought.

Refund recovery is a proposal only. It is not called when a refund is made. A seller error or a missed dispatch would, if a solicitor approves, leave the seller owing the unrecovered card fee on a later payout. A customer cancellation proposes no seller debt. A chargeback proposes only the existing dispute fee. In every case the buyer’s refund stays the full amount. These rules must not be turned on before a solicitor approves them.

Existing risk controls stay as they are. A seller must have payouts enabled before a buyer can pay. Bank debit of a negative balance is confirmed before a transfer. A parcel over £500 of cards waits for an administrator. Delivery payouts wait 14 days, and an unposted parcel is refunded after 5 days. A seller who still owes money cannot create a listing. Checkout still sends Stripe only the receipt email. No payout delay, Radar purchase, or authentication setting was added.

The transactions page now has a loss-prevention section. It shows recorded commission, recorded Stripe charges, card fees recovered from sellers, refund losses, chargeback losses, unrecovered seller debt, and the hosting invoice. Connected-account and payout costs are shown as nothing recorded. The estimated result uses recorded figures minus the assumed £16 hosting. With no orders, those recorded figures are zero. The same page shows the £2, £5 and £10 comparison and the monthly model. The planning reserve remains £200. It is not cash set aside. The model raises it when the assumed refund and dispute costs of a month, plus one £20 dispute, exceed £200. That happens at £50,000 of card sales (£262.90) and at £100,000 (£505.80) under the default assumptions.

The model uses £10 average card orders, £2.90 postage, a 2% refund rate, a 0.2% dispute rate, 20 active sellers, and the published card fee. None of those rates has been observed, because production has no orders. Gross commission on completed £10 orders is £35, £175, £350, £875, £1,750 and £3,500 at monthly card sales of £1,000, £5,000, £10,000, £25,000, £50,000 and £100,000. If dispute fees are recovered later, the estimated result after refunded card fees, dispute processing fees and £16 hosting is £17.37, £150.86, £317.72, £818.30, £1,652.60 and £3,321.20. If the £20 dispute fees stay with the shop, those results are £13.37, £130.86, £277.72, £718.30, £1,452.60 and £2,921.20. At £10,000 of cards, raising refunds from 0% to 10% moves the recovered-fee result from £332.52 to £258.52. Raising disputes from 0% to 1% moves the unrecovered-fee result from £319.20 to £111.80. At the same £10,000, a £2 average order is about £96.60 if dispute fees stay, while a £25 average order is about £306.80. Seller count does not change that result. It changes only the uninvoiced Connect figures: 75p or £2 for one seller, and £75 or £200 for 100 sellers, depending on whether the shown 75p or the published £2 is the real price. Those Connect and payout figures are excluded from the estimated result.

A solicitor needs to approve any new seller liability, including a refunded card fee, a Connect fee, or a payout fee, and needs to confirm that the existing deduction of the measured card fee from seller proceeds is lawful. An accountant needs to review VAT, the hosting conversion, the reserve, and the treatment of unrecovered Stripe fees. The data-protection review remains outstanding. `supabase/loss-prevention.sql` must not be applied, and this application must not be deployed, until those approvals are given.

## Loss prevention, continued locally, 10 December 2026

The seller shortfall now follows the GrandmasterTCG seller, not only the Stripe account. `seller_recovery` holds one balance per seller. `seller_debt_events` records a failed reversal, a dispute fee, a payout deduction, a chargeback repayment, or a copy of an existing balance when a payout account changes. The event key is unique, so the same reversal or the same deduction cannot be applied twice. The Stripe figure and the seller figure are compared and the higher one is kept. They are not added together. Reconnecting Stripe copies that balance onto the new account. It does not create a new debt and it does not collect money. Until the SQL is applied, a missing table leaves the existing Stripe record as it is.

The transactions page lists the debt trail. With no orders, that trail is empty. The same page separates gross commission, actual processing fees, other Stripe account costs, payout fees, Radar fees, refund losses, dispute losses, recovered seller debt, outstanding seller debt, hosting, and estimated operating profit. The unconfirmed costs stay at £0.00 recorded.

The minimum order is still off. An administrator can choose £0, £2, £5, £10, or another amount, and it stays off until that administrator turns it on. Checkout, offers, and basket optimisation use the same rule. While it is on, the basket, the offer form, and the offers page say the amount before anyone pays. A cheaper card can still be listed.

At £10,000 of card sales under the same assumptions, the base estimated result is £317.72. That figure does not include Connect, payout, Radar, or VAT. Showing those separately, and not as charges, gives £40 for the published £2 account fee across 20 sellers, £130 for the published payout fee, £95 for Radar at 8p a payment and 75p an account, and £68.46 if 20% VAT were due on the kept commission. The company is not VAT registered, so the VAT line is not a bill. One £20 dispute fee fits inside the £200 planning figure. Three dispute fees plus three failed £50 reversals need £210. Two dispute fees plus two failed £500 reversals need £1,040. £200 is not enough for those cases.

`supabase/loss-prevention.sql` is the migration. `supabase/loss-prevention-rollback.sql` is the rollback. The rollback stops if a seller still owes money, then removes the debt function, the debt tables, and the minimum-order setting. Neither file changes commission, postage, listings, catalogue rows, refunds, or the import. Neither has been applied. Refund liability remains a proposal and is not used when a buyer is refunded. Payout timings are unchanged. No card surcharge was added. The solicitor’s review, the accountant’s review, and the data-protection review remain outstanding.

The automated checks passed, including the loss-prevention check. TypeScript passed. The production build passed on Next.js 15.5.29. The read-only production permission audit passed. The offer concurrency test passed on the local database: two acceptances cannot take the same copy, an acceptance and a checkout cannot both take the last copy, two payments cannot both open, and two offers cannot both pass the private minimum. The disposable database was removed afterwards. Port 5433 was not started. The catalogue import was not paused, and no listing, review, or catalogue row was changed.

## Loss prevention deployed, 10 December 2026

The approved migration was applied once after a fresh backup. The backup is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261210-201507.dump`, 722,277 bytes. It was restored into the new local database `gmlosspre`. The restore matched the live shop at the moment of the backup: 2,656 catalogue cards, 44 listings, 44 pending reviews, 0 orders, 25 English sets synced and 181 remaining, the import not paused, and the same price, stock, photograph, catalogue-link, product-rarity, catalogue-rarity and catalogue-finish fingerprints. The older local databases were left in place. The usual Supabase role warnings appeared on the restore and were ignored.

Before the live migration, the same SQL was applied to that restored copy. Listings, reviews, orders and the listing fingerprints stayed the same, the minimum was off, and the debt tables were empty. The production permission audit passed before the live migration and again after it.

At the live migration the shop had 2,679 catalogue cards. Immediately afterwards it had 2,681, because the English Pokémon import was still running. Listings stayed at 44, pending reviews at 44 and orders at 0. The price fingerprint `78b04be1084eea40d3c9db9d6953cb95`, stock `6865fb8b7d2b651e9417c6142a8d8016`, photograph `07e8aa2fec60f999577c7a0b34ada600`, catalogue link `12122e813d0e0aca9899de3a54d26c33` and product rarity `989d1d6a595cdb8dd9617bf2655b8614` were unchanged. The import was not paused. 25 sets were synced and 181 remained. No other language was selected.

The seller balance in `seller_recovery` is the balance that counts once a seller has a row. Stripe is updated to match it. A new or reconnected Stripe account does not clear it, and a stale Stripe figure does not recreate a settled debt. Each change has one event key, so a repeated reversal or payout deduction does not apply twice. An isolated database test ran two copies of the same reversal, then a reversal and a deduction at the same time. The balance was £26.00 once, then £27.00 after the £5.00 reversal and the £4.00 deduction. A seller repaid to £0.00 kept both history rows. `supabase/loss-prevention-rollback.sql` then turned the minimum off and left those rows, the outstanding balance, and both debt tables in place. It does not delete historical debt, including debts that have already been settled.

The minimum order is off. An administrator can choose £0, £2, £5, £10 or another amount and can turn it on later. It is not on now, and checkout does not enforce it. Connected-account costs, payout fees and Radar fees are shown as not confirmed. They are not shown as £0.00. Recorded processing fees, refund losses, dispute losses, recovered debt and outstanding debt stay separate. VAT is labelled as illustrative. Commission stays 3.5% and never more than £150. Postage, refunds, payout timings and Stripe settings were not changed. No subscription was bought and no real payment was made.

The automated checks passed, including the seller-debt concurrency test. TypeScript passed. The production build passed on Next.js 15.5.29. The offer concurrency test passed on the local database. Port 5433 was not started.

Commit `ecc4732` was pushed after the database change. Vercel reported that the deployment had completed, and https://grandmastertcg.co.uk is serving it. The signed-in administrator page shows gross commission, actual processing fees, refund losses, dispute losses, recovered seller debt and outstanding seller debt as recorded amounts. Connected-account costs, payout fees and Radar fees say “Not confirmed”. The combined unconfirmed scenario for £10,000 of cards is £52.72 after £265.00 of those fees, and it says they are not an invoice. VAT is labelled as a question for the accountant. The debt trail says no seller debt has been recorded. The minimum control offers £0, £2, £5 and £10, the saved setting is off at £5.00, and saving it again left it off. The basket still holds the existing £0.99 card. It does not show a minimum-order warning, and checkout is not blocked for being below £5. The market still shows 44 cards and 44 listings. The minimum was not turned on.

## Risk controls deployed and left off, 10 December 2026

Seller limits and a platform risk budget are in the live database and on https://grandmastertcg.co.uk. The switch is off. Checkout, offers, listings, refunds, webhooks, and payouts behave as they did before this deployment. Turning the switch on needs a separate approval. `supabase/risk-controls.sql` was applied once, first to the restored local copy and then to production. Do not run it again.

The fresh backup is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261210-204628.dump`, 736,739 bytes. It was restored into a new local database named `gmriskpre` and the restored counts matched the live shop. The earlier verify databases were left in place. At the backup the shop had 2,748 catalogue cards, all English, 206 selected sets, 25 synced and 181 remaining. The import was not paused. Listings were 44, pending reviews 44, and orders 0. The same figures were still true after the migration: 2,748 cards, 25 synced, 181 remaining, 44 listings, 44 pending reviews, and 0 orders. The price fingerprint `78b04be1084eea40d3c9db9d6953cb95`, stock `6865fb8b7d2b651e9417c6142a8d8016`, photograph `07e8aa2fec60f999577c7a0b34ada600`, catalogue link `12122e813d0e0aca9899de3a54d26c33` and product rarity `989d1d6a595cdb8dd9617bf2655b8614` were unchanged. The saved state is risk controls off, minimum order off, both `seller_debt_events` and `risk_reviews` present, no debt events, and no seller-recovery rows. The read-only permission audit passed before the migration and again after it. Buyers cannot call the reservation function. The service role can.

The card limits, postage excluded, are £50 for a new seller, £100 after 10 completed orders, £250 after 25, and £500 after 50. An administrator can approve a seller up to £2,500, which remains the postage-cover ceiling. Each amount can be changed. A completed order is one that has been released to the seller and has not been refunded or charged back. Outstanding debt or an open dispute keeps the seller at £50 until both are clear, including a seller who was previously approved. The limit is the seller’s open card value. It includes the cards in this checkout, unexpired checkout reservations that have not already become a parcel, and accepted offers that are not already reserved. Extra listings cannot step around it. Checkout, the basket optimiser, offer submission, offer acceptance, and a counteroffer use the same rule. A basket with more than one seller adds each seller’s tail before the next seller is checked, so the second seller sees the first seller’s exposure. The seller’s GrandmasterTCG account holds the approval and the debt. A replacement Stripe account does not clear either, and the existing block on new listings from a seller with an unpaid refund or chargeback remains.

The risk budget is the existing £200 planning figure. It is not cash set aside, and it is configurable. It is not in force while the switch is off. Exposure is added once: parcels still inside the 120-day planning window, one £20 planning dispute fee for each older parcel, outstanding seller debt, checkout reservations, and accepted offers. A paid parcel inside the window counts its proceeds, its recorded card fee, and one dispute fee. A parcel not yet paid counts the recorded card fee and the dispute fee. A shop parcel with no seller counts the dispute fee only. A failed reversal is left in the debt balance and is not added again. A dispute fee already recorded in the debt history is not added again. The 120-day window does not end chargeback liability. After it, the planning figure for that parcel falls to the £20 dispute fee. It does not fall to zero, and it does not keep the full proceeds.

A £50 card with £2.90 large-letter postage is £72.90 of planning exposure. Two such orders are £145.80 and fit inside £200. Three are £218.70 and do not. Three dispute fees plus three failed £50 reversals are £210 and do not. Two dispute fees plus two failed £500 reversals are £1,040 and do not. Warning starts at £150, which is 75% of £200. The manual-review line is £180, which is 90%. Reaching £180 does not merely show a warning. While the switch is on, checkout does not create a Stripe payment. It records a risk review, and an administrator approves or declines it on the seller-limits section. An approval can be used once, and only for an order no larger than the one that was approved. The buyer is told they have not been charged. While the switch is off, that hold is not used and checkout stays on the ordinary path. A new order is refused, only while the switch is on, when the seller’s open cards would pass their limit or the order would take exposure over the budget. Two checkouts at the same time take one database lock, so only the order that still fits is reserved. The reservation lasts two hours. Refunds, Stripe webhooks, and payouts that are already due do not call it. A parcel over £500 still waits for the existing payout approval. Tracked 48 below £75 and Special Delivery above £75 are unchanged, including the extra cover up to £2,500.

Stripe’s UK Connect pricing page, read on 10 December 2026, says a platform that lets Stripe bill connected accounts pays no account fee and no per-payout fee. The same page prices the marketplace option, “you handle pricing”, at £2 per monthly active account and 0.25% plus 10p per payout. Those amounts were not on this account’s plans page. The loss-cover sentence is about direct charges on one connected account. This shop takes one platform charge for a basket that can contain several sellers, then transfers each seller’s share. Commission stays 3.5%, capped at £150, by transferring less. One direct charge cannot pay two sellers, so Stripe-handled pricing does not remove those fees without replacing that shape and moving refund and dispute liability. No Stripe setting, postage price, or payout schedule was changed. No new seller charge was added. A buyer is still refunded in full.

`supabase/risk-controls-rollback.sql` sets the switch off. It does not drop the new tables and it does not delete `seller_recovery`, `seller_debt_events`, `seller_approvals`, `risk_reviews`, or a settled balance. Checkout then follows the ordinary path. Financial history stays. To take the application back as well, deploy the previous commit before relying on that file.

The solicitor’s review, the accountant’s review, and the data-protection review remain outstanding. The 120-day window is a planning assumption, not a legal ruling. The English Pokémon import was not paused. No subscription was bought and no real payment was made. The controls were not turned on.

The full automated checks passed, including the risk-control checks and the risk concurrency test. An isolated local database, created and then removed, confirmed that the switch starts off and inserts nothing, that two simultaneous £150 exposures cannot both fit inside £200, that a seller cannot pass an open-card limit, that buyers cannot call the reservation function, and that the rollback leaves a £26.00 seller debt and the debt history in place. TypeScript passed. The production build passed on Next.js 15.5.29. Port 5433 was not started.

Commit `46fc90b` was pushed after the database change. Vercel reported the production deployment ready, and https://grandmastertcg.co.uk is serving it. The signed-in administrator page shows the seller-limits section with the saved control off, the budget at £200.00, and exposure at £0.00. That exposure is split once across parcels inside 120 days, older parcels, seller debt, checkout reservations, and accepted offers, each £0.00. It is below the warning line and below the manual-review line. The review line is shown as £180.00, with the statement that reaching it holds the order on that page and the buyer is not charged, and that 120 days does not end chargeback liability. No order is waiting for a risk review. The box “Turn seller limits and the risk budget on” was unticked and was not saved. The minimum remains off at £5.00. No seller debt is recorded. The market still shows 44 cards and 44 listings. The switch was not turned on.

## Visual redesign deployed, 10 December 2026

The black and gold redesign is live. Commit `6fbcbc9` was pushed to `main`. Vercel deployment `dpl_3Puqbxw2CCmS8N25C4ShtsCt8aRw` is Ready and https://grandmastertcg.co.uk is serving it. The previous production deployment was `dpl_BuNzBZBEAbdUaxTWac5QMnUUMuky` at commit `85a67bc`. No production SQL was run and the English Pokémon import was not paused. Commission stays 3.5%, capped at £150. Stripe, refunds, postage, payouts, seller risk controls, legal pages, and the existing search and rarity filters were not given new behaviour.

The palette is midnight black `#0B0D10`, charcoal `#151921`, metallic gold `#D4AF37`, platinum `#F5F5F5`, and emerald `#22C55E`. Spacing, type, borders, corners, and shadows now come from that system. The homepage has a shorter introduction, a larger search, Buy cards and Start selling, game tiles that only filter real listings, and compact buyer-protection, UK, and commission notes. Recently listed, popular sets, and Under £5 use previous and next controls instead of a visible horizontal scrollbar. The card grid separates set, collector number, rarity, finish, language, and condition, and the price is shown in gold. Front and back seller photographs can be enlarged. Catalogue artwork stays hidden where permission has not been confirmed. Account, inventory, collection, offers, messages, reviews, and the administrator screens use the same colours and controls. Motion is removed when the visitor asks for reduced motion. At 320px and 390px the homepage did not scroll sideways.

Changed files: `app/globals.css`, `app/home-market.tsx`, `app/listing/[id]/page.tsx`, `components/photo-zoom.tsx`, and the theme colour in `app/layout.tsx`. Screenshots are in `design-review/`: `before-home-desktop.png`, `before-home-mobile.png`, `before-listing-desktop.png`, `after-home-desktop.png`, `after-home-mobile.png`, and `after-listing-desktop.png`. The local preview used the local database, so its listings are the local sandbox cards, not the 44 live listings.

The full automated checks passed, including the risk-control and concurrency tests. TypeScript passed. The production build passed on Next.js 15.5.29. On the local preview, the card grid showed the separate fields, adding a card raised the basket from 0 to 1, the Pokémon tile filtered the market, and enlarging a seller photograph opened a closeable view. The page did not overflow at 320px, 390px, or tablet width. Lighthouse was not installed, so no Lighthouse score was produced. No real payment was made.

To roll the live site back, restore commit `85a67bc` or promote Vercel deployment `dpl_BuNzBZBEAbdUaxTWac5QMnUUMuky`. Nothing in the database needs to be reversed. The solicitor’s review, the accountant’s review, and the data-protection review remain outstanding. The full live results are in `GRANDMASTERTCG_FULL_AUDIT.md`.

## Support inbox, 15 December 2026

The apex MX record is priority 10 to `receive-euw1.forge.rmta.net`. The website address and `send.grandmastertcg.co.uk` were not changed. No plan was bought and no API key was created. Resend inboxes, opened from Inboxes while signed in to the existing account, are `support@grandmastertcg.co.uk` (GrandmasterTCG Customer Support), `accounts@grandmastertcg.co.uk` (GrandmasterTCG Accounts), and `orders@grandmastertcg.co.uk` (GrandmasterTCG Orders). Support received a message, sent a reply under that name, and received the follow-up. Mail to the accounts and orders addresses is received as well. A registration confirmation sent after the MX change was Delivered from GrandmasterTCG Accounts. A fresh password reset was not sent because the hourly cap was already in use. No order was created. The full table is in `GRANDMASTERTCG_FULL_AUDIT.md`.

## Sandbox payments, payouts and disputes, 15 December 2026

No application code was changed. No production SQL was run. No live Stripe setting was changed. No live payment, transfer, or payout was created. Nothing was committed, pushed, or deployed. Commission stays 3.5% of card prices, capped at £150. Postage, payout timings, refund liability, and the catalogue import were left as they are. The risk-control switch was not turned on. The minimum order stays off.

The Stripe CLI stayed in the GrandmasterTCG sandbox. Every charge, transfer, reversal, payout, dispute, and payment intent read in this pass had `livemode` false. The production webhook was not given these events. The sandbox webhook list is empty, and no local listener was started. The local application credential that the shop uses for Stripe is expired, so the shop process did not apply these objects to an order. They are sandbox Stripe objects. They are not shop orders, and they did not change stock.

One sandbox connected-account setting, `debit_negative_balances`, was set to false while testing a reversal and was then set back to true. A later read showed it true. The live account was not opened for that change.

The seller that already held £26.00 was read again. Available is £0.00 and pending is £26.00. The pending balance transaction becomes available at 2026-12-16T00:00:00Z. It was not paid out, and an instant payout was not used. A £1.00 payout against that pending balance was refused with `balance_insufficient`. The same refusal was returned on a second attempt. No payout object was created, and the £26.00 balance was unchanged.

A separate test seller was used for the movements below. Before this pass its available balance was £0.00. A £5.00 charge, `ch_3Un1hD11j2oHmMDK0apcrZvF`, was created with `tok_bypassPending`. The balance transaction is £5.00, a Stripe processing fee of £0.36, and a net of £4.64. There is no application fee. The fee line is available immediately. From that charge, £4.00 was transferred (`tr_3Un1hD11j2oHmMDK0FCqTfC1`) and £0.64 was transferred (`tr_3Un1hD11j2oHmMDK04FqPtb3`). The £0.64 transfer was fully reversed (`trr_1Un1iA11j2oHmMDKZ75szsmi`). £1.50 of the £4.00 transfer was reversed (`trr_1Un1hu11j2oHmMDKKTVD95J9`). The connected available balance was then £2.50.

That £2.50 was paid to the test bank as `po_1Un1iK11j2p4rb5cG5fGZfdP`. The create response had status `pending`. The next read had status `paid`, method `standard`, type `bank_account`, `failure_code` null, and `livemode` false. The arrival date on the object is 2026-12-15T00:00:00Z. Status `in_transit` was not seen. No shop order was attached to this payout. The shop webhook does not subscribe to `payout.paid` or `payout.failed`, so this payout could not mark an order as paid to the bank.

After the payout, two further reversals of the £4.00 transfer succeeded: £1.00 (`trr_1Un1ic11j2oHmMDKcyWva4fc`) and £0.50 (`trr_1Un1jH11j2oHmMDKLwq6xhKW`). The second of those succeeded while `debit_negative_balances` was false, and the setting was restored to true immediately afterwards. The connected available balance is −£1.50. Stripe did not return `balance_insufficient`. A further reversal of £2.50 was refused because only £1.00 of that transfer remained. The refused call created no reversal. `amount_reversed` on the £4.00 transfer stayed £3.00. The message was an invalid request about the remaining amount, not an insufficient-balance refusal. The shop’s debt rule looks for an insufficient-balance message and would throw on this remaining-amount message. That shop function was not executed against this Stripe error.

Adding a bank account that Stripe documents as a failing payout destination was refused with `oauth_not_supported`. The existing test bank was left in place. No payout with status `failed` was created.

Disputes used `pm_card_createDispute`, which opens the dispute as the charge succeeds. There is no interval on that charge in which a transfer can be created first. `POST /v1/charges/{id}/dispute` on the earlier £5.00 charge returned that the charge had no dispute. It did not open one.

`du_1Un1kV11j2oHmMDKtVYvnJAY` is a £1.00 dispute on `ch_3Un1kS11j2oHmMDK0lg82IoR`, reason fraudulent, `livemode` false, with no transfer. The withdrawal balance transaction is −£1.00, a dispute fee of £20.00 described as “Dispute fee”, and a net of −£21.00. Submitting `winning_evidence` moved it to `under_review` and then to `won`. The reinstatement is +£1.00 with a fee of £0.00. The £20.00 fee was not returned.

`du_1Un1lN11j2oHmMDKX0SPElhd` is a second £1.00 dispute on `ch_3Un1lM11j2oHmMDK1hfoh3NZ`. It reached status `lost`. Its only balance transaction is −£1.00, a dispute fee of £20.00, and a net of −£21.00. Nothing was reinstated. No transfer was created. These dispute events were not delivered to the shop.

A declined test card returned `card_declined` and created no PaymentIntent. An unpaid PaymentIntent for £3.89 stayed at `requires_payment_method` with £0.00 received, and was then cancelled. The cancelled object still has £0.00 received and `livemode` false.

The platform balance, `livemode` false, was £0.73 available and £11.54 pending before these new charges. After them it is −£39.13 available and £14.08 pending. The available figure matches this sum, in pence: 73 + 464 − 400 + 150 − 64 + 64 − 250 + 100 + 50 − 2,000 − 2,100 = −3,913. The −£2.50 in that sum is the connected-account bank payout. This pass did not read a separate platform balance-transaction id for that payout, so the match is the total. The £1.00 charges’ own card fees were not read as separate lines. The dispute fees that were read are the two £20.00 lines above. The pending increase from £11.54 to £14.08 was not opened item by item. Test-mode dispute fees are not a live invoice. The £26.00 pending balance is unchanged.

The connected-account side ties without the platform total. £4.00 was transferred and £3.00 of it was reversed. £0.64 was transferred and fully reversed. £2.50 was paid to the test bank. £1.50 was reversed after that payout. Available is −£1.50.

`scripts/payment-simulation-check.ts` still prints that its five Stripe cases are unverified. That sentence is about the script. The script does not call Stripe, and its output is not a sandbox pass. The classifications below are from the CLI objects and from the isolated checks.

| Test | Classification | What was verified |
| --- | --- | --- |
| Safe sandbox, `livemode` false on every object read | PASS | CLI session stayed in the GrandmasterTCG sandbox. Production credentials and the production database were not used. |
| Shop applied these objects | NOT VERIFIED | The local shop credential is expired. The sandbox has no webhook endpoint. No listener was pointed at the local app or at production. |
| £26.00 still pending until 16 December 2026 | PASS | Available £0.00, pending £26.00, available at 2026-12-16T00:00:00Z. Not bypassed. |
| Paying that £26.00 to the bank | NOT VERIFIED | The funds are not available yet. |
| Payout refused for insufficient balance | PASS | £1.00 against the pending £26.00 returned `balance_insufficient` twice. No payout object. Balance unchanged. |
| Bank payout `pending`, then `paid` | PASS | `po_1Un1iK11j2p4rb5cG5fGZfdP`, £2.50, `livemode` false. |
| Payout `in_transit` | NOT VERIFIED | The next read was already `paid`. |
| Payout status `failed` | NOT VERIFIED | A failing test bank could not be added (`oauth_not_supported`). |
| Failed payout does not mark an order paid or create a second transfer | SIMULATED ONLY | The shop does not subscribe to payout events, and no failed payout object exists. No order was attached to the paid payout. |
| Dispute before a transfer | PASS | `du_1Un1kV11j2oHmMDKtVYvnJAY`, no transfer. Shop stock and orders were not involved. |
| Dispute after a transfer | NOT VERIFIED | The dispute test card disputes the charge as it succeeds. The charge dispute call did not open a dispute on the charge that already had a transfer. |
| Dispute after the bank payout | NOT VERIFIED | The payout is real. No dispute was opened on that charge. |
| Dispute won, funds withdrawn, then £1.00 reinstated | PASS | Fee on the withdrawal is £20.00. Reinstatement fee is £0.00. |
| Dispute lost | PASS | `du_1Un1lN11j2oHmMDKX0SPElhd` is `lost`. Net −£21.00. No reinstatement. |
| Duplicate and out-of-order dispute webhooks | SIMULATED ONLY | `scripts/stripe-events-check.ts` passed on an isolated database. These sandbox disputes were not delivered to the shop. |
| Actual dispute fee | PASS | £20.00, described as “Dispute fee”, on both new disputes. The won dispute did not return it. |
| Full transfer reversal | PASS | The £0.64 transfer was fully reversed. |
| Partial transfer reversal | PASS | £1.50 of £4.00, then later £1.00 and £0.50. `amount_reversed` is £3.00. |
| Reversal refused for insufficient connected balance | NOT VERIFIED | Stripe accepted the reversals and the connected balance went to −£1.50. |
| Excess reversal does not create another reversal | PASS | £2.50 was refused. `amount_reversed` stayed £3.00. |
| Unpaid amount recorded as seller debt once | SIMULATED ONLY | The isolated seller-debt test passed. Stripe did not produce the insufficient-balance refusal that records debt. |
| Replacing a Stripe account keeps the debt | SIMULATED ONLY | Isolated database and the existing debt functions. No Stripe account was replaced in this pass. |
| Later payout recovers the debt once | SIMULATED ONLY | The deduction rule passed in the isolated checks. It was not run against a later sandbox transfer. |
| Successful, declined, and abandoned card payments | PASS | £5.00 and two £1.00 charges succeeded. `card_declined` created nothing. The £3.89 intent was cancelled with £0.00 received. None of these is a shop checkout. |
| Single-seller checkout, several sellers, and accepted offers, as new shop payments | NOT VERIFIED | The existing offer and payment checks passed. No new shop checkout was created. |
| Delayed payment success and delayed payment failure, delivered to the shop | NOT VERIFIED | Not repeated. Earlier sandbox fixtures did not update the shop. |
| Refund before a transfer, and refund after a transfer | NOT VERIFIED | Not repeated. The 9 December measurements of 32p and 86p still stand. This pass measured a 36p fee on the £5.00 charge and did not refund it. |
| 3.5% commission, £150 cap, and postage | SIMULATED ONLY | The existing checks passed. Today’s charges were not shop orders, so the shop did not apply commission or postage to them. |
| Stock, reservations, webhook idempotency, payment time, and the five-day dispatch deadline | SIMULATED ONLY | Isolated checks passed. These sandbox objects did not change stock or an order. |
| Risk controls on an isolated database | SIMULATED ONLY | The risk checks and the risk concurrency test passed. The switch stays off. This is not a production activation and not a Stripe charge. |
| Order, dispatch, refund, and payout email in this pass | NOT VERIFIED | The local app has no Resend key. No message was sent. The free-plan hourly cap was not used. |
| Account, order, and reply addresses in the application | SIMULATED ONLY | Account mail is `accounts@grandmastertcg.co.uk`. Order mail is `orders@grandmastertcg.co.uk`. The reply address is `support@grandmastertcg.co.uk`. A missed email does not repeat a payment, refund, or transfer. |

Where the shop can lose money, on the rules that already exist:

- Stripe does not return the card processing fee on a refund. This account has been charged 32p, 86p, and, on the new £5.00 charge, 36p.
- The dispute fee is £20.00. A won dispute returned the £1.00 and kept the fee. A lost dispute with no transfer left −£21.00 with the platform.
- After the test bank had been paid, Stripe still reversed funds and left the connected account at −£1.50. The shop’s seller-debt path was not used, because Stripe did not refuse the reversal.
- If a later reversal does return an insufficient-balance error, the existing code records that shortfall once and takes it from a later payout. A seller who does not sell again leaves the platform with the loss. Commission on a 99p card does not cover a £20.00 fee.
- The £200 risk budget is a planning figure. The switch is off. It is not cash set aside.
- The £2.50 paid to the test bank, the −£1.50 connected balance, and the −£39.13 platform available balance are sandbox figures. They are not a live invoice and they are not shop-order debt.

The existing automated checks passed, including the payment, dispute-event, seller-debt, risk-control, and concurrency checks. `scripts/payment-simulation-check.ts` still ends by saying its five Stripe cases are unverified. TypeScript passed. The Next.js 15.5.29 production bundle compiled locally and was not deployed.

Commercial launch is not ready. Production still has no orders. The solicitor’s review, the accountant’s review, and the data-protection review remain outstanding. The £26.00 cannot be paid to the bank before 16 December 2026. A dispute after a transfer, a reversal refused for insufficient balance, a failed payout, and delivery of these events into the shop remain incomplete. The risk controls stay off.

Recommended, and not applied:

1. Leave the £26.00 until it is available on 16 December 2026, then pay it out in the sandbox only.
2. Refresh the local sandbox credential and add a sandbox webhook endpoint that points at the local application. Do not point it at production and do not use a live key.
3. A dispute after a transfer needs a Stripe method that can open a dispute on a charge that has already succeeded. The call used here did not do that.
4. Leave `debit_negative_balances` as it is. It is already true on the sandbox seller. Do not change it on the live account. The seller-debt path stays unproven until Stripe returns an insufficient-balance refusal.
5. Do not replace the test bank, and do not change the live bank, in order to manufacture a failed payout.
6. Do not turn the risk controls or the minimum order on.
7. Do not send further account email while the Resend free-plan hourly cap is in use. Order, dispatch, refund, and payout mail still need a local test send to a controlled recipient.
8. No commission, postage, payout-timing, or refund-liability change is proposed. One later code change, if approved, would be to treat Stripe’s “only this much remains to reverse” refusal as a completed reversal rather than an unexpected error. The refusal already created no second reversal and no debt.

## Sandbox webhooks, dispute after transfer, and reserved funds, 15 December 2026

This continues the section above. It does not replace it. The local application listened on 127.0.0.1:3000. Stripe CLI forwarding went only to `http://127.0.0.1:3000/api/stripe/webhook` and was not pointed at production. The CLI stayed in the GrandmasterTCG sandbox. Every balance, charge, transfer, reversal, dispute, and payout read in this continuation had `livemode` false. `debit_negative_balances` was read as true and was not changed. The risk-control switch and the minimum order were not turned on. No live Stripe setting, bank detail, commission rate, postage price, refund rule, payout schedule, or catalogue import was changed. Nothing was purchased. Nothing was committed or deployed.

The shop’s stored sandbox token is still an expired OAuth token. For this local process only, `lib/stripe.ts` can call the already signed-in Stripe CLI when `STRIPE_CLI_TRANSPORT=local` is set and the key is not a live key. That flag is in the gitignored local environment file. The change is uncommitted. It must not be deployed. Production has no account context for it.

| Check | Result | What was measured |
| --- | --- | --- |
| Local Supabase and the sandbox connection | PASS | The local API answered. The database on port 54322 held the two sandbox sellers and the test orders. The CLI reported the sandbox. |
| Signed webhooks to the local application only | PASS | `checkout.session.completed`, `charge.dispute.created`, and `charge.dispute.funds_withdrawn` were delivered to 127.0.0.1:3000 and each returned HTTP 200. An invalid signature is rejected before an order is changed. These requests were accepted, so the signatures matched the local signing secret. |
| First £5.00 payment reconciled to its order | PASS | The order was pending before the event. It is now paid, `livemode` false, with the charge stored. The dispute was already on the charge before any transfer. The parcel is held as a chargeback and records a £20.00 dispute fee. No transfer was stored. The three events are processed. |
| £26.00 bank payout | NOT VERIFIED | Available £0.00, pending £26.00, available at 2026-12-16T00:00:00Z. That account has no payout. An instant payout was not used. |
| Dispute after a transfer | PASS | A second £5.00 sandbox Checkout payment on card 4061219946393810 succeeded. The charge had no dispute when £4.00 was transferred to the test seller (`tr_3Un2Mi11j2oHmMDK0jXRvlMA`, `livemode` false). The dispute opened about 24 seconds later. The funds-withdrawn handler reversed the full £4.00 (`trr_1Un2N911j2oHmMDKmqW2tNFr`). `amount_reversed` is £4.00 and `reversed` is true. The event is processed. The parcel keeps the transfer id and records a £20.00 dispute fee. It has no unpaid-reversal marker. |
| Dispute after a bank payout | NOT VERIFIED | Those £4.00 were still pending when the dispute opened, so they could not be paid to the bank first. An instant payout was not used. The earlier £2.50 payout was not followed by a dispute on that charge. |
| Reversal larger than the amount still reversible | PASS | Re-read only. The earlier £4.00 transfer still shows `amount_reversed` £3.00, £1.00 remaining, and three reversals. No fourth reversal exists. That refusal was not treated as a completed reversal of the whole transfer. The shop function that throws on that message was not changed, and it was not run against a new refusal. |
| Reversal refused because the connected balance is too low | NOT VERIFIED | Stripe accepted the reversals. The connected available balance remains −£1.50. No `balance_insufficient` response was returned this evening. |
| Failed bank payout | NOT VERIFIED | The only payout is still the £2.50 payout, status `paid`, failure code empty, `livemode` false. The test bank was not replaced and the live bank was not changed. |
| Seller-debt recovery from a later payout | NOT VERIFIED | No insufficient-balance reversal occurred, so no unpaid-reversal debt was recorded and no later payout deducted one. |
| Order, dispatch, refund, and payout email | NOT VERIFIED | The local environment has no Resend key. No message was sent. The send function records a failed delivery and returns, so a missing key does not repeat a payment, refund, reversal, or payout. That return was read from the source. It was not exercised with a provider. |

Negative connected balance. The £1.00 and £0.50 reversals that followed the £2.50 bank payout each created a platform `transfer_refund` of the same amount and a platform `reserve_transaction` of the same amount, category `connect_reserved_funds`, status available. The two reserves total −£1.50. The connected available balance is −£1.50. A successful reversal can therefore still leave the platform holding the money in reserve. All 39 platform balance transactions that existed before the second charge sum to available −£39.13 and pending −£6.28, which matched the balance object. After the second charge the available balance is still −£39.13. Pending is −£26.64. The second charge net is +£4.64, its transfer −£4.00, its reversal +£4.00, and its dispute −£25.00. Those pending entries change pending by −£20.36, and −£6.28 − £20.36 = −£26.64. The new reversal is pending and has no reserve, because the £4.00 had not been paid to the bank. The connected available balance stayed −£1.50.

The financial report sums `owed:` markers on parcels. When the ledger exists it uses the greater of that sum and the ledger balance. It does not add the two figures. It does not read connected-account balances or `connect_reserved_funds`. The £200 budget counts a transferred parcel’s proceeds while the unpaid-reversal sentence is absent. A successful reversal does not set that sentence, so those proceeds stay in the budget. The negative balance is not added again, so the reserved £1.50 is not counted twice against seller debt. The same proceeds figure also still includes money Stripe has already returned when the reversal is not reserved. On the second test parcel that is the £4.00, which the pending transfer and the pending reversal cancel.

The two dispute fees were not recorded as unpaid reversals. The connected account’s owed metadata moved from £20.00 to £40.00, the two £20.00 fees. The local database has no `seller_recovery` or `seller_debt_events` table, so this process stored the fees on that metadata and on the parcel fee notes. The report’s ledger total on this database is empty. A `dispute_fee` event, when the table exists, is what stops the budget from adding a second planning £20.00 on top of the ledger. That event was not written here because the table is absent. The exposure total does not also add the Stripe metadata, so the metadata and the budget are not summed.

Commercial launch is not ready. The £26.00 payout, a dispute after the bank has been paid, an insufficient-balance reversal, a failed payout, and the four order emails remain unverified. The risk controls stay off.

Recommended, and not applied. Approval is required before any of this is committed or deployed:

1. Leave the £26.00 until 16 December 2026, then pay it in the sandbox only.
2. Do not treat the “only this much remains to reverse” refusal as a completed reversal. £1.00 of the earlier transfer is still unrecovered. The current code already throws on that message. The suggestion in the section above, to treat that refusal as finished, is withdrawn.
3. When a dispute arrives after a transfer, mark the parcel as a chargeback without deleting the transfer id. This evening the reversal ran and the hold was left empty, because the hold only updates a parcel that has no transfer yet.
4. Count a successful reversal as recovered only when Stripe does not reserve it. Show `connect_reserved_funds` once, matching the negative connected balance. Do not add that balance into outstanding seller debt, and do not add it on top of proceeds already in the budget.
5. Keep the risk controls and the minimum order off. Do not deploy the local CLI transport.
6. Leave the test bank and the live bank as they are. Do not buy a Resend plan. A local key is still required before the order emails can be sent.

## Financial protection prepared locally, 15 December 2026

This continues the two sections above. It does not replace them. The changes are on this machine only. Nothing was committed, pushed, or deployed. No production SQL was run. Commission stays 3.5% with the £150 cap. Postage, refunds, payout timing, and the catalogue import were not changed. The direct-charge pricing note was not changed. The risk-control switch and the minimum order stayed off. `debit_negative_balances` was not changed. The test bank was not replaced. Nothing was purchased. The Stripe CLI stayed on the sandbox. Every balance, transfer, reversal, and reserve read in this section had `livemode` false.

The temporary CLI path has been removed from `lib/stripe.ts`. The local environment no longer sets `STRIPE_CLI_TRANSPORT`. The payment client does not start a shell command. In a production environment the client throws before a request when the key is not a live key or a sandbox account context is set. That throw was executed here and made no network call. A local development process can still send the sandbox account context, and that request is forced into test mode. The stored sandbox token remains an expired OAuth token, so the application itself cannot currently call Stripe. The ledger below was read with the CLI, outside the payment client.

| Check | Result | What was measured |
| --- | --- | --- |
| Existing reversal ledger | PASS | The CLI read the sandbox balances and the reversal balance transactions. `livemode` was false. Those amounts were passed through the new books function. This was not a new payment and not a new webhook. |
| £4.00 reversal after the second transfer | PASS | The transfer is still fully reversed. Its own balance transaction is pending and the reversal is pending, with no reserve. The books count that pair as £4.00 recovered and complete, because the two pending entries cancel. |
| Earlier transfer, £3.00 reversed of £4.00 | PASS | The books are known and not complete: £1.50 recovered, £1.50 reserved, £1.00 still unrecovered. A request for the whole transfer is not treated as finished. |
| Connected reserve and negative balance | PASS | Two `connect_reserved_funds` transactions, −£1.00 and −£0.50, status available. Net −£1.50. The connected available balance is −£1.50 and pending is £0.00. The report counts £1.50 once, not £1.50 plus £1.50. |
| Reserve released | NOT VERIFIED | Neither reserve transaction is positive. No release was found. The balance-transaction list had no further page. |
| £26.00 payout | NOT VERIFIED | Available £0.00, pending £26.00, available at 2026-12-16T00:00:00Z. It was not paid. An instant payout was not used. |
| Dispute after the bank is paid | NOT VERIFIED | The £26.00 is still pending, so it cannot be paid out and then disputed. |
| New chargeback through the updated webhook | NOT VERIFIED | No new card payment was created. The application cannot call Stripe with the expired token, and the CLI is no longer inside the payment client. Another dispute would add another £20.00 test fee without exercising the shop’s reversal call. |
| Reversal refused for insufficient balance | NOT VERIFIED | Stripe did not return `balance_insufficient`. The connected available balance is still −£1.50. |
| Reversal larger than the remainder | PASS | Re-read only. £1.00 of the earlier transfer is still unrecovered and there is no fourth reversal. The message “only this much remains to reverse” still returns an error in the automated check. It is not stored as a finished reversal. |
| Chargeback hold after a transfer | Applied locally | The existing second sandbox parcel is now held as a chargeback. Its transfer id and its dispute-fee note are still there. Two older local parcels were marked in the same pass and then restored, because they were not these disputes. This was a local database update, not a new Stripe event. |
| Duplicate and out-of-order webhooks | SIMULATED ONLY | The existing event checks passed, including a repeated event and a withdrawal arriving after a win or a close. No new webhook was sent to the application. |
| Partial reversal, seller debt, and a repeated payout | SIMULATED ONLY | The automated checks cover a short reversal recorded once, a payout that does not repeat a stored transfer, and the same debt key. No new Stripe reversal or payout was made. |
| Order, dispatch, refund, and payout email | NOT VERIFIED | No Resend key is configured. No message was sent. |
| Finance report against the Stripe ledger | PASS for the sums, not for the signed-in page | Platform available −£39.13 and pending −£26.64, both `livemode` false, the same figures as the previous section. The £1.50 reserve matches the connected balance. The signed-in admin page was not opened, because that screen requires the shop admin session. The new lines are in the admin page and in the production build. |
| Automated checks, types, and the build | PASS | The check suite ended `ALL_CHECKS_PASSED`. `tsc --noEmit` passed after the final edit. `next build` completed on Next.js 15.5.29 and generated 56 pages. The build was not deployed. |

What the code now does. A dispute sets the chargeback hold on parcels that already have a transfer. It does not clear the transfer id, the charge id, or a stored fee. A winning dispute keeps the original transfer id and records the new transfer beside it. A refund keeps the ledger tokens instead of wiping the note. A repeated transfer, refund, reversal, or debt deduction still uses the existing idempotency key.

A reversal is recovered only from Stripe’s balance transactions. A pending reversal of a still-pending transfer counts as recovered. A pending reversal of available funds stays pending. An amount Stripe reserves is not recovered. A missing or inconsistent reading stays unknown and the event is left unfinished, so it can be read again. The “only this much remains” refusal still throws. The event is not marked complete.

The finance report separates confirmed reversals, pending recovery, reserved funds, and seller debt. Reserved funds are the greater of the connected-account reserves and the negative connected balances, not the sum. That figure is not added again on top of the same proceeds when a parcel ledger already contains them. Seller debt stays separate. A missing Stripe reading is null. The admin screen says “Not confirmed” rather than £0.00. The £200 warning uses the exposure figure only when that figure is known. While the risk controls are off, checkout does not consult it. If they are later turned on, an unreadable Stripe balance refuses the order and the buyer is not charged.

Remaining financial exposure, from the sandbox ledger and the current code:

- The platform available balance is −£39.13 and pending is −£26.64. Those are Stripe’s own balances. They already include dispute debits and the reserved £1.50. The report shows them separately and does not add them on top of the reserve line.
- £1.50 is reserved and the same £1.50 is the connected account’s negative available balance. It is one exposure, not two. No reserve has been released. Whether the connected account’s bank is later debited for it was not tested. `debit_negative_balances` remains true and was not switched.
- £1.00 of the earlier £4.00 transfer has not been reversed. The code will not mark a request for the whole transfer complete. That £1.00 is not a new loss by itself: it is the part of the transfer that was never pulled back.
- The £4.00 reversal is still pending. The books treat the pending pair as recovered. If Stripe later makes the transfer available and then reserves the reversal, this parcel does not yet have a recovered tag, because the application did not re-run the reversal. Until a webhook writes that tag, a switched-on risk budget would still count those proceeds. The controls are off, so checkout is not using that budget.
- Each dispute still costs the £20.00 Stripe fee, including a dispute the shop wins. Two fees are on the connected-account metadata, £40.00 in total. This local database has no seller-debt ledger table, so those fees are not in the database debt total. They are on the parcel fee notes and on that metadata. The report does not read the metadata. A 3.5% commission on a small order does not cover a £20.00 fee.
- A refund still does not recover the card fee Stripe kept. A seller who never sells again, after a reversal Stripe refuses for lack of balance, leaves that amount with the platform. That refusal was not produced in this sandbox session. The code records it once and takes it from a later payout. That later payout was not run.
- The £26.00 cannot be paid until 16 December 2026 at 00:00 UTC. A dispute after that bank payout remains untested. A failed payout remains untested. The four order emails remain untested.
- Turning the risk controls on would make a failed Stripe balance read block new orders. Leaving them off means a stale balance does not stop checkout, and the exposure line stays “Not confirmed” until Stripe can be read. The expired sandbox token is why the application cannot read it tonight.

Commercial launch is not ready. These fixes are ready to review. They are not on the live site. Approval is still required before a commit, a push, or a deploy. The £26.00 payout should wait until it is available, and it should stay in the sandbox.

## Financial protection verified locally, 15 December 2026

This continues the section above. It does not replace it. The sandbox session was restored into the local application and was not printed. The application then called Stripe itself. Every balance, transfer, and webhook in this section had `livemode` false. Nothing was committed, pushed, or deployed. Production Stripe settings, production SQL, commission, postage, refunds, payout timing, seller liability, and the catalogue import were not changed. The risk-control switch and the minimum order stayed off. The test bank was not replaced. Nothing was purchased. No instant payout was used.

A connected-account balance needs the sandbox context and the connected account together. Sending both `Stripe-Account` and `Stripe-Context` is rejected, and the connected account alone is refused for this session. The payment client now sends one context, the platform and the connected account, and still forces test mode. In production that path still throws before a request when the key is not live or a sandbox context is set. The production security policy was checked separately and does not allow the local auth address. The development policy does, so the local app can reach the local database.

| Check | Result | What was measured |
| --- | --- | --- |
| Sandbox credentials | PASS | The application read the platform and both connected balances. `livemode` was false. The key was not printed. |
| Isolated seller-debt and risk schema | Local only | The seller-debt and risk SQL is present on the isolated database. Risk controls are off, the minimum order is off, and the budget is £200.00. The live production catalogue could not be read: the database rejected the password, and it was not tried again. No production SQL was run. |
| Dispute fees and seller debt | PASS | Two dispute-fee rows total £40.00. The seller recovery balance is £40.00. The signed-in finance report shows £40.00 once, the greater of the parcel notes and the ledger, not the sum. |
| Automatic reconciliation | PASS | The report read Stripe and stored the books. Confirmed reversals are £23.35, pending recovery is £0.00, and reserved funds are £1.50 once. The extra connected exposure on top of the parcels is £0.00. A tag named recovered no longer matches the unrecovered tag. |
| Stale or missing Stripe data | SIMULATED ONLY for the failure, PASS for this read | This read was known. The automated checks still treat a missing balance as unknown, not £0.00. The report says “Not confirmed” or “Not available” in that case. |
| New exposure when the balance cannot be read | SIMULATED ONLY | With the controls on, an unknown exposure refuses the new order and the buyer is not charged. A known £0.00 does not. With the controls off, the order is not refused. Refunds do not use this check. The switch was not turned on. |
| Repeated dispute webhooks | PASS | The two existing sandbox withdrawal events were delivered to the local application. The first delivery ran. The second delivery was accepted and did not run again. The disputed transfer stayed fully reversed, once. The earlier transfer stayed at £3.00 reversed of £4.00, in three reversals. The dispute-fee rows stayed at two, £40.00. No second transfer was created. |
| Retry after the idempotency key expires | PASS for the decision, no new movement | A finished reversal is reused from the transfer itself. A request for £2.50 more, when only £1.00 remains, is refused before Stripe is called. The reversal count stayed at three. |
| Reversal refused for insufficient balance | NOT VERIFIED | Stripe did not return `balance_insufficient`. |
| £26.00 payout | NOT VERIFIED | The seller balance is still £0.00 available and £26.00 pending. It was not paid. An instant payout was not used. It was not yet 16 December 2026 at 00:00 UTC. |
| Signed-in finance report | PASS for the report, the visible page did not finish | The finance API, called with a local administrator session, returned HTTP 200. Seller debt £40.00, confirmed reversals £23.35, pending recovery £0.00, reserved funds £1.50, seller funds still pending £26.00, books read from Stripe, Stripe test balance −£39.13 available and −£26.64 pending, risk controls off, minimum order off, and the direct-charge study present. The embedded browser stayed on “Checking login…” and the figures were not seen on the screen. |
| Failed payout | NOT VERIFIED | A failing bank was not added. The existing test bank was not changed. |
| Order, dispatch, refund, and payout email | NOT VERIFIED | No Resend key is configured. No message was sent. |
| Automated checks, types, and the build | PASS | The check suite ended `ALL_CHECKS_PASSED`. `tsc --noEmit` passed, including a second run after the build. `next build` completed on Next.js 15.5.29 and generated 56 pages. The build was not deployed. |

The £200.00 budget is a planning limit, and the switch that would enforce it is off. The exposure calculated from the current parcels and the £40.00 debt is £467.02. The £1.50 reserve is already inside that reading and is not added again. The platform available balance of −£39.13 and pending balance of −£26.64 are Stripe’s own balances. They already include the dispute debits and the £1.50 reserve, and the report shows them separately.

If the controls were on, a new order would be refused while that exposure stays above £200.00, and it would also be refused when Stripe cannot be read. The most the budget allows is £200.00 of exposure, and only while the running total stays inside it. One £20.00 dispute fee is inside the budget. Three dispute fees plus three failed £50.00 reversals are £210.00 and outside it. Two dispute fees plus two failed £500.00 reversals are £1,040.00 and outside it. Refunds and payments that are already processing do not pass through this check.

Direct charges, where Stripe would be responsible for an unrecoverable negative balance on a connected account, stay a separate study. Stripe’s guidance says that responsibility is set when the account is given its merchant configuration and cannot be changed afterwards. One direct charge cannot pay two sellers. The shop’s commission is still taken by transferring less, not by an application fee. Direct charges are not enabled. No seller’s liability, commission, postage, refund, or payout timing is changed. A solicitor still needs to confirm who owes the buyer if Stripe, rather than the shop, carries the connected account’s loss.

Commercial launch is not ready. These checks were local. Approval is still required before a commit, a push, or a deploy. The £26.00 sandbox payout should wait until it is available on 16 December, and it should not be an instant payout.

## Deployment checks and direct-charge proposal, 15 December 2026

This continues the section above. It does not replace it. Nothing was committed, pushed, or deployed. Production Stripe settings were not changed. The risk-control switch and the minimum order stayed off. No service was purchased. The live account was not selected. The £26.00 was not paid, and an instant payout was not used.

| Check | Result | What was measured |
| --- | --- | --- |
| Production database | NOT VERIFIED | The signed-in Vercel account can see the project, and Vercel withheld the production database password. The password was not guessed and no production SQL was run. The isolated database still has risk controls off, the minimum order off, and a £200.00 budget. |
| Administrator finance page | Code fixed, screen NOT VERIFIED | The page no longer waits on the browser’s account lookup. It reads the stored local session, asks the server whether that session is an administrator, and then shows the page while the report loads. A signed-in call returned HTTP 200 with the same sandbox figures as the section above: seller debt £40.00, confirmed reversals £23.35, pending recovery £0.00, reserved funds £1.50, seller funds pending £26.00, books confirmed, Stripe test balance −£39.13 available and −£26.64 pending, controls off, minimum order off, exposure £467.02. The embedded browser still showed “Checking login…” because its page script did not start. The figures were not seen on the screen. |
| £26.00 payout | NOT VERIFIED | Rechecked before 16 December 2026 at 00:00 UTC. Available was £0.00 and pending was £26.00. The instant balance was also £26.00. It was not paid. |
| Insufficient reversal and failed payout | NOT VERIFIED | Stripe did not return an insufficient-balance refusal. A failing bank was not added. The existing test bank was not changed. |
| Order emails | NOT VERIFIED | The local mailbox page answered and its mail port did not. Order mail uses Resend. No production mail key was used, and no order email was sent. |
| Automated checks | PASS | The check suite ended `ALL_CHECKS_PASSED` after the page change. |

Direct charges were prepared as a sandbox study only. The live seller setup was not changed. It still has the shop pay Stripe’s fee and still leaves a connected account’s losses with the shop. Checkout and seller onboarding do not use the study. Two new sandbox accounts were created for the study. Neither can take a payment yet, and neither is an existing seller.

Stripe’s own answers, all with `livemode` false:

- Creating an Accounts v2 account with Stripe collecting its card fee from the seller, and with Stripe carrying eligible connected-account losses, was accepted. Read back, both responsibilities were Stripe. Charges and payouts were disabled because onboarding is not finished.
- Changing the loss responsibility after it had been set was refused. Stripe said it cannot be changed through the API once it has been set.
- A customer-only account with a dashboard and those responsibilities was refused. Stripe said the dashboard can be set only when the account is a merchant, or a recipient that can receive transfers.
- An account where the shop still pays Stripe’s fee, while Stripe carries the losses, was also accepted. That is not the arrangement being proposed, because the shop would still pay the card fee.
- A £5.00 direct charge was refused. Stripe said the account cannot currently make charges until the card-payments requirements are satisfied. No charge succeeded, so no refund was needed. A hosted onboarding link was issued and was not opened.
- One payment has one destination. Sending two destinations did not create two transfers. Stripe answered with one destination and then refused it, because that account cannot receive transfers.
- A manual payout schedule was accepted on the new study account only. Existing sellers were not changed. The study account still cannot be paid until onboarding is finished.
- The £150.00 commission cap was checked in code, without a charge. Two sellers at £5,000.00 each produce £150.00 of commission, split £75.00 and £75.00. One seller uses the same 3.5% calculation as today, including the cap.

Today the shop takes one card payment and later sends each seller their share. The shop keeps the commission by sending less. The shop holds that share until an hour after receipt, 14 days after delivery, or shop approval above £500.00. The shop carries a connected account’s negative balance. Stripe’s published guidance says destination charges, and separate charges and transfers, bill Stripe’s fee to the platform, and that Stripe recommends the platform keep the loss for those two methods. Direct charges can bill Stripe’s fee to the seller and can place eligible connected-account losses on Stripe, but only on a new account. An existing account cannot be switched. A basket with two sellers needs two charges. If the second charge fails, the first has already been taken and the shop would have to refund it. The shop’s own platform balance remains the shop’s responsibility. A solicitor still has to confirm who owes the buyer a refund if Stripe, rather than the shop, carries the connected-account loss.

The safest arrangement that can be operated now is the current one. It is already built, the £150.00 cap is preserved, the shop controls when a seller is paid, and the sandbox measurements in the sections above belong to it. Direct charges are the arrangement that can move eligible connected-account losses, and Stripe’s card fee, off the shop. Stripe has confirmed the account settings that do that. They are not ready to switch on until a sandbox seller completes onboarding, a direct charge succeeds, the commission arrives as an application fee, a refund and a chargeback are measured, and a failed second seller charge is shown to refund the first. That work is not approved and was not done. No seller liability, commission, postage, refund, or payout timing on the live path was changed.

Commercial launch is not ready. These checks were local. Approval is still required before a commit, a push, a deploy, or a move to direct charges. The £26.00 sandbox payout should wait until it is available on 16 December, and it should not be an instant payout.

## Sandbox direct-charge proof and the decision to keep the current system, 15 December 2026

This continues the section above. It does not replace it. The production payment model was not switched. Production Stripe settings were not changed. The risk-control switch and the minimum order stayed off. Nothing was purchased. Nothing was committed, pushed, or deployed. The live account was not selected.

The sandbox session expired during this work. Stripe answered that the OAuth token had expired. A new login was not started. Stripe calls after that point were stopped.

| Check | Result | What was measured |
| --- | --- | --- |
| Production database | NOT VERIFIED | Vercel withheld the production database password. The Supabase command-line tool has no access token. The password was not guessed and no production SQL was run. The isolated database still has risk controls off, the minimum order off, and a £200.00 budget. |
| Administrator finance page | PASS | The local development policy had blocked the script compiler, so the page never started and stayed on “Checking login…”. The live policy does not allow that exception. After the local exception, a browser showed the report: 6 payments, £48.80 paid, commission £1.52, 3 refunded parcels, unrecovered card fees £1.24, 2 open chargebacks, seller debt £40.00, confirmed reversals £23.35, and pending recovery £0.00. Reserved funds, seller funds still pending, the reversal ledger, and the Stripe balance were shown as not confirmed, because the sandbox token had expired. An earlier read the same evening, before it expired, showed reserved funds £1.50, seller funds pending £26.00, and a test balance of −£39.13 available and −£26.64 pending. |
| £26.00 payout | NOT VERIFIED | The last successful read was £0.00 available and £26.00 pending, available from 16 December 2026 at 00:00 UTC. It was not paid. The session expired before that time. An instant payout was not used. |
| Failed payout and insufficient reversal | NOT VERIFIED | A failing bank was not added to an existing seller. Stripe did not return an insufficient-balance reversal. |

The two new sandbox accounts still cannot take a payment. The account where Stripe collects the card fee and carries eligible connected-account losses still has those responsibilities. Its payout interval is manual. Charges and payouts are disabled. Stripe is still checking the test identity. The bank account and the terms of service remain due from the account holder.

Stripe refused two shortcuts. The platform cannot accept the terms for an account whose requirements Stripe collects. Stripe’s message was that acceptance on behalf of the account is not allowed. The platform also cannot add a person or a bank on that account: the endpoint is not permitted. Stripe’s written guidance says API onboarding for this risk model is a private preview, and that hosted or embedded onboarding is the supported path. The hosted test form accepted the test phone number and the test code, and it reached the payout step, which offered a test bank account in pounds sterling. The form is inside a Stripe frame and was not finished. A second browser was stopped by a check, and that link then returned to its refresh address.

The other sandbox account, where the shop would still pay Stripe’s fee while Stripe carries the losses, accepted a test person and a test bank. Only the terms of service remain. That account is not the arrangement under test, because the shop would still pay the card fee.

No direct charge, application fee, refund, won dispute, lost dispute, or failed second-seller payment was created. The £150.00 cap was checked in code only. Two sellers at £2,500.00 each produce £150.00 of commission, split £75.00 and £75.00.

Stripe’s own pages, read on 15 December 2026, are the written clarification. There is no separate support letter.

- Direct charges are compatible with Stripe carrying connected-account losses. Separate charges and transfers are not. Destination charges that name the connected account as the merchant are a private preview.
- When Stripe is the losses collector, Stripe assumes unrecoverable negative balances on the connected account. The platform remains responsible for its own balance. Those responsibilities cannot be changed after they are set. The API returned that second limit as well.
- When Stripe is the fees collector, Stripe takes its processing fee from the connected account, and the application fee should be only the shop’s fee. The dispute fee is charged to the connected account. Stripe does not automatically return the application fee if the charge is disputed.
- A manual payout schedule holds funds until the platform pays them out. For the United Kingdom that hold is limited to 90 days. Stripe says it does not provide escrow. A fixed settlement delay can be edited when the platform owns the loss. That is the current system. The study account was read with a manual interval and a 7-day delay. That is not the shop’s rule of one hour after receipt, 14 days after delivery, or approval above £500.00.
- An Express account holder manages their own bank account. The platform can set the payout schedule and create a manual payout. Under this risk model Stripe can also pause payouts, hold a reserve, or close the account.
- Stripe includes this risk model at no extra cost on listed pricing. Negotiated pricing can add a fee. This shop’s pricing arrangement was not confirmed, so an extra fee is not ruled out.
- A solicitor still has to confirm who owes the buyer a refund if Stripe, rather than the shop, carries the connected-account loss.

The current separate-charge-and-transfer system stays in production. It is the arrangement whose charges, reversals, dispute fees, and payout hold have been measured. Direct charges can move the card fee and eligible connected-account losses off the shop, and Stripe has confirmed the account settings and the limits above. They are not ready to adopt. A later sandbox session would need to finish onboarding, take a charge, receive the 3.5% application fee, measure a refund and a won and a lost dispute, refund a successful charge when a second seller’s charge fails, and show that the seller is not paid before the delivery rule. That work stopped because the sandbox token expired.

Commercial launch is not ready. Approval is still required before a commit, a push, a deploy, a new sandbox login, or a move to direct charges. The £26.00 sandbox payout should wait until it is available on 16 December, and it should not be an instant payout.

## Measured direct charges and the production schema, 15 December 2026

This continues the section above. It does not replace it. The approved sandbox login restored the existing sandbox. The live account was not selected. Production Stripe settings were not changed. The risk-control switch and the minimum order stayed off. No service was purchased. Checkout and seller onboarding still do not use the direct-charge study. Nothing was pushed or deployed.

| Check | Result | What was measured |
| --- | --- | --- |
| Hosted onboarding | PASS | The new seller, with Stripe collecting the card fee and carrying eligible connected-account losses, finished the hosted form. Charges and payouts are enabled, card payments are active, and no requirements remain. The payout interval is manual and the delay is 7 days. |
| Direct charge and application fee | PASS | A £10.00 charge succeeded in test mode. The connected account’s balance transaction split the £0.87 fee into the shop’s £0.35 application fee and Stripe’s £0.52 fee. The seller’s net was £9.13. The platform received the £0.35. |
| Refund | PASS | The £10.00 refund succeeded. Its balance transaction was −£10.00 with a £0.00 fee. The application fee still shows £0.00 refunded, and the £0.52 Stripe fee was not returned. |
| Won and lost disputes | PASS | One dispute closed won, reason fraudulent. One closed lost, reason product not received. Each opening movement on the connected account was −£10.00 plus a £20.00 fee, a net of −£30.00. The won dispute later credited £10.00 and did not credit the £20.00 fee. The connected account is −£60.00 available and £27.39 pending. |
| Platform fee for contesting | PASS | After those movements the platform available balance was still −£39.13. A later platform entry of −£20.00 is described as a card dispute countered fee for 15 December 2026. The platform available balance is now −£59.13. Pending is −£25.59. That is £1.05 less negative than the earlier −£26.64 because three £0.35 application fees stayed with the platform. |
| Stripe absorbing the seller’s loss | NOT VERIFIED | The loss responsibility reads as Stripe. The platform was not debited for the connected account’s −£60.00, and that negative balance is still on the connected account. Stripe has not cleared it. |
| Payout hold on the new account | Measured on that account only | A £1.00 standard payout was refused because the card balance was too low. An instant payout was not used. Lengthening the settlement delay after activation was refused. The interval stayed manual and the delay stayed 7 days. That is not the shop’s rule of one hour after receipt, 14 days after delivery, or approval above £500.00. |
| £26.00 payout | NOT VERIFIED | Rechecked at 22:09 UTC. Available was £0.00 and pending was £26.00, available from 16 December 2026 at 00:00 UTC. It was not paid. The sandbox session expires at 10:56 PM, before the funds are available. |
| Existing seller’s failed payout and an insufficient reversal | NOT VERIFIED | The existing test bank was not changed. The £1.00 refusal above belongs to the new account. |
| Production database | PASS, read only | The signed-in database console answered select queries only. The protection tables, columns, and both functions are present. The stored row has risk controls off, the minimum order off, a £200.00 budget, a £5.00 minimum, seller limits of £50.00, £100.00, £250.00, £500.00 and £2,500.00, a warning at 75%, and a review at 90%. Nothing was updated. |
| Finance screen | PASS | The screen showed seller debt £40.00, confirmed reversals £23.35, pending recovery £0.00, reserved funds £1.50, and £26.00 still pending with the seller. Controls are off. Exposure is £467.02, made of £427.02 of parcels and £40.00 of seller debt. The Stripe test line updated from −£39.13 to −£59.13 available, with −£25.59 pending, after the countered fee. The study account’s −£60.00 is not inside the £467.02. |

A direct charge bills Stripe’s £0.52 fee and the shop’s £0.35 commission to the seller at the moment of payment. The current system takes one payment and later sends each seller their share, and the shop pays Stripe’s fee. On this test the seller also carried both £20.00 dispute fees, including the dispute that was won. The shop was then charged a further £20.00 for contesting one. The negative £60.00 remained on the seller, so Stripe has not been shown to take that loss. A manual payout can hold the seller’s funds, and Stripe refused to lengthen that hold after the account was active. The shop’s delivery rule is still enforced by not paying the seller, not by a Stripe delay. A basket with two sellers was not charged, and the £150.00 cap was not charged. A solicitor still has to confirm who owes the buyer a refund if Stripe carries the seller’s loss.

The current separate-charge-and-transfer system stays. The direct-charge study remains separate from checkout and from seller onboarding. The local commit contains the verified financial-protection fixes and these audits. It does not contain the study. It was not pushed or deployed.

The £26.00 payout is still waiting for 16 December 2026 at 00:00 UTC, and the present sandbox session will have expired by then. The existing seller’s failed payout, an insufficient-balance reversal, and a failed second charge in a two-seller basket were not run. Approval is required before a push or a deploy.

## Standard payout and release checks, 16 December 2026

This continues the section above. It does not replace it. The payment model stays a separate charge and then a transfer. Commission stays 3.5%, capped at £150. Postage, refund liability, payout timing, and the catalogue import were not changed. The risk-control switch and the minimum order stayed off. No live payment was created. No production SQL was run. Nothing was pushed or deployed.

At 00:01 UTC the seller balance was £26.00 available and £0.00 pending. One standard payout of £26.00 was created. Its method was standard and its destination was a bank account. The payout list then showed one payout, status paid. Its balance transaction was −£26.00, type payout, with no fee. The earlier arrival of that money remains a separate balance transaction of +£26.00, type payment. The seller’s one transfer is still £26.00, and after the tests below £0.50 of it has been reversed. Sending the same payout request again returned that payout and did not create a second one. A further £1.00 standard payout was refused because the card balance was too low.

| Check | Result | What was measured |
| --- | --- | --- |
| £26.00 standard payout | PASS | One payout, paid, standard, −£26.00 on the seller. The transfer count stayed one. |
| Repeated payout request | PASS | The same request returned the original payout. The payout list still contains one £26.00 payout. |
| Seller transfer against a bank payout | PASS | The shop records a transfer on the parcel. It does not record a bank-payout status, and the webhook does not handle payout paid or payout failed. After the bank payout the finance screen shows £0.00 still pending with the seller. It does not show a new transfer. |
| Repeated and delayed events | PASS | The check suite, including both concurrency tests, passed. A finished Stripe event is skipped. A second delivery waits while the first is still working. The same seller-debt key is stored once. A reversal larger than the transfer was refused and the reversed amount stayed £0.50. |
| Reversal after the bank payout | Measured, insufficient refusal NOT VERIFIED | A £0.50 reversal was accepted while the seller’s available balance was £0.00. The seller balance is now −£0.50. Stripe did not return an insufficient-balance refusal. A £27.00 reversal was refused because £25.50 remained, and no further money moved. |
| Payout refused for an empty balance | PASS | The £1.00 standard payout returned `balance_insufficient`. |
| Payout refused by the test bank | NOT VERIFIED | The existing test bank was not replaced. A failing bank was not added. |
| Dispute after the bank payout | NOT VERIFIED | Stripe has no request at the disputes address that was tried. No new charge was created to force a dispute. |
| Finance screen | PASS | Seller debt £40.00, confirmed reversals £23.35, pending recovery £0.00, reserved funds and negative balances £2.00, seller funds pending £0.00. Controls off. Exposure £467.02, from £427.02 of parcels and £40.00 of debt. The Stripe test line shows −£47.59 available and −£37.13 pending, matching the platform balance. The £26.00 bank payout is not inside the £467.02. The extra £0.50 is the new negative seller balance, counted once with the existing £1.50. |
| Commit contents | PASS | `c3d1fa0` does not contain the direct-charge study, an environment file, or a live or test secret. The study files are still untracked. |
| Automated checks | PASS | The full check suite ended `ALL_CHECKS_PASSED`, including the seller-debt and risk concurrency tests. |
| TypeScript and production build | PASS after one local test correction | `c3d1fa0` as committed does not typecheck: the security check assigns `NODE_ENV`, which TypeScript treats as read-only. A local correction in that check script keeps the same production assertion. With the study files out of the tree, TypeScript passed and `npx next build` passed on Next.js 15.5.29. That correction is not in `c3d1fa0`. |
| Production database | PASS, read only | The same select as the section above. Risk controls off, minimum order off, budget £200.00, stored minimum £5.00. Nothing was updated. |

The £0.50 reversal also appears on the platform as a £0.50 transfer refund and a £0.50 reserve. The £26.00 bank payout does not. A two-seller basket was not charged.

To release, after the typecheck correction is included: push `c3d1fa0` and deploy that application. Do not run the seller-debt or risk SQL. Both are already in production and both switches are off. Do not change `vercel.json`. The catalogue import stays every 15 minutes. The payout cron stays at 07:00 UTC, with the additional payout schedule every 15 minutes. Do not turn the risk controls or the minimum order on.

To roll back: deploy the application from the parent of `c3d1fa0`. Do not run `supabase/loss-prevention-rollback.sql` or `supabase/risk-controls-rollback.sql`. Those files only turn the switches off, and the switches are already off. Running them would be a production update and is not required. The extra columns can stay. Catalogue imports, postage, commission, and the payout wait stay as they are.

Commercial launch is not ready. Approval is required before the typecheck correction is committed, and before a push or a deploy.

## Commercial feasibility review, 16 December 2026

The current payment system stays in production. This section does not change commission, the £150 cap, postage, payout timing, or the payment architecture. Risk controls and the minimum order stay off. Nothing was pushed or deployed. The direct-charge study remains outside checkout and outside commit `c3d1fa0`.

### Tests completed on 16 December

The sandbox session was test mode. The platform balance read returned `livemode` false. Webhook forwarding was started again to `http://127.0.0.1:3000/api/stripe/webhook` only. No live key was used. No production row was written.

| Test | Result | What was seen |
| --- | --- | --- |
| Standard £26.00 bank payout | PASS, already recorded | One standard payout, status paid. The transfer to the seller balance is a different object. |
| Payout pending, then paid | PASS for those two statuses | The create response was pending. The following read was paid. |
| Payout in transit, and a bank-rejected payout | NOT VERIFIED | Test mode paid the payout immediately. The existing test bank was not replaced. |
| Dispute after the bank payout | NOT VERIFIED | Creating a dispute on that charge is not a supported request. No new charge was created to force one. |
| Reversal larger than the remaining transfer | PASS as a refusal | A £27.00 reversal was refused while £25.50 remained. The reversed amount stayed £0.50 at that point. |
| Partial reversal after the payout | PASS | £0.50 was accepted and the seller went to −£0.50. |
| Full reversal of the remainder | PASS | The remaining £25.50 was accepted. The transfer is fully reversed. The seller is −£26.00. The bank payout remains paid. |
| Reserve created | PASS | The platform shows a £25.50 transfer refund and a £25.50 reserve. Available stayed −£47.59 because the two movements net to zero. The earlier £0.50 did the same. |
| Reserve released | NOT VERIFIED | Neither reserve has been released. |
| Negative balance absorbed by Stripe | NOT VERIFIED | The paid-out seller is −£26.00. The study seller is −£80.00. Stripe has not cleared either. |
| Failed reversal that creates seller debt | NOT VERIFIED in Stripe | The reversal succeeded, so it did not create a new debt. The isolated database concurrency test remains SIMULATED ONLY. |
| Recovery of that debt from a later seller payment | NOT VERIFIED in Stripe | No later payment was created. The ledger path is covered by the simulated checks. |
| Duplicate payout | PASS | Repeating the payout idempotency key returned the original payout. |
| Duplicate and out-of-order webhook protection | PASS in the check suite | The webhook route does not treat `payout.paid` or `payout.failed` as another transfer. |
| Finance page after the full reversal | PASS | Reserved funds £27.50, counted once. Seller debt stays £40.00. Confirmed reversals stay £23.35. Pending recovery stays £0.00. Seller funds pending £0.00. Exposure £468.52. Stripe reads are present, not zero. Controls remain off. |
| Finance page on a phone | PASS | The same figures wrap on a 390-pixel width. No control was saved. |
| Production schema | PASS, earlier read | The open SQL editor still displayed both switches off and the £200 budget. No new query was run and nothing was written. |
| Automated checks | PASS | `ALL_CHECKS_PASSED` on 16 December. The payment-simulation script still prints its own list of Stripe cases it does not perform. That line does not cancel the sandbox results above. |
| Order, dispatch, refund, and payout email | NOT VERIFIED | No Resend key is in the local configuration, and no message was sent. A failed email is recorded and does not undo a payment, refund, stock change, or transfer. |

The study seller’s new −£20.00 is a balance transaction described as a Card Dispute Countered Fee. The platform already had its own £20.00 contest fee. Changing `losses_collector` to `stripe` has not removed either fee and has not cleared the connected-account balance.

### Which arrangement is safer

Separate charges and transfers remain the lowest-risk arrangement that has actually been operated. The shop receives the buyer’s payment, pays the card fee, keeps 3.5% by transferring less, and can reverse a transfer. A reversal after the bank has been paid leaves the connected account negative and Stripe reserves the refund on the platform. The shop can still withhold a payout, because a bank payout is a separate call from the transfer.

Direct charges can put the card fee on the seller. On the £10.00 study charge the seller paid £0.52 and the shop received £0.35, and neither fee came back on the refund. The published Stripe setting can also assign an unrecoverable connected-account loss to Stripe. That assignment is saved on the study account. The behaviour was not measured: −£80.00 is still on that seller. Existing accounts cannot be switched. A two-seller basket needs two charges. Stripe refused to lengthen the payout delay after activation, so the hour-after-receipt and 14-day delivery rules stay shop rules, not Stripe settings. Stripe is not an escrow service.

A hybrid would keep one platform charge for a multi-seller basket and use direct charges only for new single-seller accounts. It is a migration, not a setting. It is not in the application.

### Whether 3.5% is sustainable

Marketplace card sales are not the shop’s revenue. At a £10 average, 2% refunds, 0.2% disputes, 20 sellers, and £16 hosting, the published card estimate gives expected operating profit before unconfirmed Connect, payout, Radar, and VAT of £13.37 on £1,000 of sales, £277.72 on £10,000, £1,452.60 on £50,000, £2,921.20 on £100,000, £14,670.00 on £500,000, and £29,356.00 on £1,000,000. Direct charges are only a few pounds higher at £10,000, at £286.30, because the card fee moves to the seller. The hybrid column in the feasibility canvas is a 50/50 label, not a measurement.

The same £10,000 book falls to £96.60 at a £2 average and rises to £318.47 at a £100 average. The £150 cap does not apply at those averages. It applies when one basket of cards reaches about £4,285.72. Two separate seller charges would each take 3.5% unless the existing basket cap is applied first and then split.

At £10,000, moderate risk of 0.5% disputes leaves £215.50. High risk of 5% refunds and 1% disputes leaves £89.60 before the disputed principal. If that 1% of principal, £100, cannot be recovered, the month is −£10.40. The card fee is already in the £89.60 and is not deducted again. One dispute plus hosting on a £1,000 month is about −£1.00. Break-even commission at a £10 average is 2.13% at £1,000 of sales and 0.66% at £10,000. The 3.5% rate clears the expected-loss case above a quiet month. It does not cover a £1,000 month that has a real dispute, and it does not cover unrecovered dispute principal.

Unconfirmed published Connect charges, about £40 of account fees and £130 of payout fees on that £10,000 example, are not deducted. Radar at 8p per payment is not deducted. VAT at 20% of commission is an accountant question, not a bill. The company is not VAT registered.

### Cash, limits, and loss prevention

The finance page shows £468.52 of exposure, already above the £200 planning budget. One £20 dispute fee is inside that budget. Three dispute fees plus three failed £50 reversals are £210. Two dispute fees plus two failed £500 reversals are £1,040. The budget is a control, not a guarantee of maximum loss. The amount of cash to hold is for the accountant. The number to take to that conversation is at least the £468.52 already shown. Several sellers failing together can exceed it.

The proposed seller limits, from £50 for a new seller up to £500 after 50 completed orders, remain a sensible draft because they sit inside the budget only while few sellers are open at once. They are not on. If Stripe cannot be read, the prepared control refuses a new order only when the controls are on. Refunds, webhooks, and payouts already due are not blocked. That fail-safe was not activated.

Practical controls to consider before launch, without turning them on now: keep the £5 minimum as a proposal because a £2 order keeps the least after the 20p fee; use the seller limits and the £200 budget only after approval; delay or review payouts above £500, which the shop already does; alert on a negative connected balance and on reserved funds; refuse new sales from a seller with outstanding debt; keep debt on the seller user, so a replacement Stripe account does not clear it; keep tracked-delivery evidence for disputes. A rolling reserve would need Stripe and solicitor approval. Do not add a buyer surcharge.

### Questions for the solicitor and the accountant

- Who legally owes the buyer a refund when the charge is on the platform, and who owes it if a future direct charge puts the payment on the seller while Stripe is assigned the connected-account loss?
- Can the seller terms require the seller to repay chargebacks, the £20 dispute fee, unreturned card fees, and a negative balance after a payout?
- How may the company recover a seller debt, and may it refuse new sales or a payout while that debt is open?
- Which cancellation and refund rights apply to private sellers and to business sellers?
- May the shop delay a payout, hold a rolling reserve, or restrict a new seller, and which of those need Stripe approval?
- Is marketplace commission subject to VAT, and how should unrecovered fees and seller debts be recorded?
- How much cash should the company hold against the £468.52 already exposed and against a month of unrecovered disputes?
- Which marketplace reports does HMRC require, and how long must payment records be kept?

None of these answers is claimed here. The shop is not described as legally compliant.

### Migration, if direct charges are approved later

Do not start it now. Existing connected accounts cannot change their loss responsibility, so current sellers would stay on separate charges or would need new onboarding. Checkout, accepted offers, stock reservations, webhooks, refunds, disputes, payouts, the finance report, and the seller terms would all change. A two-seller basket would be two payments, with a risk that the buyer pays one seller and leaves the other. A failed second payment should refund the first only with the buyer’s agreement, because the card fee on that refund is not returned. The £150 cap has to be applied to the whole basket before it is split. A safe sequence is a sandbox multi-seller checkout, then new sellers only, with the current path left in place so it can be turned back on. Estimated effort is a multi-week change, not a setting. It is not part of `c3d1fa0`.

### Release

The typecheck correction was committed after this review and is recorded in the deployment section below.

## Financial protection deployed, 16 December 2026

Release commit `89d90da` is on `main`, on top of `c3d1fa0`. It changes only the security check so the production header assertion typechecks. The same assertion still rejects `'unsafe-eval'` in production. The direct-charge study, the Search Console hook, environment files, and sandbox credentials are not in either commit.

Vercel reported the production deployment complete at 12:16 UTC. The live pages are serving deployment `dpl_qDT2fEoAJbJS4hiaW5hveqcoyywa`. The homepage content policy has no `'unsafe-eval'`. It still allows Stripe, refuses framing, and keeps the camera off. No production SQL was run. A read-only select showed both switches off, the risk budget at £200.00, the minimum stored at £5.00 but off, the warning at 75%, and the review line at 90%. The protection tables and both functions, `apply_seller_debt` and `risk_reserve`, are present.

| Check | Result |
| --- | --- |
| Full automated suite, including both concurrency tests, permissions, and security | PASS |
| TypeScript and production build of the release tree | PASS |
| Production schema, select only | PASS |
| Live homepage, listing, privacy, and login | PASS. 44 listings were still on the homepage. Commission on the page is still 3.5%, capped at £150. The three email addresses are still on the privacy notice. |
| Webhook with no signature | PASS. HTTP 400, invalid signature. No payment was created. |
| Checkout with an empty body | PASS. HTTP 400, basket invalid. No payment was created. |
| Signed-in finance page | PASS for the controls. Both switches are off. The budget is still £200.00. Direct charges are not enabled. There are 0 paid production transactions. |
| Stripe platform balance | PASS as a live read. It showed £0.00 available and £0.00 pending. A failed read would say unavailable, not zero. |
| Connected reserves, seller funds pending, and the exposure total | Not a calculated live figure. The connected-balance reader refuses a live-mode Stripe balance and returns unknown. The page says “Not confirmed” and the exposure total says “Not available”. It does not invent £0.00 for those lines. |
| Confirmed reversals and pending recovery | Not confirmed, because production has no tagged reversal ledger. That is an empty book, not a sandbox pass. |
| Finance page at 390 pixels wide | The heading and the navigation run off the right edge. The shop homepage fits a phone: menu, search, featured card, and the bottom navigation are visible. The signed-in header is crowded. |
| Order email end to end | NOT VERIFIED. No message was sent. |

The payment system is still separate charge, then transfer. Commission, the £150 cap, postage, refunds, payout timing, and the catalogue schedule were not changed. Risk controls and the minimum order were not turned on.

These Stripe cases stay NOT VERIFIED: a payout remaining in transit, a bank-rejected payout, a dispute after a completed bank payout, release of a Stripe reserve, Stripe absorbing an unrecoverable connected-account balance, and an insufficient-balance reversal. The isolated concurrency checks are simulated. They are not Stripe passes. The sandbox exposure, including the study seller at −£80.00 and the paid-out seller at −£26.00, is not a company trading loss. The profit figures in the feasibility review are projections, not results.

To roll back the application, deploy commit `9797372`, the parent of `c3d1fa0`. Do not run `supabase/loss-prevention-rollback.sql` or `supabase/risk-controls-rollback.sql`. Those files would be a production update, and the switches are already off. Existing database rows and financial history stay. Catalogue imports, postage, commission, and the payout wait stay as they are.

Commercial launch is still not approved. The solicitor and accountant questions remain open. The connected-balance line does not yet calculate on the live Stripe account. The planning budget is already below the sandbox exposure, and the controls that would enforce it are off.

## Finance dashboard correction prepared locally, 16 December 2026

This correction is not deployed. The live site still serves commit `89d90da`. No commit, push, or deployment is included here.

The connected-account reader was refusing every genuine live balance. It had been written to ignore an object whose `livemode` was true, so that sandbox code would not count a live object. In production every real balance is live, so reserves, pending seller funds, and the exposure total stayed unknown. The page said “Not confirmed” and “Not available”. It did not invent £0.00.

The reader now chooses one mode and keeps the credentials apart. Production with a live key and no sandbox context accepts a live balance. A sandbox context, or a key that is not live, accepts a test balance. Production with a sandbox context or a non-live key is rejected. A sandbox context together with a live key is rejected. An account balance with no `livemode` stays unknown. A balance transaction that omits the flag follows the parent balance after that parent has already matched. A transaction that explicitly carries the other mode is still rejected. A failed or mismatched read stays unknown. It is not stored as zero.

An empty shop is different from a missing reading. When no parcel has a transfer and none has a ledger tag, confirmed reversals and pending recovery are £0.00. A transfer that has no ledger stays “Not confirmed”. Reserved funds and a negative balance are the same shortfall: the larger of the two is counted once. That amount is not added again when it is already inside the parcel proceeds. If the Stripe addition is unknown, the exposure total stays unknown.

A sandbox read, with no charge, transfer, refund, payout, or dispute created, returned mode `test`. The connected shortfall was £27.50 reserved and £27.50 negative, counted once as £27.50. That negative balance is £1.50 on one connected account and £26.00 on another, both in the available bucket, with no pending shortfall. A negative available balance and a negative pending balance are both included. Seller funds still pending were £0.00. The local finance page then showed confirmed reversals £23.35, pending recovery £0.00, reserved funds and negative balances counted once £27.50, seller funds pending £0.00, seller debt £40.00, and exposure £468.52. The Stripe test balance was −£47.59 available and −£37.13 pending. The separate study account is not one of the shop’s connected accounts, so its negative balance is not inside that £27.50. Production still has 0 paid transactions. After this correction is deployed, that empty book should show £0.00 for confirmed reversals and pending recovery, not “Not confirmed”. That is not on the live site yet.

| Check | Result |
| --- | --- |
| Live-mode and sandbox-mode balance acceptance | PASS. A live reader accepts only a live balance. A sandbox reader accepts only a test balance. A rejected credential accepts neither. A transaction without its own flag can follow a matched parent. An explicit opposite flag cannot. |
| Full automated suite, including both concurrency tests, permissions, and security | PASS |
| TypeScript | PASS |
| Clean production build | PASS. Next.js 15.5.29. |
| Production schema | No new SQL. The earlier read-only select still applies: both switches off, the risk budget £200.00, and the minimum stored at £5.00 but off. |
| Finance page at 320, 390, 430, 768, 1024, and 1440 pixels, light and dark | PASS. The heading and navigation fit. Tables, controls, and summaries wrap. Page scroll width matched the visible width at every size. At 768 and above the scrollbar accounts for 15 pixels. |
| Order email end to end | NOT VERIFIED. No message was sent. |

The payment system is still separate charge, then transfer. Commission, the £150 cap, postage, refunds, payout timing, seller liability, and the catalogue schedule were not changed. Stripe settings were not changed. Risk controls and the minimum order were not turned on. No production SQL was run and no real payment was created.

These Stripe cases stay NOT VERIFIED: a payout remaining in transit, a bank-rejected payout, a dispute after a completed bank payout, release of a Stripe reserve, Stripe absorbing an unrecoverable connected-account balance, and an insufficient-balance reversal. The isolated concurrency checks are simulated. They are not Stripe passes.

To roll back the application that is already live, deploy commit `9797372`. This correction is only local, so production has nothing further to roll back. Do not run `supabase/loss-prevention-rollback.sql` or `supabase/risk-controls-rollback.sql`.

Commercial launch is still not approved. Deployment of this correction needs a separate approval.

## Finance dashboard deployed, 16 December 2026

Release commit `c9004e7` is on `main`, on top of `e59ca60`. Vercel reported the production deployment complete. The status page is `https://vercel.com/grandtcg/grandmaster-tcg/DnKpSqo9FCgmGBDYiqpEF9BMdC5v`. No production SQL was run and no payment was created.

The live finance page read a genuine Stripe live balance: £0.00 available and £0.00 pending. With no paid production transactions, the empty book is confirmed rather than unknown. Confirmed reversals are £0.00, pending recovery is £0.00, reserved funds and negative balances counted once are £0.00, seller funds still pending are £0.00, seller debt is £0.00, and exposure is £0.00. The reversal ledger says it was read from Stripe. The planning reserve remains £200.00.

| Check | Result |
| --- | --- |
| Full automated suite, including both concurrency tests, permissions, and security | PASS before the commit |
| TypeScript and clean production build | PASS before the commit. Next.js 15.5.29. |
| Live and sandbox credential separation | PASS. Production accepts a live balance. A sandbox context or a non-live key is rejected. A live key inside a sandbox context is rejected. |
| Signed-in finance page | PASS. 0 payments. Direct charges are not enabled. Commission on the shop is still 3.5%, capped at £150. |
| Risk budget, risk controls, and minimum order | PASS. The saved budget is £200.00. The risk control is off. The minimum is off, with £5.00 stored but not applied. Neither box was ticked or saved. |
| Marketplace records | PASS. The public market still reports 44 listings in 44 groups. There are no paid transactions, open parcels, webhook events, order emails, or refund requests. |
| Finance page in dark mode at 320, 768, and 1440 pixels, and in light mode at 390 and 1024 pixels | PASS. The heading fits. Page scroll width matched the visible width. At 768 and above the scrollbar accounts for 15 pixels. |
| Order email end to end | NOT VERIFIED. No message was sent. |

The payment system is still separate charge, then transfer. Commission, the £150 cap, postage, refunds, payout timing, seller liability, Stripe settings, and the catalogue schedule were not changed.

These Stripe cases stay NOT VERIFIED: a payout remaining in transit, a bank-rejected payout, a dispute after a completed bank payout, release of a Stripe reserve, Stripe absorbing an unrecoverable connected-account balance, and an insufficient-balance reversal. The isolated concurrency checks are simulated. They are not Stripe passes.

To roll back this finance dashboard correction, deploy commit `e59ca60`. To roll back the financial-protection application as well, deploy commit `9797372`. Do not run `supabase/loss-prevention-rollback.sql` or `supabase/risk-controls-rollback.sql`. Existing database rows and financial history stay.

Commercial launch is still not approved. This release is the finance dashboard correction only.

## Commercial-launch preparation, 16 December 2026

This is a review. No application change was deployed. Risk controls and the minimum order were not turned on. No Stripe setting, commission, postage, refund, payout, or catalogue import was changed. No production SQL was run, no service was bought, and no payment was created.

Search Console is signed in and has an unverified URL-prefix property for `https://grandmastertcg.co.uk/`. The domain method was not used and DNS was not changed. Google’s HTML tag for that property is `google-site-verification` with content `1UlkffKnaL4hsangBPiKbvXmhqxzTiHnUVNmquk1_eo`. The live homepage does not have that tag, so verification was not pressed. The source can publish the tag from `GOOGLE_SITE_VERIFICATION`, and that value is not set in production. The sitemap was not submitted. It returns 200 and contains 12,010 addresses: 44 listings, 11,957 catalogue cards, 4 game pages, and 5 other public pages. It contains no account, message, or admin address. A public web search did not return the shop’s pages, so indexing is not confirmed.

| Page | Result |
| --- | --- |
| Home | PASS. Canonical `https://grandmastertcg.co.uk`. Indexable. Organization and WebSite structured data. |
| Ralts listing | PASS. Canonical is its own listing address. Product and Offer data, £0.99, GBP, in stock. |
| Smoochum catalogue card | PASS. Canonical is its own card address. Product data, with no Offer because no listing is linked. |
| Pokémon, privacy | PASS. Each canonical is its own address. |
| Account, admin, login | PASS. `noindex`. |
| robots.txt | PASS. Allows the site and names the sitemap. |

The sandbox login still answers. No new sandbox charge, transfer, payout, refund, or dispute was created. These cases stay NOT VERIFIED because Stripe’s test mode does not support them here, or because completing them would replace the test bank or create a new charge: a payout remaining in transit, a bank-rejected payout, a dispute after a completed bank payout, release of a Stripe reserve, Stripe absorbing an unrecoverable connected-account balance, and an insufficient-balance reversal.

No order, dispatch, refund, or payout email was sent. The local project has no sending key. The production key was not copied and no mail service was bought. The live finance page still has no order-email row because there is no production order. End-to-end mail stays NOT VERIFIED.

The saved risk control is off. The budget is £200.00. Warning is 75 percent and review is 90 percent. A new seller’s proposed card limit is £50.00, then £100.00, £250.00, and £500.00, with £2,500.00 after an administrator’s approval. The minimum is off, with £5.00 stored and not applied. None of these was saved or ticked. Production exposure is £0.00. The £200.00 planning figure remains below the sandbox exposure already measured.

At the time of this review, commercial launch was blocked by the unanswered solicitor, accountant, and data-protection questions, by Search Console still awaiting verification, by the unsent order emails, by the free database plan, and by the planning budget. Search Console verification was completed later the same day and is recorded in the next section. Seller limits, the minimum order, unsupported Stripe cases, catalogue links, and artwork are not themselves the decision to open. The checklist is with the 16 December launch-readiness notes. Nothing in this section is a legal, tax, or data-protection opinion.

## Search Console verification, 16 December 2026

This records the approved Search Console verification only. It is not a commercial launch. DNS was not changed. No advertisement was bought and no subscription was purchased. Stripe, commission, postage, payouts, financial controls, and catalogue imports were not changed.

The URL-prefix property is `https://grandmastertcg.co.uk/`. The signed-in Search Console dialog for that property showed the HTML tag `google-site-verification` with content `1UlkffKnaL4hsangBPiKbvXmhqxzTiHnUVNmquk1_eo`. The domain method was not used.

`GOOGLE_SITE_VERIFICATION` is set in Vercel Production only, as a non-sensitive configuration value. Preview and Development were not set.

Release commit `c530981` is on `main`, on top of `bd40431`. It publishes that tag from the production environment in `app/layout.tsx`. Vercel reported the production deployment complete. The status page is `https://vercel.com/grandtcg/grandmaster-tcg/9XGVimSGyqbgasMa7V1MuqnpvLQL`.

The live homepage returns HTTP 200 and includes `name="google-site-verification"` with that exact content. Search Console then reported “Ownership verified” for the URL-prefix property.

The sitemap `https://grandmastertcg.co.uk/sitemap.xml` was submitted once. The sitemaps table first showed “Couldn't fetch” and 0 discovered pages. The sitemap detail page then showed “Sitemap processed successfully”, last read 16 December 2026, 12,010 discovered pages, and 0 discovered videos. A live Googlebot fetch returned HTTP 200, `application/xml; charset=utf-8`, 2,190,492 bytes, and 12,010 addresses: 44 listings, 11,957 catalogue cards, 4 game pages, and 5 other public pages. The sitemap contains no admin, account, login, or message address.

| URL | Google’s inspection | Indexing request |
| --- | --- | --- |
| `https://grandmastertcg.co.uk/` | Already indexed. “URL is on Google.” | Accepted. Google added it to a priority crawl queue. |
| `https://grandmastertcg.co.uk/games/pokemon` | Not indexed. “URL is unknown to Google.” | Accepted. Added to a priority crawl queue. |
| `https://grandmastertcg.co.uk/listing/e3f5ca96-fe1d-408d-9c6a-0b2ebc9ec406` | Not indexed. “URL is unknown to Google.” | Accepted. Added to a priority crawl queue. |
| `https://grandmastertcg.co.uk/card/pokemon-secret-wonders-smoochum-67-english` | Not indexed. “URL is unknown to Google.” | Accepted. Added to a priority crawl queue. |

URL inspection of the marketplace and listing still said those addresses had no referring sitemap. That was read after Google had processed the sitemap and discovered 12,010 pages. It is a delay between sitemap processing and the inspection record. Account, administration, login, and message pages were not submitted for indexing.

After the deployment, a Googlebot fetch confirmed:

| Check | Result |
| --- | --- |
| Homepage canonical and robots | PASS. Canonical `https://grandmastertcg.co.uk`. `index, follow`. Organization, PostalAddress, WebSite, SearchAction, and EntryPoint data. |
| Pokémon page | PASS. Canonical is its own address. `index, follow`. Breadcrumb data. |
| Ralts listing | PASS. Canonical is its own address. `index, follow`. Product and Offer data, £0.99, GBP, in stock. |
| Smoochum catalogue card | PASS. Canonical is its own address. `index, follow`. Product data, with no Offer. |
| `/admin`, `/login`, `/account`, `/account/messages` | PASS. HTTP 200 and `noindex, follow`. |
| robots.txt | PASS. HTTP 200. Allows `/` and names the sitemap. |
| Sitemap | PASS. HTTP 200, 12,010 addresses, no private address. |

The sitemap error to report is the first “Couldn't fetch” status. Google then processed the same sitemap successfully. No other sitemap error remained on the detail page. The homepage is indexed. The marketplace, listing, and catalogue pages are in the priority crawl queue and are not indexed yet.

Commercial launch remains blocked by the unanswered solicitor, accountant, and data-protection questions, by the free database plan, and by the planning budget. The order-email tests were completed later the same day and are recorded as complete below. Search Console ownership is verified.

To roll back the verification tag, remove `GOOGLE_SITE_VERIFICATION` from Vercel Production and deploy commit `bd40431`. Do not change DNS.

## Final commercial-launch preparation, 16 December 2026

This is preparation. No application change was deployed. Commission, postage, refunds, payout timing, risk controls, the minimum order, catalogue imports, and the separate-charge-then-transfer payment path were not changed. No production SQL was run, no live payment was created, no subscription was bought, and no adviser was hired.

### Order email

The isolated local application sent a synthetic £12.90 order through the real mail functions. The recipient was support@grandmastertcg.co.uk. With the sending key absent, the buyer and seller rows were recorded as failed, no request left the computer, and the order total, commission, charge, transfer, and refund identifiers were unchanged.

A temporary Resend key was then created on the existing free plan. It had sending access only and was restricted to grandmastertcg.co.uk. It was not the production-auth key and it was not the production-orders key. Those two keys were left in place, as were the unused shop and Onboarding keys.

The temporary key sent the buyer confirmation, the seller sale notice, the Royal Mail tracking link for the synthetic number, the delivery note dated 30 December from a 16 December delivery, the £12.90 refund notes to the buyer and the seller, and the £12.16 payout note. Resend’s email list showed those seven messages, and a later retry of the separate failed buyer confirmation, as Delivered to support@grandmastertcg.co.uk. Each of the seven workflow messages used the order and parcel references, the reply address support@grandmastertcg.co.uk, the amounts above, and the company footer for GRANDMASTERTCG LTD, company 17621175, 66 Paul Street. A sending-only key cannot read the provider’s event log. That request returned 401, so delivery was read from the Resend email list.

Posting the same buyer message again with the same idempotency key returned HTTP 200 and the same provider id. It did not create another send. Retrying the failed buyer confirmation was accepted. That retry belonged to a different synthetic order, so it was not a second copy of the delivered order. After the failure and after the successful send, the local payment fields were unchanged. A missed or failed email does not undo a payment, a stock change, a tracking number, a refund, or a transfer.

The temporary key was deleted in the Resend dashboard. The local file that held it was removed. No production key was deleted. The synthetic local orders were removed. This pass does not authorise a commercial launch, and it does not change production mail settings.

### Advisers

Fixed-fee briefing notes and quotation emails are in `docs/adviser/`. They ask a solicitor about private and business sellers, company identification, cancellation and refunds, holding customer payments, financial-services regulation, chargebacks, unrecovered processing fees, seller debt, payout limits, buyer protection, catalogue rights, and the Online Safety Act. They ask an accountant about VAT, Corporation Tax, seller funds, fees, refunds, disputes, platform reporting, connected-account charges, reserves, profitability, and unpaid seller debt. The emails ask for a quotation. They do not hire anyone.

### Data protection

The ICO fee pages read on 16 December 2026 put a marketplace outside the narrow exemptions the ICO lists. The official self-assessment was then completed in the browser and was not submitted as a registration or a payment. The answers were: not a public authority; currently using personal information for commercial reasons, with £0 of production takings; not a qualifying not-for-profit; using personal information; using it electronically; deciding how it is used; not providing the listed legal, financial, health, education, childcare, or property services; processing for a listed reason because the shop shares a buyer’s delivery details with the seller of that parcel; ten or fewer staff, counting directors, without a named headcount; not a charity; no earlier registration. The form did not ask for turnover on that path. It stated that the fee is tier 1, £52, or £47 if direct debit is used. Pay now was not clicked. An adviser still has to confirm that reading. The “currently trading” answer follows the ICO’s wording for commercial use of personal information. It is not a statement that trade has started for Corporation Tax. The privacy notice already covers accounts, orders, messages, a six-year order retention, and a support address for access requests. It does not name the one-month response period, and it does not name images.carduploader.com, which hosts accepted seller photographs. No advertising cookie was found. The sign-in session, theme, and basket are browser storage. An adviser still has to say whether a banner is required. No legal wording was changed. The assessment is `docs/adviser/data-protection-assessment.md`.

### Cash and the software limit

Company cash and the £200 software exposure budget are different. The software budget, the £150 warning, the £180 review line, the £50 new-seller limit, and the £5 minimum were not switched on.

| Cash set aside | Measured sandbox exposure of £468.52 | Room beside the current £200 software budget |
| --- | --- | --- |
| £200 | Short by £268.52 | None |
| £500 | Covered, with £31.48 left | £300 |
| £1,000 | Covered | £800 |
| £2,000 | Covered | £1,800 |
| £5,000 | Covered | £4,800 |

One published card fee on a £12.90 refund is 39p. The measured test fees kept by Stripe were 32p and 86p. One measured dispute fee is £20. One dispute fee plus one failed £50 reversal is £70. Three dispute fees plus three failed £50 reversals are £210, which is £10 above the software budget. The narrow monthly model, excluding Connect fees, payout fees, Radar, VAT, and unrecovered dispute fees, crosses zero at £480 of card sales. At £10,000 of card sales it shows £317.72, or £277.72 if the dispute fees stay with the company. Those are illustrations.

£1,000 of company cash is the figure proposed for discussion with the accountant. It has not been set aside. The software limit stays £200, unchanged and switched off, until the adviser agrees a change. £200 of cash is not a launch reserve. £500 covers the measured sandbox pattern but leaves too little for hosting and another dispute fee.

### Database

The local database is 14 MB, with 22 orders, 12 products, 5 accounts, and 8 stored files totalling 560 bytes. A full dump was restored into an empty local database named `gmprepcheck`. The same counts came back. A probe row written only in the restored database did not appear in the source. Three restore errors were Supabase internals and the vault secrets table. The shop tables and the account count were restored. Production was not dumped and was not restored.

Production was last measured at 27.82 MB on 9 December 2026, inside the free plan’s 500 MB database allowance. It was not measured again, because this preparation does not run production SQL. The free plan still pauses after a week of low activity and has no scheduled backups. Supabase’s pricing page, read the same day, lists Pro from $25 a month, a $10 compute credit covering one Micro instance, 8 GB of disk, 250 GB of egress, and daily backups kept for 7 days. Point-in-time recovery is listed at $100 a month for 7 days. At the existing £0.80 assumption, $25 is £20 and the Vercel Pro cycle of $20 is £16. Neither figure includes VAT or an overage. No plan was bought.

Seller photographs that pass the shop’s check are served from images.carduploader.com. A database restore brings back their addresses. It does not bring back those files. The card-photos bucket has to be copied separately if it holds pictures. The recurring plan, including the free-plan and Pro comparison, is `docs/adviser/backup-plan.md`. It is written and it is not running. No production dump was taken.

### Launch plan

The plan is `docs/adviser/launch-plan.md`. Order email is complete. The weekly backup that follows was not yet running when the paragraph below was written. The remaining essential blockers are only those in `docs/adviser/launch-checklist.md`. Financial controls stay switched off until a separate approval, and that approval is not one of those blockers.

Commercial launch is not approved.

## Order email complete, and the recovery checklist, 16 December 2026

Order email is complete. Resend delivered the synthetic buyer confirmation, seller notice, tracking link, delivery note, both refund notes, and the payout note to support@grandmastertcg.co.uk, plus the retry of a separate failed confirmation. The idempotent replay returned the same provider id. A missing key left the payment fields unchanged. The temporary sending key was deleted. production-auth and production-orders remain. Earlier rows in this file that say order email was not verified describe the position before this pass.

The production backup and disaster-recovery procedure is `docs/adviser/backup-plan.md`. It covers an encrypted off-site copy, restore testing into an empty database, the card-photos bucket, photographs on images.carduploader.com, and recovery of the Vercel configuration by name. No production dump was taken. Supabase Pro was not bought. Once live trading begins, the same procedure requires a daily encrypted copy, because Stripe will not rebuild the shop’s orders and stock. That daily copy is not running.

The remaining essential blockers are the solicitor’s advice, the accountant’s advice including the £1,000 cash proposal, confirmation of the £52 self-assessment, a recovery copy that is actually being taken, and a separate launch approval. The checklist is `docs/adviser/launch-checklist.md`. Risk controls and the £5 minimum stay off. Commission, postage, refunds, payouts, the separate-charge-then-transfer path, and catalogue imports were not changed. Nothing was deployed, paid, or purchased.

## Production backup running, 16 December 2026

A read-only production copy was authorised and taken. Production records were not modified. The copy was encrypted before it was placed in the existing OneDrive folder. The encrypted database file is 1,334,822 bytes. OneDrive is managing the file and shows it as available on this device. No quota error was reported, and no extra OneDrive storage was bought. Supabase Pro, at the published $25 a month, and point-in-time recovery, at $100 a month, were not bought.

The encrypted file was decrypted and restored into a new local database only. These counts matched production, and the local database was then removed: 44 listings, 5 accounts, 11,957 catalogue cards, 221 catalogue sets, 44 catalogue reviews, 0 orders, 0 order items, 0 shipments, 1 seller payout account, 0 Stripe events, 0 seller-debt events, and 0 seller-recovery rows. The shop settings still read as risk controls off, the minimum order off, and the software budget £200. Vault secrets were not included. The local Postgres does not have Supabase’s hosted roles, and the restore reported those role errors. The shop counts still matched.

Supabase storage has 2 buckets and 0 files. A separate encrypted note records that. There were no storage files to copy. Seller photographs on images.carduploader.com are not in the backup. A restore brings back their addresses and does not bring back the files.

The weekly task is Ready and runs on Sunday at 03:10, or at the next sign-in if the computer was off. Each run checks the restore and keeps four weekly files. A failure writes an alert on this PC. The daily task is Disabled. It is prepared for 03:40 and 14-day retention, and it is not running. Both tasks run only while the owner is signed in on this PC.

The encryption key and the database password are on this PC, outside OneDrive and outside Git. The owner confirmed that a copy of the key was saved outside OneDrive. Commercial launch is not approved. The remaining blockers are the solicitor, the accountant, confirmation of the £52 self-assessment, and launch approval.

## Backup failure check, 16 December 2026

The weekly task’s last result is 267011, which is Windows code 0x41303, “the task has not yet run.” Task Scheduler history is switched off, so there is no run event. The task is Ready for 20 December 2026 at 03:10. The daily task remains Disabled. Neither task was started during this check.

The backup log’s earlier failure lines were setup errors: an invalid local database name, a read-only password file, and a restore check that treated missing Supabase roles as a failed backup. Those attempts did not leave an encrypted file. The following attempt wrote the encrypted file that is still in OneDrive.

That file was decrypted and restored again into a new local database. The read-only production connection succeeded, and the live counts matched the restored counts: 44 listings, 5 accounts, 11,957 catalogue cards, 0 orders, 0 shipments, 1 seller payout account, 0 Stripe events, and 0 storage files. `pg_restore` exited 1 and ignored 138 errors. 131 were missing hosted roles, including `supabase_auth_admin`, `supabase_storage_admin`, `supabase_admin`, `supabase_realtime_admin`, `dashboard_user`, and `pgbouncer`. The other 7 said the `supabase_vault` extension and the `vault` schema are not on this PC. No shop-data copy failed. The local test database was removed. The encrypted files were not deleted, and production was not modified.

The backup script now records `RESULT=BACKUP_OK` when the counts match, and it keeps those role and vault messages as warnings. A connection failure, an encryption failure, a count mismatch, or any other restore error still fails the task. A successful run no longer re-registers the scheduled task, because re-registering resets the last result to 267011.

The 267011 result in this section is the reading from before the weekly task was run by hand on 16 December 2026. That later run finished with result 0.

## Sealed products, local database only, 16 December 2026

The sealed-product migration was applied only to the local shop database on this PC. Production was not changed. No Stripe payment, refund, transfer, or payout was created. Commission stays 3.5% with a £150 cap. The payout review point stays £500. The listing ceiling stays £2,500. Risk controls and the £5 minimum stay off.

The first draft of the condition check would have rejected a graded label such as “PSA 10”. The migration now allows the grading companies and grades the listing form already saves, including an optional Pokémon note, and it leaves an existing check alone when a stored condition matches neither the card list nor those graded labels. A raw card at £2.90 remains a large letter.

Synthetic products, all named so they could be recognised and removed, were used for the local checks. Seller submission, a second waiting submission, administrator approval, rejection, merging, barcode reuse, and a correction that would copy another approved product were checked. Two sellers were attached to one approved product. Anonymous and signed-in database roles could not insert or change the sealed catalogue or a listing price. Stock for one copy could be taken by only one of two purchases at the same time, and that copy was put back. An unpaid order did not reduce stock, and removing that unpaid order left the stock unchanged. A refund call with no card payment was refused. A seller could change the price and stock of their own sealed listing and could add tracking to an isolated local order. Another seller could not.

One seller’s basket of a near-mint single, a PSA 10 slab, and a sealed box was priced as one small parcel at £3.75, not as a large letter. Two sellers were priced as two parcels at £7.50. Two boxes stayed at the small-parcel price. Three boxes moved to the £5.70 medium price. Combined weight above 2kg used the £7.55 price. A sealed product over £75 used Special Delivery at £11.35. A package over 10kg was refused rather than priced. The order record for two boxes plus one card stored £5.70 of postage, which is £30.79 of seller proceeds after the 91p commission on £26 of goods.

Search, the Pokémon and booster-box filters, and lowest-price sorting returned both sellers while the synthetic rows existed. The product page included the name and the locally stored photograph. The sealed index title and canonical address were present. The local sitemap included `/sealed` and the approved product and did not include account or admin pages. A retired duplicate returned 404. On a 390-pixel-wide screen the sealed index did not overflow and the bottom navigation used six columns. At 1280 pixels the heading stayed inside the page. The synthetic catalogue rows, listings, submissions, users, and photograph were then removed. The 12 listings and 22 orders already in the local shop remained.

The migration was applied to a disposable local database and the rollback removed the sealed tables there. The local shop database still has the sealed tables and no synthetic products. The existing card, graded, and sports lane checks still behave as before: a near-mint card is a single, a PSA 10 matches the graded lane, a football card matches the sports lane, and a sealed box does not enter those lanes.

No official manufacturer or distributor publishes a sealed-product catalogue that this shop is licensed to copy. The Pokémon Center terms allow personal, non-commercial use and require written consent before commercial copying. No fee for that consent is published. Wizards of the Coast’s fan-content policy allows free, non-commercial fan use and does not licence a commercial product database. Konami’s Yu-Gi-Oh! terms prohibit commercial use, systematic downloading, and scraping without written consent. Bandai’s One Piece card site says images, text, and data may not be reproduced without permission. No published fee was found for any of those consents. CardDex, Cardmarket, TCGplayer, and Scryfall are not those manufacturers. CardDex’s own prices are $0 with attribution, €9 or $10 a month, and €49 or $55 a month. Its terms say it is not approved by The Pokémon Company, and its Cardmarket photographs may not be copied into another store. None of those sources were imported or purchased.

Passed: the local workflow, permission, postage, basket, stock, search, photograph, SEO, sitemap, rollback, and existing card-lane checks above, plus the automated check suite and the sealed unit checks. TypeScript reports four existing errors in the untracked direct-charge study script. The shop build completed after that untracked script was held out of the compile and then put back. It was not changed.

Failed: none in the completed run.

Not verified: a Stripe checkout session, a paid webhook, a card refund, and a payout. The seller’s order page was not opened because that page schedules payout settlement. Stock after a Stripe refund was not tested, because that refund is sent through Stripe. A seller whose payouts are already confirmed was not taken through the listing form; the form correctly refused a seller with no payout account, and the listing row was then saved with the shop’s database role.

## Sealed product integration checks, 16 December 2026

These checks used the local shop database and the Stripe sandbox. Production was not changed. No live charge was created. Commission stays 3.5% with a £150 cap. The payout review point stays £500. The listing ceiling stays £2,500. Risk controls and the £5 minimum stay off. Catalogue imports and payout timing were left as they are.

The experimental direct-charge study script now has local types, so the application type check no longer reports the four errors in that file. The study was kept, puppeteer-core was not installed, and the study remains separate from checkout.

A mixed basket of a near-mint single at £2, a PSA 10 slab at £8, and a sealed box at £12 from one seller, plus a sealed box at £15 from a second seller, was saved as two parcels. Commission was 130 pence, which is 3.5% of the £37 of goods. Proceeds were £24.98 for the first seller and £18.22 for the second, including £3.75 postage on each parcel. The £44.50 sandbox payment succeeded with livemode false. A £2 partial refund succeeded, and the remainder was refunded. The declined test card did not succeed. An unpaid sandbox checkout was expired. Every synthetic sandbox charge inspected afterwards was fully refunded.

Stock stayed unchanged until the payment succeeded, and then one sealed copy was taken. After the refund that copy was still off the shelf. Cancelled and declined payments do not take stock. A refund sends the card money back and does not relist the item. That refund behaviour was left unchanged.

A signed `checkout.session.expired` webhook was accepted by the local app. The same event a second time was ignored, and the stored claim also refused a second processor. A paid checkout webhook was not posted into the app, because completing it would retrieve the session with the app secret, and that secret is not a test key. The payment itself was made and refunded through the sandbox CLI.

A sandbox connected account with payouts enabled was linked to the synthetic seller. The listing form was not called, because that form asks Stripe through the app secret. The listing row was saved directly. The seller order list included the order, and tracking was saved from that order route. Stripe refused the separate transfer of the calculated £24.98 because this sandbox account does not accept that transfer call. The amount offered was the calculated proceeds. The payment architecture was not changed, and no transfer was left open.

A sealed box measured at exactly 160mm deep and 2kg is charged £3.75. Adding 5mm and 50g of outer packaging moves the same box to £7.55. Sealed-only parcels do not add an outer mailer or void fill, so postage can be undercharged when the stored size is the product rather than the posted parcel. Two flat items that cannot be stacked can also be cheaper than placing them side by side. Two 1.2kg boxes of low value are charged £7.55. Goods of £900 use Special Delivery at £14.35, with cover up to £1,000. The existing cover steps stop at the £2,500 listing ceiling. There is no separate sealed compensation table. The price table was not changed.

The existing seller-limit calculation includes a sealed product’s price in the same card total as a single. With the proposed schedule treated as on, an £80 sealed order is refused for a new seller whose open-card limit is £50, and a £40 order is allowed. Postage is outside that card limit. The stored risk-control switch was read as off before and after the checks and was not turned on, so checkout does not reserve that exposure yet. There is no separate sealed exposure cap. The £2,500 listing ceiling and the £500 payout review still apply.

`docs/sealed-catalogue-template.csv` is a manual template for sealed catalogue rows. It contains one clearly synthetic example. No catalogue was scraped or purchased, and no external product data was imported.

The synthetic rows were removed. The local database then had 0 synthetic products, 0 synthetic catalogue rows, and 0 synthetic users. Risk controls and the minimum order remained off.

Passed: the sandbox payment, the partial and full refunds, the declined card, the cancelled checkout, the stock timing, the signed duplicate webhook, the proceeds calculation, the seller order list, and tracking. The automated suite passed, including the seller-debt and risk concurrency checks. TypeScript completed with no errors. The production build completed with 58 pages, including the sealed pages. It was not deployed. The payment simulations inside the suite remain simulations.

Failed: none in the completed run.

Not verified: the seller listing form’s own Stripe account check, and delivery of a paid checkout webhook into the app.

Outstanding limitations: sealed postage can undercharge when the catalogue size is the product box rather than the posted parcel; a refund does not put the copy back on the shelf; this sandbox account cannot receive the separate transfer; risk controls remain off, so the seller limit is calculated but not applied at checkout. Commercial launch is not approved.

## Sealed marketplace corrections, 16 December 2026

These corrections are local only. Production was not changed. Commission stays 3.5% with a £150 cap. The payment system stays a charge followed by a separate transfer. The postage price table was not changed. Risk controls and the £5 minimum stay off. Nothing was purchased, and this was not deployed or committed.

Royal Mail's own pages were read on 16 December 2026. Tracked 48 online is Large Letter £2.90, up to 1kg and 353×250×25 mm; Small Parcel £3.75, up to 2kg and 450×350×160 mm; Medium Parcel £5.70 up to 2kg and £7.55 up to 10kg. A 20kg Medium Parcel is £12.25 online. Tracked compensation is £75 or the item value, whichever is lower. The Post Office prices on that page match the shop's stored counter prices, including Large Letter £3.45 and Small Parcel £4.70. Special Delivery Guaranteed by 1pm counter prices also match the shop: £10.35 to 100g, £11.35 to 500g, £12.45 to 1kg, £16.55 to 2kg, and £23.95 to 10kg, with £750 cover. The online prices are 50 pence lower. Extra cover to £1,000 adds £3 and extra cover to £2,500 adds £10, which matches the shop. Royal Mail's maximum extra cover is £2,500. A 20kg Special Delivery price exists and was not added. The shop still has no price above 10kg or above 610×460×460 mm, so those parcels are refused. No new production price was introduced, and the cheaper online Special Delivery prices were not adopted.

Sealed postage now includes protective packaging. A mailer adds 3mm on every side and 35g. More than one unit also gets an outer carton and void fill, adding 4mm on every side and 55g. Units that can be stacked are stacked on the smallest side. Units that cannot be stacked sit side by side. A seller can store a packed length, width, height, and weight. That measurement is used only when every side and the weight are at least the product, and the quote uses the larger of the calculated protected size and the seller's measurement. If the result fits no priced band, weighs more than 10kg, or the goods are worth more than £2,500, the parcel is refused and checkout does not reserve it.

The checked quotes use the existing prices. One raw card stays £2.90. A pack that remains inside the large-letter limit after the mailer stays £2.90. A box deeper than 25mm stays the £3.75 small parcel. Two 200×200×80mm boxes of 500g each are now the £5.70 medium parcel, because the mailer and outer carton make them 174mm deep and 1,090g. A box that already fills 160mm and 2kg becomes the £7.55 medium parcel after the mailer. Two items that cannot be stacked are refused when side by side they exceed 460mm. Goods of £3,000 are refused. A seller measurement smaller than the product does not lower the postage. A larger verified parcel uses the larger existing band. A 1.5kg parcel worth more than £75 now uses the existing £16.55 Special Delivery price, rather than the 500g price. The packed-size columns were applied to the local database only.

An isolated local app was started with the Stripe CLI sandbox credential. That credential is not the application secret and is not a live key. A balance read returned livemode false. A direct sandbox card payment succeeded and was refunded. A hosted Checkout Session for the mixed basket stayed unpaid, because the card fields are inside Stripe frames and confirming the payment page returned an error. A signed checkout.session.completed event was then posted to the local application. The application retrieved the session, refused it because the payment was not complete, and left the sealed stock at 2. The temporary sandbox credential and the checkout address were deleted afterwards.

The earlier £24.98 and £18.22 are the proceeds before Stripe's processing fee. Together they are £43.20, which is the £44.50 payment minus the 130 pence commission. The actual fee is read once from the charge when the payment completes, stored only while the fee column is empty, and split across the sellers. A second pass deducts nothing. A unit check applied a 150 pence fee to those two proceeds, deducted 150 pence once, and deducted nothing on the second pass. That deduction was not observed on a paid application order, because this checkout did not become paid.

The refused transfer was checked with a succeeded sandbox charge. The destination had payouts enabled and listed the transfers capability as active. Stripe still refused the transfer, because those sandbox destinations are Accounts v2 accounts and the shop's transfer call is the existing version 1 call. The charge was refunded. No transfer was left open. The payment architecture was not changed.

A refund still does not put the copy back on sale. Stock is restored only when taking stock fails part way, or when an offer cannot be marked. The earlier sandbox refund already left the copy off the shelf, and that behaviour was kept.

Recovered money is counted once. The unit check recovered £5.00 from £24.98 of proceeds that already included an 80 pence card fee, with the dispute fee already recorded. The remaining exposure was £20.78, which is the unrecovered proceeds plus the card fee. The reserve overlap equalled the unrecovered proceeds and was not added again. The seller-debt and risk concurrency checks passed. Risk controls and the minimum order were read as off afterwards and were not switched on.

An administrator can paste a CSV of sealed products that have been checked independently, preview it, and import only the ready rows. The preview marks each row ready, duplicate, invalid, or skipped. A duplicate matches the identity or the barcode against an approved product or an earlier row in the same file. A web address is rejected as a photograph, and no photograph is downloaded. The template's instruction row and its synthetic example are skipped. No catalogue was scraped or purchased. The preview function accepted one local row and rejected a copied photograph address. The signed-in administrator page was then opened locally. A preview of one valid row and one photograph address reported 1 ready, 0 duplicates, and 1 invalid, and the invalid row said not to paste a photograph address. Nothing was imported. The seller form showed the packed length, width, height, and weight fields, and the cannot-stack box could be ticked. No listing was saved, because the local catalogue has no approved sealed product to list.

Passed: the packaging and refusal quotes, the once-only fee split, the once-only exposure calculation, the catalogue preview, the application's refusal of the unpaid session, and the sandbox balance and refunded direct card payment. The automated suite passed, including the seller-debt and risk concurrency checks. TypeScript completed with no errors. The production build completed with 58 pages. The synthetic rows from the isolated app were removed: 0 synthetic products, 0 synthetic catalogue rows, and 0 synthetic users.

Failed: none in the completed checks. The unpaid checkout is the correct refusal, not a shop failure.

Not verified: a paid checkout webhook accepted by the application; the actual card fee deducted on that paid order; a successful seller transfer; refund reconciliation through the application's refund route on a paid order; and saving a listing with a verified packed size, because the local catalogue has no approved sealed product. Commercial launch is not approved.

## Sandbox transfer and paid checkout, 17 December 2026

This check was local. Production was not changed. Commission, postage prices, payout schedules, risk controls, and the separate-charge transfer call were left as they are. Nothing was purchased or deployed.

One transfer of 1 pence was sent to a sandbox destination that does not have the recipient configuration. Stripe returned `invalid_request_error` with code `insufficient_capabilities_for_transfer`: "Your destination account needs to have at least one of the following capabilities enabled: transfers, crypto_transfers, or legacy_payments. Or, if you use the /v2/core/accounts API, your destination account needs to have the configurations.recipient.capabilities.stripe_balance.stripe_transfers capability enabled." No further transfer was sent to a destination in that state.

Stripe's current Connect testing guide and the separate-charges guide say an Accounts v2 account can receive a v1 transfer when `configuration.recipient.capabilities.stripe_balance.stripe_transfers.status` is `active`. A transfer that names the charge as `source_transaction` can be created before that charge is in the available balance. The shop already requests that recipient capability when it creates a seller account, and its transfer call already sends `source_transaction`. The v1 transfer endpoint was not replaced.

Two sandbox recipients have that capability active. Both have payouts enabled, fees collected by the application, and losses collected by the application. Their country is GB and their currency is gbp. The platform is also GB and gbp. Before this payment its available balance was -£47.59 and its pending balance was -£42.98. The Accounts v2 read used version `2026-11-18.preview`. The transfer itself used Stripe Node 17.7.0, whose API version is `2025-02-24.acacia`.

A sealed listing was saved through the local seller route. The catalogue product is 140 × 90 × 40 mm and 80 g. The seller entered a packed size of 180 × 120 × 60 mm and 160 g. The listing stored those measurements and the existing small-parcel price. The local checkout route created the Checkout Session. It was paid in test mode with a sandbox card, including the billing address and UK shipping address the session collects. A signed `checkout.session.completed` webhook was accepted by the local application, and the same signed event a second time was ignored. The order became paid and one copy was taken, leaving stock at 1.

The card charge was £7.75. Stripe's balance transaction reports a fee of 44 pence. Immediately after the webhook that fee was not yet stored, and the proceeds were still £7.61, which is the £4.00 of goods plus £3.75 postage minus the 14 pence commission. The payout then ran under the existing rule, one hour after receipt. It read the 44 pence fee and deducted it once, leaving proceeds of £7.17. The transfer was £7.17, in test mode, and it was tied to the checkout charge. The application's refund returned £7.75 to the card, reversed the £7.17 transfer, and left the copy off sale. The charge is fully refunded. The available balance stayed -£47.59. The pending balance is now -£43.42, which is 44 pence more negative and matches that fee.

Both capable recipients were already linked to local test users. One link was used for this payout and then restored. The local shop again has those two payout links. Risk controls and the minimum order stayed off. The synthetic listing, catalogue row, order, and photograph were removed.

Passed: the packed-size listing, the paid sandbox checkout, the signed webhook and its duplicate, the stock movement, the single fee deduction at payout, the separate-charge transfer, the refund reconciliation, and restoration of the local payout link.

Failed: none in the shop. The fee is not written in the same instant as the webhook when Stripe has not yet returned the balance transaction. The payout reads it once.

Not deployed. Commercial launch is not approved.

## Sealed catalogue deployment, 17 December 2026

The sealed catalogue was published for administrator preparation and public browsing. Public sealed selling and purchasing stay closed. This does not approve commercial trading.

Before the release, the weekly backup script took a fresh encrypted production copy, `grandmastertcg-20261217-130322.dump.enc`, 1,334,886 bytes, in the OneDrive weekly folder. It restored that file into a throwaway local database. The restored counts matched production: 44 products, 0 orders, 0 order items, 0 shipments, 1 payout account, 11,957 catalogue cards, 221 catalogue sets, 44 catalogue reviews, 0 Stripe events, 0 seller-debt events, 0 seller-recovery rows, 5 accounts, 0 storage objects and 2 storage buckets. Shop settings remained risk controls off, minimum order off, and the software risk budget at 20,000 pence. `pg_restore` exited 1 because the local server does not have the hosted Supabase roles; that was the known warning, 140 lines, and the counts still matched. The throwaway database was then dropped. OneDrive denies deletion of older files, so the script kept the older weekly copies and still recorded `RESULT=BACKUP_OK`. The daily backup task stays disabled.

The sealed tables, the packed-size columns and the condition check that allows Factory sealed and Packaging damaged were already present on production. Both sealed tables were empty. No listing pointed at a sealed product. All 44 existing products were Near Mint (NM). The migration files were reviewed and were not run again, because running them again would rebuild constraints without changing those records.

Selling and buying are closed by the code constant `SEALED_TRADING_OPEN`, which is false. Checkout, offer submission, offer acceptance, sealed listing creation, sealed listing edits, batch updates of a sealed row, and inventory price, stock and resume actions refuse a sealed product before any payment is created. Pausing a sealed listing is still allowed. The public catalogue pages and the administrator preparation page stay available. A seller can propose a catalogue entry. The seller page does not offer the sale form. Card listings, the 3.5% commission, the £150 cap, postage prices, payout timing, Stripe settings, the catalogue import schedule and the backup schedule were not changed.

Checks before the push: `sealed-check` passed, including the assertion that trading is closed; `tsc --noEmit` was clean; `run-checks.ps1` reported `ALL_CHECKS_PASSED`; `next build` exited 0 and included `/sealed` and `/sealed/[slug]`.

The release commit is `9a0b4ba`. It is on `main`. Vercel production deployment `dpl_4nXtCenqoqQaLThd6EgfMSgadf6n` is Ready at https://grandmaster-fm0gqdcf7-grandtcg.vercel.app and is aliased to https://grandmastertcg.co.uk. On desktop and on a 390 pixel phone viewport, `/sealed` loads with search and filters and says no approved product matches. It has no purchase control. The homepage still shows 44 cards and 44 listings, the 3.5% commission capped at £150, and add-to-basket controls on those cards. The phone homepage uses the collapsed menu. The signed-in seller page says listing for sale is closed and does not show the sale form. The signed-in administrator page shows the sealed catalogue tools, with no products and nothing imported. No live payment was created.

Rollback of the application is `git revert 9a0b4ba` and a push, or a deployment of parent `3dfa0ee`. Do not restore the backup over production. Do not run `supabase/sealed-products-rollback.sql` unless a separate approval asks for the empty sealed tables to be removed. The extra columns can stay. Opening public sealed selling requires a separate approval and a code change to `SEALED_TRADING_OPEN`. Commercial trading is not approved.

## Commercial preparation, 17 December 2026

This pass did not change Stripe, commission, postage, payouts, risk controls, the catalogue schedule, or production records. It was not deployed. The weekly backup and the approved English import were left running.

The English import is scheduled and not paused. Its last attempt was 17 December 2026 at 13:30 UTC. It is stuck on `jumbo`: the provider says 160 cards and the public list contained 0. The importer does not mark that set complete, so the other unfinished sets do not start. 79 of 206 selected English sets are complete. 127 remain, with a stated 14,638 cards still to read. 11,957 English cards are stored, all in the completed sets. There are 0 `source_id` duplicates and 0 retired cards. The database is 26 MB, of which `catalogue_cards` is 12 MB. Storage objects are 0 across 2 buckets. The last completed set was HGSS Black Star Promos at 04:00 UTC on 15 December 2026.

All 44 pending reviews were compared with the stored English catalogue. Each listing’s name, collector number, set and rarity match one card. Each of those cards is stored as a normal printing and as Reverse Holofoil, and the listing does not record the finish. No review was approved, dismissed, or linked. Prices, stock and photographs were not changed. The detail is in `docs/catalogue/catalogue-review-2026-12-17.md`.

Eleven Pokémon sealed identities were copied from official United States product pages into `docs/catalogue/sealed-identity-proposed.csv`, with the page and the date on every row. Barcode, size, weight, price and photograph were left empty because the pages did not give them. A local preview marked all 11 rows invalid, so the file cannot be imported as it stands. One Piece, Magic, Yu-Gi-Oh!, Lorcana, tins, decks and sealed cases were not given rows, because a matching official contents list was not retrieved. Scryfall remains off. No other game import was started. The approval list is `docs/catalogue/proposed-imports.md`.

Local commercial drafts, not sent and not adopted, are in `docs/commercial/`: the launch note, shop and collector messages, social drafts, marketplace notes, the Mangopay, Adyen and Lemonway comparison, and the 3.5, 4, 5 and 6 per cent illustrations. The solicitor and accountant briefings now say the sealed pages are live with selling closed, and they ask for singles, graded cards, sports cards and sealed products to be covered. The launch checklist separates finished work from Stripe, the solicitor, the accountant, the data-protection fee, and the owner’s approvals. No adviser was instructed and no fee was paid.

## Jumbo deferral and the following import runs, 17 December 2026

The owner approved a temporary deferral of Jumbo cards only. One production row was updated: English `jumbo`, selected, not previously skipped, `synced_at` null, `next_index` 0 and `card_count` 160. `skipped` is now true. `synced_at` is still null, so the set is not recorded as imported. No card was deleted. No other set was changed. The reason is that https://api.tcgdex.net/v2/en/sets/jumbo said the set had 160 cards and returned a list of 0. The importer’s next successful run clears `last_error`, so that sentence is kept here. To retry Jumbo, set `skipped` back to false on that row only. The English set-selection script would also select it again and should not be run while this deferral stands.

The schedule, request limit and storage ceiling were not changed. Risk controls stayed off, the minimum order stayed off, and the software budget stayed 20,000 pence. Commission, Stripe and payouts were not changed. The 44 reviews stayed pending, with no finish chosen.

The 13:45 UTC run was read at 13:46. It had reached Legendary Collection, 8 of 110 cards, and stored printings had risen from 11,957 to 11,976. At 14:17 UTC the latest run was 14:16. Legendary Collection was at 32 of 110, stored printings were 12,024, and there were 0 duplicate `source_id` values. Completed sets remained 79. Sets still queued, apart from Jumbo, remained 126. The database was 26.0 MB, the card table 12.3 MB, and storage objects remained 0. The 24 cards read between the two readings match two scheduled runs. Jumbo was still deferred and incomplete.

The 44-review page is `docs/catalogue/pending-review-list.html`. It shows each listing photograph, the card name, the collector number, the set, and the two options, normal and Reverse Holofoil. It does not choose one.

The eleven sealed drafts were checked against the official UK pages and remain drafts. The live sealed table still requires measurements, and the importer still requires an authorised photograph, so an identity can be prepared in the draft file without a seller photograph or a packed size, and it still cannot be imported. The 30th Celebration Elite Trainer Box date was left blank because the UK product page says September 2026 and does not give the day. Details are in `docs/catalogue/sealed-identity-and-uk.md`.

Magic, Yu-Gi-Oh!, One Piece and Lorcana were not imported. Scryfall’s current API terms still forbid paywalling the data, and Konami, Bandai and Ravensburger have not given this shop permission to store their catalogues. The notes are in `docs/catalogue/other-games-sources.md`. No feed was purchased. Sealed sales stay closed. Commercial launch is not approved. These audit notes were not deployed.

## Launch papers, 17 December 2026

All 44 listing photographs were inspected. A straight-on picture does not show reverse holofoil reliably, and the circle or diamond is the rarity symbol. No finish was recorded. The reviews stay pending. The result is `docs/catalogue/finish-review-2026-12-17.md`.

Three further UK sealed identities were added to the draft file: the Delta Reign booster bundle, the 30th Celebration booster bundle, and the 30th Celebration Pokémon Center Elite Trainer Box. The file now has 14 rows. A local preview marked all 14 invalid. Size, weight, barcode and photograph remain blank. The measurement list is `docs/catalogue/sealed-measurement-checklist.md`. Nothing was published.

At 14:32 UTC the import’s latest run was 14:31 UTC. Jumbo was still deferred, with no completion time. Legendary Collection had reached 40 of 110 cards. Stored printings were 12,040, with no duplicate identity and no import error. 79 sets were complete and 126 remained queued. The database was 26.0 MB and storage objects were 0. Commission, Stripe, postage, payouts, risk controls and sealed sales were not changed.

The solicitor and accountant quotation emails now describe the live sealed pages, with selling closed, and ask about singles, graded cards and sports cards. They were not sent. Seller notes are ready to address and were not sent. The ICO items for review are in `docs/adviser/ico-outstanding.md`. The fee was not paid. Proposed risk limits are in `docs/commercial/risk-limits-proposal.md` and are not in force. The single checklist is `docs/adviser/launch-checklist.md`. These notes were not deployed.

## Seller support centre, 17 December 2026

The transactions desk already shows payments, parcels, refund requests, webhook events, email delivery, finance totals, seller debt and the Stripe balance. Moderation already covers message and review reports, and it can restrict messaging. Those desks stay as they are.

`/admin/support` is a seller support record. An administrator can search by username, email, seller ID or Stripe account ID. The record shows registration, email verification, the latest sign-in, seller type, selling status, Stripe onboarding, transfer and payout checks, listing and stock totals, parcels, tracking, refunds, purchases on that email, debt, unsent payouts, exposure, debt events, failed email deliveries, internal notes and an audit trail. Search results mask the email. The opened record shows the email. A street address is recorded only as present or absent. Bank details, card numbers, passwords and tokens stay off the record. Stripe is read. The page leaves verification as Stripe set it, and it does not sign in as the seller.

Password recovery and a verification resend go through the sign-in service after a confirmation phrase, and each is limited to three messages an hour. The link stays on that message. Restricting selling or suspending the account pauses live listings and blocks new listings, offers and checkout. Existing parcels can still be posted and refunded, and a buyer can still write to the seller. Suspension does not hold a payout that the existing Stripe, debt, wait and £500 rules would already send. Restoring selling leaves existing listings paused and leaves Stripe verification, seller debt and those payout rules unchanged. A missing support table leaves the existing listing and payout rules in place.

Every support request checks the bearer session with the sign-in service and then checks `admin_users`. A visitor who is not signed in, and a token the sign-in service rejects, both receive “Administrator access required.” A sensitive change also requires the exact confirmation phrase on the server. An administrator cannot change their own account from this page, apart from a note.

The migration ran once on production on 17 December 2026. The encrypted backup taken first is `grandmastertcg-20261217-151516.dump.enc`, 1,351,862 bytes, in the weekly OneDrive folder. It was restored into an isolated local database, the shop counts matched, and that database was removed. It was not restored over production. Before and after the migration the shop had 44 listings, 0 orders, 0 order items, 0 shipments, 1 payout account, 0 debt events, 0 recovery rows, 44 catalogue reviews and 5 accounts. The price fingerprint was `f8a1aa509aa5ac0223bc3e1c82ac9aea`, stock `e47fb5877d7a494d99da5c33567e21a1`, photograph `5cac96fc9366ef1244c8111562792d51` and catalogue link `66d5e78d0297926672cb83e09bb35d01`. Risk controls stayed off, the £5 minimum stayed off, and the software budget stayed at £200. The catalogue import stayed unpaused and had no stored error. The catalogue held 12,072 cards at the backup and 12,104 immediately before the migration, because the import was still running. The migration left it at 12,104. The new tables were empty. Anonymous and ordinary signed-in roles cannot read them or run the lookup. The server role can. The production permission audit passed. No genuine account was suspended or restricted.

The release commit is `5382ee1`. Vercel deployment `dpl_6ursgmvfJTfSD1FrFB4Lt1BTRebV` is Ready and aliased to https://grandmastertcg.co.uk. `/admin/support` loads on a 1280 pixel desktop and on a 390 pixel phone, and both stay within the screen. A 320 pixel width also stays within the screen. An anonymous call, a rejected token, and a suspension request without a session were refused. Sealed sales stay closed: the public sealed page still says no approved product matches. Commercial trading is not approved. The automated check suite passed before the push. Commission, postage, Stripe, risk limits, payout schedules and the catalogue import were not changed. No service was purchased and no live payment was created.

Rollback of the application is `git revert 5382ee1` and a push, or a deployment of parent `78df0c6`. Do not restore the backup over production. `supabase/seller-support-rollback.sql` removes the three support tables and the lookup. Run it only with a separate approval. It does not change orders, stock, prices, payouts or Stripe.

## Administrator authenticator sign-in, 17 December 2026

Authenticator-app sign-in was already enabled on the hosted project. Phone sign-in stayed unavailable. The existing limit that ends a password-only session within 15 minutes after an authenticator has been confirmed was left as it was. No authenticator setting was saved or changed. Mandatory administrator sign-in was left off. Buyers and sellers can add an authenticator app, and it is not required for them.

The encrypted backup taken first is `grandmastertcg-20261217-154440.dump.enc`, 1,363,030 bytes, in the weekly OneDrive folder. It was restored into an isolated local database, the shop counts matched, and that database was removed. The restore reported the usual hosted-role and vault warnings. It was not restored over production. At the backup the catalogue held 12,136 cards. Immediately before `supabase/admin-mfa.sql` it held 12,168, because the import was still running. The migration left it at 12,168. Before and after, the shop had 44 listings, 0 orders, 0 order items, 0 shipments, 1 payout account, 0 debt events, 0 recovery rows, 44 catalogue reviews and 5 accounts. The price fingerprint was `78b04be1084eea40d3c9db9d6953cb95`, stock `6865fb8b7d2b651e9417c6142a8d8016`, photograph `07e8aa2fec60f999577c7a0b34ada600` and catalogue link `12122e813d0e0aca9899de3a54d26c33`. Risk controls stayed off, the £5 minimum stayed off, and the software budget stayed at £200. The catalogue import stayed unpaused and had no stored error. The new policy row is not enforced. Its step-up and audit tables are empty. The production permission audit passed. No authenticator secret, QR code or verification code was stored.

The release commit is `20f20e1`. Vercel deployment `dpl_EHGpv39LKjvheSfd5ky1EN31Xs2j` is Ready and aliased to https://grandmastertcg.co.uk. An anonymous support read, an anonymous suspension request, and an anonymous policy read were refused with “Administrator access required.” A catalogue import call and a payout call without the scheduler secret were refused with “Unauthorized.” and did not run. A Stripe webhook without a signature was refused as an invalid signature and did not change a payment. Sealed sales stay closed. Commercial trading is not approved. The existing administrator window was still open on seller support and was not signed out. Commission, postage, Stripe, risk limits and payout schedules were not changed.

The recovery procedure is `docs/security/admin-mfa-recovery.md`. The website has no bypass and no recovery code. If the authenticator is lost after enforcement, the owner removes that factor in the Supabase dashboard this project already uses, then enrols a new app. The website cannot switch enforcement off. Do not restore a backup over production to remove a factor.

Rollback of the application is `git revert 20f20e1` and a push, or a deployment of parent `0f44e05`. Do not restore the backup over production. `supabase/admin-mfa-rollback.sql` removes only the new confirmation tables and the consumption function. Run it only with a separate approval, and only after the application no longer calls them. It does not remove an authenticator factor and it does not change orders, stock, prices, payouts or Stripe.

## Mandatory administrator authenticator sign-in, 17 December 2026

The owner confirmed that authenticator sign-in works and that a separate private window can open the administrator dashboard. Mandatory administrator sign-in is on. It was switched on at 15:56 UTC through the website control, which accepts the change only after a fresh authenticator code. The policy audit records the action `enforce`. The application still has no control that switches it off, and no bypass was added.

There is one administrator account, and that account has a confirmed authenticator app. A password-only session is refused on administrator pages and administrator APIs. Buyers and sellers can still add an authenticator app, and the live account page still says it is optional for buying and selling.

After the switch, an anonymous policy read, an anonymous support read, and an anonymous support change were refused with “Administrator access required.” A catalogue import call and a payout call without the scheduler secret were refused with “Unauthorized.” and did not run. A Stripe webhook without a signature was refused as an invalid signature and did not change a payment. The catalogue import was still unpaused and had no stored error. The catalogue held 12,180 cards, up from 12,168 at the authenticator migration, so the import had continued. Orders remained 0. Risk controls stayed off, the £5 minimum stayed off, and the software budget stayed at £200. Sealed sales stay closed: the public sealed page still says no approved product matches. Commercial trading is not approved. Commission, postage, Stripe, risk limits and payout schedules were not changed.

The recovery procedure in `docs/security/admin-mfa-recovery.md` is unchanged in substance. If the authenticator is lost, the owner removes that factor in the Supabase dashboard this project already uses, enrols a new app, and signs in again with the new code. Do not restore a backup over production to remove a factor. `supabase/admin-mfa-rollback.sql` still removes only the confirmation tables and the consumption function, and it still requires a separate approval. It does not remove an authenticator factor.

## Card scanner redesign, 21 December 2026

The card scanner at `/account/scan` was redesigned. The heading stays on its own line. Primary controls use the gold theme. The camera stays off until Use camera is chosen, and the microphone stays off. A signed-out visit is sent to sign-in. The camera permission is limited to this page.

The camera guide is a card shape, taller than it is wide, and it stays inside the picture at a 320 pixel width. A landscape photograph and a portrait photograph keep the crop frame and its handles inside the picture. Rotating a photograph swaps the width and height. The finish field stays blank after a photograph is chosen. The page says it does not choose normal, holo or reverse holo. A finish is recorded only when the user types one or confirms a catalogue match.

The same heading rule keeps the Collection, Inventory and Sales titles on their own line. Account, collection, inventory and sales buttons use the gold theme. A selected collection tab stays gold with dark text. Remove on a listing stays the danger style.

External card recognition stays switched off. The published scanner script contains the on-device reader and does not contain a NeoSatoshi address. NeoSatoshi stays disabled until commercial usage permission is confirmed.

No database change was made, so no new backup was taken. Commission, postage, Stripe, risk limits, payout schedules, the catalogue import and commercial trading were not changed. Sealed sales stay closed. Mandatory administrator authenticator sign-in stays on.

The automated check suite passed, including the card scanner checks and the scanner reading checks. TypeScript completed with no errors. A clean production build completed.

The release commit is `ecd2aa3`. Vercel deployment `dpl_ArVemJAwA9ieV37T5JrF4EpneS2B` is Ready and aliased to https://grandmastertcg.co.uk. The live page serves the new scanner stylesheet and the new scanner script. A signed-out visit shows “Checking your account...” and is then sent to the sign-in page. The response allows the camera only on this page, and it keeps the microphone and location off.

Layout was measured in the browser at 320, 390, 412, 768 and 1280 pixels in light and dark. None of those widths overflowed. Light text is dark on cream. Dark text is light on near-black. Gold buttons keep dark text. A physical iPhone, Android phone and tablet were not used. The camera permission prompt and a real camera capture on those devices remain outstanding. Permission denied and a missing camera were checked with a stand-in camera, not a handset. Photograph upload, rotation and cropping were checked with generated pictures, not a handset camera.

Rollback of the application is `git revert ecd2aa3` and a push, or a deployment of parent `103560f`. There is no database rollback because no SQL was run. Do not restore a backup over production.

## Card scanner identification release, 21 December 2026

The identification and confirmation parts of `/account/scan` are released. The release commit is `50be8b4`. Vercel deployment `dpl_GHS9Qc667bGB8QQ2EjirdijFJDbe` is Ready and aliased to https://grandmastertcg.co.uk. The live page serves the new scanner stylesheet and the new scanner script. A signed-out visit shows “Checking your account...” and is then sent to the sign-in page. The response allows the camera only on this page, and it keeps the microphone and location off.

Photograph, Identify and Confirm are separate stages. Identify asks for the game, card name, set, collector number and language, and the catalogue search sits directly underneath. A chosen printing fills the known name, set, number, language, edition, finish and rarity. A blank finish stays unselected. The confirmation stage shows an authorised photograph when one exists, and otherwise says that no authorised photograph is available. TCGdex and Scryfall pictures are not shown. Finish choices follow the game: Normal, Holo and Reverse Holo for the usual trading-card games, and Non-foil, Foil and Etched for Magic. Rarity is one searchable list and starts blank. Condition starts at “Choose a condition” and each condition has a short description. Quantity has increase and decrease controls. The purchase price is entered as pounds and pence, such as £2.50, and is still stored as whole pence. Edition and notes are inside Additional details. Add to my collection and Prepare a listing stay the main actions. Submit for review remains for a card that is not linked to the shop catalogue. Saving still requires the printing to be confirmed, and a second save of the same card is refused until Scan next card. A listing is still only a draft, and the existing seller checks still apply.

A local collection save stored the chosen language, Holofoil, Rare and a purchase price of 250 pence. That local row was then deleted. A listing draft filled the existing listing form and was not submitted. A photograph that could not be read left the identification fields available. A refused camera left the identification fields available.

Market prices are hidden from ordinary users. Cardmarket, TCGplayer and eBay stay disconnected until licensing permission is received, and the scanner does not invent a price. The live scanner script does not contain a market prices section. NeoSatoshi stays switched off. The live scanner script calls only the shop’s own scan and collection addresses.

The form was measured at 320, 390, 430, 768, 1024 and 1440 pixels in light and dark. None of those widths overflowed. At 768 and above the identification fields are two columns. Below that they are one column. Light text is dark on cream. Dark text is light on near-black. Gold buttons keep dark text. A physical iPhone, Android phone and tablet were not used. The camera permission prompt and a real camera capture on those devices remain NOT VERIFIED. Permission denied and a missing camera were checked with a stand-in camera, not a handset. Photograph upload, rotation and cropping were checked with generated pictures, not a handset camera.

The automated check suite passed, including the card scanner checks and the scanner reading checks. TypeScript completed with no errors. A clean production build completed.

No database change was made and no production SQL was run. Commission, postage, Stripe, refunds, payout schedules, risk limits, administrator sign-in, the catalogue import and commercial trading were not changed. Sealed sales stay closed.

Rollback of the application is `git revert 50be8b4` and a push, or a deployment of parent `26eac23`. There is no database rollback because no SQL was run. Do not restore a backup over production.

## Bulk Upload Centre release, 22 December 2026

The Bulk Upload Centre at `/account/bulk` is live. The release commit is `f75c585`. Vercel production deployment `dpl_FmiFct3tr7CZLJD1BgBpEYpWA4iT` is Ready and aliased to https://grandmastertcg.co.uk. A signed-out visit shows “Checking your account...” and then opens the sign-in page. The live page bundle contains the Bulk Upload Centre, listing drafts and Cancel this import. It does not show another business name, logo or partnership claim. An unsigned bulk read and an unsigned cancel were refused with “Please sign in.”

A seller uploads a CSV, matches the columns, matches cards against the shop catalogue, reviews unmatched cards and errors, and then confirms the import. Collection, Inventory and the seller account each link to the page. The page offers a GrandmasterTCG CSV template and a downloadable error report. A seller can cancel an import that has not started saving. Cancel removes only that seller’s unconfirmed upload.

A blank language, finish or printing stays blank. A card is matched only when one catalogue printing has the same game, name, set, collector number and language. More than one printing stays unmatched. Photographs are kept only when they are the seller’s own uploaded card photographs. Collection imports stay in the collection. Inventory and listing imports stay as drafts. A draft is not listed until the seller confirms it, and that confirmation still uses the existing seller checks. Sealed sales stay closed: the live sealed page still says no approved sealed products match.

Before deployment, a local matched row was edited to quantity 3, Lightly Played (LP), 325 pence purchase and 500 pence asking. A duplicate defaulted to skip and left the existing quantity at 2. Merge raised that quantity from 2 to 6. Update set quantity 7, Damaged (DMG) and 600 pence. A malformed file, a file with a NUL byte, and a file missing required columns were refused. An interrupted upload was cancelled and saved no collection row. Cancel left an existing listing’s price, stock and condition unchanged. Another account received 404 for the first account’s job, cancel and drafts. A seller token was not treated as an administrator, and administrator product and finance routes returned 403. A signed-in browser role could not read the bulk tables. An inventory import saved 1 draft and 0 live listings. Publishing a draft without the seller checks and photographs was refused, and the live listing count stayed unchanged.

After the mapping and matching writes were batched, local imports of 100, 1,000 and 10,000 synthetic collection rows took 492 ms, 2,845 ms and 27,984 ms. The 10,000-row steps took 3,833 ms to upload, 4,271 ms to map, 6,357 ms to match and 14,546 ms to confirm. Those times sit inside the existing Vercel Pro function allowance. No plan was bought and no external catalogue or price API was switched on. The shop stays on the existing Vercel Pro hosting. The earlier planning figures remain Vercel Pro at $20 and the £0.80 assumption, with Supabase Pro listed from $25 if that plan is chosen later. This release does not add a paid service.

The bulk upload checks passed. The automated check suite passed. The sealed, support centre and administrator MFA checks passed. TypeScript completed with no errors. A clean production build completed. `/account/bulk` compiled at 8.93 kB.

The encrypted backup taken first is `grandmastertcg-20261222-144109.dump.enc`, 1,479,622 bytes, in the weekly OneDrive folder. It was restored into an isolated local database, the shop counts matched, and that database was removed. It was not restored over production. `supabase/bulk-upload.sql` creates `bulk_import_jobs`, `bulk_import_rows` and `listing_drafts` only. It does not update or delete products, orders, collection rows, catalogue rows or shop settings. It ran once on production. The permission audit passed. Row level security is on. `anon` and `authenticated` cannot read the new tables. `service_role` can select, insert, update and delete them, and cannot truncate them. Before and after the migration the shop had 44 listings, 0 orders, 0 order items, 0 shipments, 1 payout account, 0 debt events, 0 recovery rows, 44 catalogue reviews, 5 accounts, 13,748 catalogue cards and 0 collection rows. The new tables were empty. The price fingerprint was `78b04be1084eea40d3c9db9d6953cb95`, stock `6865fb8b7d2b651e9417c6142a8d8016`, photograph `07e8aa2fec60f999577c7a0b34ada600` and catalogue link `12122e813d0e0aca9899de3a54d26c33`. Risk controls stayed off, the £5 minimum stayed off, and the risk budget stayed at £200.

Commission, postage, Stripe, refunds, payout schedules, financial controls, administrator sign-in, the catalogue import and commercial trading were not changed. Sealed sales stay closed. No service was purchased and no live payment was created.

Rollback of the application is `git revert f75c585` and a push, or a deployment of parent `67c3828`. Database rollback is `supabase/bulk-upload-rollback.sql`, and only with a separate approval. That file drops only the three bulk upload tables. Do not restore a backup over production.

## Bulk Inventory Management release, 22 December 2026

Bulk Inventory Management is live on the Bulk Upload Centre at `/account/bulk` and on the Inventory page. The release commit is `6a9aa37`. Vercel production deployment `837xSpf6axqBZWZnwrN964KWkv6i` is Ready, Latest and Current, and aliased to https://grandmastertcg.co.uk. A signed-out visit to `/account/bulk` or `/account/inventory` opens the sign-in page. The live Bulk Upload Centre bundle contains Export inventory, Update inventory and Update history. The live Inventory bundle contains Export inventory and still says that importing a CSV creates new listings. Neither live bundle shows eBay, Cardmarket or TCGplayer. An unsigned export, history read and inventory update were refused with “Please sign in.”

A seller can download the entire inventory, selected listings, or filtered results. The CSV includes listing IDs, card details, condition, finish, language, quantity, asking price in pounds and pence, and listing status. An edited spreadsheet is matched by listing ID and updates existing listings. It does not create duplicates. Prices can be set, or changed by a percentage or a fixed amount, and are rounded to the nearest penny. Quantity, condition, pause and reactivate follow the existing selling, sealed and listing restrictions. Photographs and catalogue links stay unless the seller changes them to their own uploaded photograph or a catalogue ID.

The preview shows previous and proposed values, the number of affected listings, invalid prices and quantities, and stock conflicts. A seller can leave individual rows out, must confirm before saving, and a repeated confirmation does not apply the update twice. If stock changed after the spreadsheet was exported, sold or reserved copies are not overwritten. Undo restores a saved update only when later sales, reservations or edits still leave the listing unchanged. History records the upload, successful updates, skipped rows and failures, and an error report can be downloaded. Authorised seller inventory synchronisation is prepared and stays switched off. No external marketplace, pricing API or recognition API was connected.

Before deployment, a local export was reimported and the listing count stayed the same. A 10% rise and a later £0.50 reduction changed the asking price in pence. Two reserved copies stayed at stock 2 when a spreadsheet asked for 1. A sale after preview kept the sold stock. Undo left the sold stock, a later refunded stock figure, and a later price change unchanged. An interrupted update recovered with the original confirmation key and refused a second key. A suspended seller could not reactivate a paused listing. Another seller could not read the first seller’s preview, history error report, or listings. A spreadsheet formula in a card name was exported as text. Two confirmations of the same update could not both apply a second time. Local updates of 1,000 and 10,000 synthetic listings took 2,732 ms and 28,924 ms. The inventory pages were checked at 320, 390, 430, 768 and 1440 pixels in light and dark. None of those widths overflowed. Light text is dark on cream. Dark text is light on near-black.

The encrypted backup taken first is `grandmastertcg-20261222-172610.dump.enc`, 1,489,238 bytes, in the weekly OneDrive folder. It was restored into an isolated local database, the shop counts matched, and that database was removed. It was not restored over production. `supabase/inventory-manage.sql` creates `inventory_update_jobs` and `inventory_update_rows` only. It does not update or delete products, orders, catalogue rows or shop settings. It ran once on production. The permission audit passed. Row level security is on. `anon` and `authenticated` cannot read the new tables. `service_role` can select, insert, update and delete them, and cannot truncate them. The new tables were empty. Before and after the migration and the deployment the shop had 44 listings, 0 orders, 0 order items, 0 shipments, 1 payout account, 0 debt events, 0 recovery rows, 44 catalogue reviews, 5 accounts, 13,748 catalogue cards and 0 collection rows. The price fingerprint was `78b04be1084eea40d3c9db9d6953cb95`, stock `6865fb8b7d2b651e9417c6142a8d8016`, photograph `07e8aa2fec60f999577c7a0b34ada600` and catalogue link `12122e813d0e0aca9899de3a54d26c33`. Risk controls stayed off and the £5 minimum stayed off.

The inventory manage checks, the local inventory checks, the bulk upload checks, the automated check suite, the sealed, support centre and administrator MFA checks, the offer concurrency checks, TypeScript, and a clean production build passed. `/account/bulk` compiled at 11.7 kB. The live sealed page still says no approved sealed products match.

Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. No service was purchased.

Rollback of the application is `git revert 6a9aa37` and a push, or a deployment of parent `75b4bda`. Database rollback is `supabase/inventory-manage-rollback.sql`, and only with a separate approval. That file drops only the two inventory update tables. Do not restore a backup over production.

## Inventory CSV wording correction, 22 December 2026

The Inventory page now separates three CSV actions. Import new cards says “Upload a CSV to create new inventory or listing drafts. Nothing is automatically published.” Update existing inventory says “Upload an edited CSV to update existing prices, quantities, conditions and listing statuses without creating duplicate listings.” Export inventory says “Download your existing inventory as a CSV for record keeping or bulk editing.” Each action opens the matching Bulk Upload Centre section at `/account/bulk?tab=import`, `/account/bulk?tab=update` or `/account/bulk?tab=export`. The outdated Inventory warning that importing a CSV creates new listings is gone.

The seller account page still warns that the older batch form creates new listings, and it now sends sellers to Import new cards, Update existing inventory and Export inventory. Collection Bulk upload opens the import section. The Bulk Upload Centre keeps the same black, gold and cream design. Local checks at 320, 390, 430, 768 and 1440 pixels in light and dark found no overflow. Light text is dark on cream. Dark text is light on near-black.

The release commit is `aa44e7e`. Vercel production deployment `8ApVAxMfkt8aRnhot6m8xRUMmVay` is Ready, Latest and Current, and aliased to https://grandmastertcg.co.uk. A signed-out visit to `/account/inventory` opens the sign-in page. The live Inventory bundle contains the three new descriptions and the matching tab links, and it does not contain “Importing this CSV creates new listings.” The live account bundle contains the older-batch-form warning and the three Bulk Upload Centre links, and it does not contain “always creates new listings.” The live Bulk Upload Centre bundle contains the import, update and export descriptions. It does not show eBay, Cardmarket or TCGplayer. The live collection bundle opens Bulk upload at `/account/bulk?tab=import`. An unsigned export, history read and inventory update were refused with 401. The live sealed page still says no approved sealed products match these filters.

The seller tools, inventory manage and bulk upload checks passed. The automated check suite passed. The sealed, support centre and administrator MFA checks passed. TypeScript completed with no errors. A clean production build completed. `/account/inventory` compiled at 4.7 kB and `/account/bulk` compiled at 11.9 kB.

No production SQL was run. Before and after the deployment the shop had 44 listings, 0 orders, 0 order items, 0 shipments, 1 payout account, 0 debt events, 0 recovery rows, 44 catalogue reviews, 5 accounts, 13,748 catalogue cards and 0 collection rows. The price fingerprint was `78b04be1084eea40d3c9db9d6953cb95`, stock `6865fb8b7d2b651e9417c6142a8d8016`, photograph `07e8aa2fec60f999577c7a0b34ada600` and catalogue link `12122e813d0e0aca9899de3a54d26c33`. Risk controls stayed off and the £5 minimum stayed off.

Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. No service was purchased. Database records were not changed.

Rollback of the application is `git revert aa44e7e` and a push, or a deployment of parent `1e97a00`. There is no database rollback because no SQL was run. Do not restore a backup over production.

## Collection dashboard redesign, local preview, 22 December 2026

The Collection page at `/account/collection` was first prepared as a local preview. Production SQL was not run during that preview.

The dashboard shows total cards owned, unique printings, sets collected, duplicates and recorded purchase spend. Scan a card opens `/account/scan`. Add manually opens a dedicated two-column form. Bulk import opens `/account/bulk?tab=import`. Grid and list views show an authorised photograph when one is available. Empty, loading and error states are separate. Filters cover game, set, language, condition, finish, rarity and graded status, with sorting, reset and pagination kept apart from Export CSV.

The add form starts with language, condition, finish and rarity unselected. It does not assume Near Mint. Grader and grade appear only when Graded card is selected. Purchase prices are entered in pounds and pence and stored as integer pence. Purchase date and notes are optional. Catalogue search fills only the printing the collector chooses. The local catalogue currently has 0 cards, so a Pikachu search correctly reported that no printing matched.

A collector can edit quantity, purchase price, condition and notes, remove one card after confirmation, and prepare a listing draft. The draft stays unpublished until it is confirmed in the Bulk Upload Centre, and seller checks still apply. Remove my collection now lives in Collection settings, uses a distinct danger style, and requires the typed phrase `REMOVE MY COLLECTION`. That action deletes only this account’s collection, wishlist, set goals, alerts and collection settings. It does not change live listings, orders or financial records. Market valuation stays hidden. `COLLECTION_MARKET_VALUATION_READY` is false, and the page does not show an invented value or another business’s name.

On the local preview, an empty collection, one card, 100 cards, 1,000 cards and 10,000 cards loaded. The 10,000-card collection showed 10,910 owned copies, 10,000 unique printings, 20 sets, 910 duplicates and £12,273.00 recorded spend before a later edit. Pages stayed at 24 cards. Overflow was false at 320, 390, 430, 768, 1024 and 1440 pixels. Light text is dark on cream. Dark text is light on near-black. Filters become two columns from 768 pixels. The grid is two columns at 768 and three columns from 1024. Screenshots are in `design-review/collection/`.

A second local account could not see or clear the first account’s collection. Unsigned collection reads were refused. The local permission audit passed. Row level security stays on. `anon` and `authenticated` cannot read `collection_items`. `service_role` can select and cannot truncate. The collection checks, bulk upload checks, automated check suite, sealed, support centre and administrator MFA checks, TypeScript, and a clean production build passed. `/account/collection` compiled at 14.7 kB.

Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production database records were not changed.

That preview was later approved and released. The release record follows.

## Collection dashboard redesign release, 22 December 2026

The release commit is `ff71213`. Vercel production deployment `dpl_HiM1hLS8YjuoatGdMgeeuyRgehaT` is Ready, Latest and Current, and aliased to https://grandmastertcg.co.uk. A signed-out visit to `/account/collection` opens the sign-in page. The live Collection bundle contains My collection, Scan a card, `/account/scan`, Bulk import, `/account/bulk?tab=import`, Total cards owned, Recorded purchase spend, Prepare listing draft, Market valuation stays hidden, and `REMOVE MY COLLECTION`. It does not show Cardmarket, TCGplayer or eBay. The live stylesheet contains the collection page, grid, stats and danger styles. An unsigned collection read was refused with 401. `/account/scan` and `/account/bulk?tab=import` still open, and a signed-out visit to Bulk import opens the sign-in page. The live sealed page still says no approved sealed products match these filters.

Final checks before the release used isolated local catalogue samples for English Normal, Holofoil and Reverse Holofoil, Japanese Normal, and a printing with no language. Catalogue search kept those printings apart. A blank finish was not guessed. A Holofoil catalogue id kept Holofoil even when the request named Normal. A printing with no verified language was not attached. Manual entry refused a missing language and a missing condition. A confirmed scan payload saved. Dashboard totals counted 6 owned copies, 4 unique printings, 2 duplicate printings, 2 sets, and recorded spend of 250×2+199+150+75 pence, with the unpriced Japanese copy left out. Editing the Normal copy to 225 pence updated spend. A CSV import added 320 pence. The finish filter returned only Holofoil cards. Pages stayed at 24 cards. Removing a collection without confirm, without the phrase, or with a lowercase phrase was refused on the server. Another account could not see or edit the first collection. Confirmed removal emptied only the collection and left local listing and order counts unchanged. Isolated samples were removed afterwards. Local catalogue cards returned to 0.

The 10,000-card preview collection still showed 10,910 owned copies, 10,000 unique printings, 20 sets, 910 duplicates and £12,275.50 recorded spend. Grid and list views, the Normal finish filter, and page 2 of 417 worked. Catalogue search on the add form returned the four Pikachu printings and left language blank for the unlabelled Raichu printing. Import preview marked one CSV row as a new card. Overflow was false at 320, 390, 430, 768, 1024 and 1440 in both themes. Duplicate submissions are ignored while a save is running.

The collection checks, isolated release check, isolation check, bulk upload checks, automated check suite, sealed, support centre and administrator MFA checks, permission audit, TypeScript, and a clean production build passed. `/account/collection` compiled at 14.7 kB.

No production SQL was run. Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Market valuation stays hidden. External market-price and card-recognition APIs stay disabled. No service was purchased. Production catalogue records were not changed.

Rollback of the application is `git revert ff71213` and a push, or a deployment of parent `b8035c2`. There is no database rollback because no SQL was run. Do not restore a backup over production.

## Inventory dashboard redesign, local preview, 22 December 2026

The Inventory page at `/account/inventory` was prepared as a local preview. Production SQL was not run.

The dashboard shows total listings, active listings, paused listings, drafts, available stock and total inventory asking value. Asking value is the asking price multiplied by the copies still held on active listings, including paused copies. It is shown separately from recorded sales revenue on the Sales report. Market valuation stays hidden. Add listing opens `/account`. Bulk import opens `/account/bulk?tab=import`. Export inventory opens `/account/bulk?tab=export`. Bulk edit stays on the Inventory page. Sales report and Update history stay available. Import new cards, Update existing inventory and Export inventory remain separate, and the page still says that nothing is automatically published, that updates do not create duplicate listings, and that an export is for record keeping or bulk editing.

All listings, Active, Paused, Drafts and Out of stock views are available. The listing table shows an authorised photograph when one is available, card name, collector number, set, condition, language, finish, quantity, asking price and listing status. Edit, pause, resume and remove stay available, and pause, remove and vacation mode ask for confirmation. Below 1024 pixels the listings become cards. Pagination stays at 24 listings. Select this page and Select all matching are labelled separately. Search is the main find control. Game, set, language, condition, rarity, price range and listing status sit in a Filters panel, with Clear filters and a matching-listing count. Shop profile moved into collapsible Shop settings. Photograph permission and business-seller identification are unchanged. Vacation mode still pauses new orders and leaves individual listing pauses in place.

On the local preview, an empty inventory, 44 listings, 100 listings, 1,000 listings and 10,000 listings loaded. The 44-listing inventory showed 37 active, 4 paused, 3 out of stock, 1 draft, 43 available copies and £110.40 asking value. The 10,000-listing inventory showed 8,391 active, 909 paused, 1 draft, 9,590 available copies and £26,030.20 asking value, with page 1 of 417. Overflow was false at 320, 390, 430, 768, 1024 and 1440 pixels in both themes. The heading stayed below the navigation bar. Screenshots are in `design-review/inventory/`.

A signed-out dashboard read was refused. The preview seller dashboard did not include another seller’s listings. The inventory manage local check covered seller isolation, export, reserved stock, sales during an update, undo, suspended-seller restrictions, concurrency and 10,000-row updates. Listing publication rules are unchanged: drafts stay unpublished until confirmed, and existing seller, photograph, price and sealed checks still apply.

The seller tools, inventory manage, bulk upload, automated check suite, sealed, support centre and administrator MFA checks, permission audit, TypeScript, concurrency checks and a clean production build passed. `/account/inventory` compiled at 9.44 kB.

Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production database records were not changed.

That preview was later approved and released. The release record follows.

## Inventory dashboard redesign release, 22 December 2026

The release commit is `c40927c`. Vercel production deployment `dpl_8DWcqhxkND7DiLYi8r3rqvMYSPPU` is Ready, Latest and Current, and aliased to https://grandmastertcg.co.uk. A signed-out visit to `/account/inventory` opens the sign-in page. The live Inventory bundle contains Total inventory asking value, Asking value is not sales revenue, Select all matching, Shop settings, `/account/bulk?tab=import`, `/account/analytics`, and Nothing is automatically published. The live stylesheet contains the inventory page and stats styles. An unsigned inventory dashboard read was refused with 401. `/account/scan`, `/account/collection`, `/account/bulk?tab=import` and `/account/analytics` still open. The live sealed page still says no approved sealed products match these filters.

Final checks before the release used isolated local listings. Dashboard totals counted 3 active listings, 1 active, 1 paused, 1 out of stock, 1 draft, 2 available copies and 350 pence asking value, matching the stored prices and stock. Search, game, set, language, condition, rarity, price and status filters returned the expected listings. Page 1 held 24 listings and page 2 held the rest, with no repeated listing. An individual price and quantity edit saved. Bulk price, quantity, pause and resume saved. A reserved copy stayed at 2. A sale during a CSV update kept the sold stock. CSV import created a bulk job, CSV export stayed on the seller’s listings, a CSV update changed the asking price, and Update history listed the job. Shop profile save succeeded. A photograph without permission and a foreign photograph were refused. Ending vacation mode left an individually paused listing paused. Another seller’s listing could not be edited. A suspended seller could not resume a listing. Isolated samples were removed afterwards.

On the local preview, the 9-listing inventory showed 9 active, 0 paused, 1 draft, 10 available copies and £20.20 asking value. The 44-listing inventory showed 37 active, 4 paused, 3 out of stock, 1 draft, 43 available copies and £110.40 asking value. Search found one listing. Condition and set filters returned one listing, and Clear filters restored 44. Select this page selected 24 listings. Selection of one listing on page 2 and one listing on page 1 stayed at 2 selected. Select all matching selected all 44. An individual edit changed a listing from £2.00 and quantity 1 to £2.05 and quantity 2, and asking value moved from £110.40 to £112.50. A bulk set-price preview and confirm changed £2.00 to £2.10. Pause and vacation both asked for confirmation. Scanner, Collection, Bulk Upload and Sales report opened from the Inventory links. Overflow was false at 320, 390, 430, 768, 1024 and 1440 pixels in both themes. The heading stayed below the navigation bar.

The public market still showed 44 listings. Listing ids, prices, stock, photographs and catalogue links matched the pre-release fingerprints `6e39247154bc1ea15214cb90afee1eea`, `c54c9ccc0d6e755e32cc67ccecfb162d`, `b7471a149a3d3775e0e30b3beea8974a`, `1643ae8cd55a6a5a035cef138d64e400` and `4904139d3e0870229ad1d68569e091f0`.

The inventory release check, inventory manage checks, bulk upload checks, automated check suite, sealed, support centre and administrator MFA checks, permission audit, TypeScript, concurrency checks and a clean production build passed. `/account/inventory` compiled at 9.44 kB.

No production SQL was run. Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production catalogue records were not changed.

Rollback of the application is `git revert c40927c` and a push, or a deployment of parent `0ca7596`. There is no database rollback because no SQL was run. Do not restore a backup over production.

## Inventory table layout, local preview, 23 December 2026

The Inventory table at `/account/inventory` was prepared as a local preview. Production SQL was not run.

Column headings stay on one line. Language, Condition, Finish, Quantity, asking price and listing status stay on one line. The card-name column is narrower, and long names wrap at word boundaries. Edit, Pause and Remove stay on one row in the desktop table with a wider gap. Below 1024 pixels the existing card layout stays in place. The black, gold and cream design is unchanged.

On the local preview, headings stayed on one line at 1024 and 1440 pixels. Traditional Chinese, Moderately Played (MP), Reverse Holofoil, asking prices and Out of stock stayed on one line. A long card name wrapped inside the narrower name column. Edit, Pause and Remove stayed on one row with 12 pixel gaps. Overflow was false at 320, 390, 430, 768, 1024 and 1440 pixels in both themes. Below 1024 pixels the cards stayed visible and the table stayed hidden.

The inventory manage checks, seller tools checks, automated check suite and TypeScript passed. Listing prices, stock, Stripe, commission and financial controls were not changed.

That preview was later approved and released. The release record follows.

## Inventory table layout release, 23 December 2026

The release commit is `84998e2`. Vercel production deployment `dpl_B8PZyeZ7T2VNGorS6YgheXZPCVjj` is Ready, Latest and Current, and aliased to https://grandmastertcg.co.uk. A signed-out visit to `/account/inventory` opens the sign-in page. The live Inventory bundle contains the Language, card name and Actions column classes, Total inventory asking value and Select all matching. The live stylesheet keeps column headings on one line, keeps Language, Condition, Finish, Quantity, asking price and listing status on one line, sets the card-name column to 148 pixels, and keeps Edit, Pause and Remove on one row with a 12 pixel gap. An unsigned inventory dashboard read was refused with 401. `/account/scan`, `/account/collection`, `/account/bulk?tab=import` and `/account/analytics` still open. The live sealed page still says no approved sealed products match these filters.

The live stylesheet was measured on the production site. At 1024 and 1440 pixels, in both themes, headings stayed on one line, Traditional Chinese, Moderately Played (MP), Reverse Holofoil, asking prices and Out of stock stayed on one line, a long card name wrapped inside 148 pixels, and Edit, Pause and Remove stayed on one row with 12 pixel gaps. Overflow was false. At 320, 390, 430 and 768 pixels, in both themes, the cards stayed visible, the table stayed hidden, and overflow was false. The paper stayed dark `#0B0D10` or cream `#f4f0e6`, and the gold fill stayed `#D4AF37`.

The public market still showed 44 listings. Listing ids, prices, stock, photographs and catalogue links matched the pre-release fingerprints `6e39247154bc1ea15214cb90afee1eea`, `c54c9ccc0d6e755e32cc67ccecfb162d`, `b7471a149a3d3775e0e30b3beea8974a`, `1643ae8cd55a6a5a035cef138d64e400` and `4904139d3e0870229ad1d68569e091f0`.

The inventory manage checks, seller tools checks, bulk upload checks, automated check suite, sealed, support centre and administrator MFA checks, permission audit, TypeScript and a clean production build passed. `/account/inventory` compiled at 9.54 kB.

No production SQL was run. Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production listing records were not changed.

Rollback of the application is `git revert 84998e2` and a push, or a deployment of parent `e4c78aa`. There is no database rollback because no SQL was run. Do not restore a backup over production.

## Sealed product submission redesign, local preview, 23 December 2026

The seller page at `/account/sealed` was prepared as a local preview. Production SQL was not run. Nothing was committed, pushed or deployed.

The page now matches the Collection, Inventory and Scanner account layout. A seller searches the existing sealed catalogue first, then completes three stages: product identification, package details, and review and submit. Required facts stay separate from optional edition, barcode, release date and photograph. Blank optional fields stay blank. The shop does not guess a missing name, manufacturer, size, weight or date. A photograph is optional. If a photograph is attached, the seller must confirm the existing image-permission statement. Review highlights missing or invalid information. A complete proposal is sent for administrator approval. Existing submissions and their statuses stay on the page.

Existing `readSealedDraft` validation, duplicate identity protection, barcode clash protection, pending-proposal protection, sign-in permission and administrator approval stay in place. The listing form stays hidden while sealed selling is closed. `SEALED_TRADING_OPEN` stays false.

On the local preview, empty required identification fields, an invalid barcode and empty package measurements were highlighted and blocked the next stage. Optional blanks appeared as Not recorded. A photograph without permission was highlighted, and confirming permission cleared that issue. Overflow was false at 320, 390, 430, 768, 1024 and 1440 pixels in both themes. The paper stayed dark `#0B0D10` or cream `#f4f0e6`, and the gold fill stayed `#D4AF37`. Inputs stayed 48 pixels high with 10 pixel corners. `/account/inventory`, `/account/collection` and `/account/scan` still opened.

The sealed checks, inventory manage checks, seller tools checks, bulk upload checks, automated check suite, support centre and administrator MFA checks, TypeScript and a clean production build passed. `/account/sealed` compiled at 6.38 kB. The local sealed proposal, duplicate and administrator approval checks passed. Local listing checks returned 403 because sealed selling stays closed. No production SQL was run. Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production listing records were not changed.

That preview was later approved and released. The release record follows.

## Sealed product submission redesign release, 23 December 2026

The release commit is `c059b4d`. Vercel production deployment `dpl_3PXNfUptCAP4EMWHgEujX8Pb7yGA` is Ready, Latest and Current, and aliased to https://grandmastertcg.co.uk. A signed-out visit to `/account/sealed` opens the sign-in page. The live sealed bundle contains Product identification, Search the sealed catalogue and Review and submit. The live stylesheet contains the sealed page width, 48 pixel inputs and gold sealed actions. An unsigned sealed account read was refused with 401. `/account/inventory`, `/account/collection` and `/account/scan` still open. The live sealed catalogue still says no approved sealed products match these filters.

The live stylesheet was measured on the production site. Overflow was false at 320, 390, 430, 768, 1024 and 1440 pixels in both themes. The heading stayed below the navigation bar. At 768, 1024 and 1440 pixels the identification fields used two columns. At 320, 390 and 430 pixels they used one column. Inputs stayed 48 pixels high with 10 pixel corners. The paper stayed dark `#0B0D10` or cream `#f4f0e6`, and the gold fill stayed `#D4AF37`.

The public market still showed 44 listings. Listing prices, stock, photographs and catalogue links matched the pre-release fingerprints `78b04be1084eea40d3c9db9d6953cb95`, `6865fb8b7d2b651e9417c6142a8d8016`, `07e8aa2fec60f999577c7a0b34ada600` and `12122e813d0e0aca9899de3a54d26c33`.

The sealed checks, inventory manage checks, seller tools checks, bulk upload checks, automated check suite, support centre and administrator MFA checks, permission audit, TypeScript and a clean production build passed. `/account/sealed` compiled at 6.38 kB. The local sealed proposal, duplicate and administrator approval checks passed. Local listing checks returned 403 because sealed selling stays closed. The production permission audit passed.

No production SQL was run. Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Catalogue approval is unchanged: a proposed product stays off the public catalogue until an administrator approves it. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production listing records were not changed.

Rollback of the application is `git revert c059b4d` and a push, or a deployment of parent `2ca4198`. There is no database rollback because no SQL was run. Do not restore a backup over production.

## Configurable seller commission, local preview, 23 December 2026

A configurable seller commission schedule was prepared as a local preview. Production SQL was not run. Nothing was committed, pushed or deployed.

The live rates stay 3.5% for private sellers and 3.5% for business sellers, with the existing £150 basket cap. Proposed rates of 5% for private sellers and 4% for verified business sellers are stored and stay unpublished. Commission continues to exclude postage. Card processing fees stay separate. A verified business seller receives the discounted rate only after an administrator approves it. A pending verification does not change the seller’s legal business classification and does not unlock the discount.

Checkout now calculates commission separately for each seller, then keeps the £150 basket cap. Each new order saves the applicable rate and commission. Existing orders are not rewritten. Refunds use the commission saved on the parcel. A full refund returns that saved commission. A partial refund returns a share of it. Later rate changes do not change an existing order. Duplicate deductions are refused by using the saved amounts.

An authorised administrator can configure both rates after a fresh authenticator check. Each change records the previous rates, the new rates, the administrator and the date. Unauthorised commission changes are refused. The homepage, seller registration, seller dashboard, fees page, listing previews, sales reports and terms keep the published 3.5% wording until a later approval publishes the proposed rates.

The local schedule table was applied only to the local database. Live private and business rates read 350 and 350. Proposed rates read 500 and 400. Published is false. The cap is 15000. The local permission audit passed. The public local commission read returned 3.5% and unpublished.

The commission schedule checks covered private 5%, verified business 4%, an unapproved seller refused the discount, mixed baskets, partial and full refunds, the cap, rounding, unpublished copy, and existing orders keeping their saved commission. An unsigned administrator commission read and write were refused with 401. The sealed checks, inventory manage checks, local inventory manage checks, seller tools checks, bulk upload checks, automated check suite, support centre and administrator MFA checks, permission audit, TypeScript and a clean production build passed. `/fees` compiled at 1.33 kB. `/admin` compiled at 12.2 kB. `/account` compiled at 15.6 kB.

On the local preview, the homepage, seller registration, seller dashboard, fees page, listing preview, inventory edit preview, sales report and terms still showed 3.5% and the £150 cap. A £20 listing preview showed 70 pence commission. Proposed 5% and 4% wording stayed unpublished. Overflow was false at 390 and 1440 pixels. The paper stayed dark `#0B0D10` or cream `#f4f0e6`, and the gold fill stayed in the existing design. The signed-in seller session was refused the administrator page. Existing local orders kept their saved commission and were not given rewritten rates.

No production SQL was run. Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production listing records were not changed.

This preview is waiting for approval before any commit, push, deployment or production SQL.

## Configurable seller commission, final integration and security checks, 23 December 2026

The configurable commission system was checked locally. Production SQL was not run. Nothing was committed, pushed or deployed. The proposed rates were not activated.

Checkout and public pages use the active rates. While the schedule is unpublished, those rates stay 3.5% for private sellers and 3.5% for business sellers, with the existing £150 basket cap. Saving proposed rates of 5% and 4% does not change the live rates. Activation is a separate administrator action. It needs an authorised administrator, a fresh authenticator code, and an explicit activation request. This check did not activate those rates. If the schedule tables are absent, checkout keeps the existing 3.5% basket formula.

Commission is calculated separately for each seller, then the £150 basket cap is kept. Postage stays outside the commission. A mixed basket of £100 private goods and £100 verified business goods is £9.00 under the proposed rates and £7.00 while 3.5% remains active. Rounding, the cap and multi-seller allocation were checked. A full refund returns the commission saved on the parcel. A partial refund returns a share of that saved commission. A chargeback uses that same saved commission. Existing local orders kept their saved commission. None of the 22 local orders had rewritten rate columns.

Checkout snapshots the schedule. If the commission changes before the order is saved, the order is refused. A checkout that starts while 3.5% is active keeps £7.00 on that mixed £200 basket after a later activation. Concurrent charges of the same basket stayed £7.00.

Only an authorised administrator can change commission rates. A change needs a fresh authenticator code, and the request is refused when that fresh check is unavailable. A seller cannot approve their own discounted business rate. Each rate change and business approval is written to the audit log, and the change is refused if that log cannot be written. Duplicate proposed-rate saves and duplicate approvals are recognised. A duplicate activation is refused. Unsigned administrator commission reads and writes were refused with 401. A public commission write cannot change rates. A seller commission read cannot write an approval. The signed-in seller session was refused the administrator page.

The local schedule still reads live 350 and 350, proposed 500 and 400, published false, and cap 15000. Row level security is on. Anonymous and signed-in roles have no grants on the commission tables. The public local commission read returned 3.5% and unpublished.

The commission schedule checks, commission concurrency checks, sealed checks, inventory manage checks, local inventory manage checks, seller tools checks, bulk upload checks, collection checks, automated check suite, support centre and administrator MFA checks, permission audit, TypeScript and a clean production build passed. `/fees` compiled at 1.33 kB. `/admin` compiled at 12.1 kB. `/account` compiled at 15.6 kB.

On the local preview, the homepage, seller registration, seller dashboard, fees page, listing preview, inventory edit preview, sales report and terms still showed the active 3.5% rates and the £150 cap. A £20 listing preview showed £0.70 commission. A £1.60 inventory edit preview showed £0.06 commission. Proposed 5% and 4% wording stayed inactive. Overflow was false at 390 and 1440 pixels in both themes. The paper stayed dark `#0B0D10` or cream `#f4f0e6`.

The financial model now compares 3.5%, 4% and 5%, including mixed private and business baskets, Stripe fees, payout costs, refunds and chargebacks. Confirmed fees are kept separate from unconfirmed estimates. Gross commission, operating costs and estimated profit are illustrated. Deployment and rollback instructions are in `docs/commercial/commission-release.md`.

Unverified in this check: a signed-in administrator commission change with a fresh authenticator code, a live seller self-approval attempt, a live concurrent checkout against the database, a live Stripe refund or chargeback, and production SQL. The administrator commission panel was not opened, because that would have needed an administrator sign-in.

No production SQL was run. Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls, the £5 minimum and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production listing records were not changed.

This check is waiting for a separate deployment approval. Deploying the system must not activate the proposed rates.

## Configurable seller commission, remaining local administrator tests, 23 December 2026

The remaining local administrator commission tests were completed. Production SQL was not run. Nothing was committed, pushed or deployed. The proposed rates were not left active. No live payment was created. No real authenticator code was requested or shown.

A temporary local administrator account was created with a local authenticator. After a fresh authenticator confirmation, the administrator commission panel opened on `/admin`. It showed active private 3.5%, active business 3.5%, proposed private 5%, proposed business 4%, and that proposed pricing is not active. Saving proposed rates, approving a discounted business rate, removing that discount, and activating rates all required a fresh authenticator grant.

A seller could not open the administrator commission read or approve a discounted rate. A commission change without a fresh grant was refused. An expired authenticator grant was refused and did not change the proposed rates. An administrator could not approve their own discounted rate. Proposed rates were saved with fresh MFA, including a temporary 5.1% and 4.1% save, then restored to unpublished 5% and 4%. Saving proposed rates did not change the public 3.5% rates.

A synthetic business seller discount was approved, revoked, and approved again. Synthetic unpaid local orders were used. While 3.5% was active, a mixed £100 private and £100 verified business basket saved £7.00 at 350 and 350. After a local activation test, the public rates became 5% and 4%, a checkout that started before activation kept £7.00, a stale £7.00 fee with the new schedule was refused, and a new mixed basket saved £9.00 at 500 and 400. The earlier synthetic order was not rewritten. A duplicate activation was refused. The local active commission was then restored to 3.5%, with proposed rates left at unpublished 5% and 4%. Restoring 3.5% did not rewrite the activation order.

The audit log recorded configure, approve-discount, revoke-discount and publish. The local schedule was then rolled back and reapplied on the local database only. Before that local migration, the shop stayed on 3.5% with the £150 cap, and a £100 basket stayed at 350 pence. After the local migration, the public rates stayed unpublished 3.5%, and a mixed £200 basket stayed at £7.00.

The local schedule now reads live 350 and 350, proposed 500 and 400, published false, and cap 15000. The public local commission read returned unpublished 3.5%. The homepage still showed 3.5% of the card price, capped at £150. The fees page still showed 3.5% for private and business sellers. The original 22 local orders remain. Temporary accounts, synthetic orders, synthetic listings, approvals, audit rows and step-up grants from this check were removed. Local administrator MFA policy stayed unenforced.

Deployment and rollback instructions in `docs/commercial/commission-release.md` still keep activation separate from deployment. Commit and push only after a separate deployment approval. Apply `supabase/commission-schedule.sql` only after a separate production SQL approval. Leave activation until a later administrator approval. If the proposed rates were later activated, restore live 350 and 350 and set `published` false before any wider rollback. If only the application was deployed, roll back the application. If the schedule SQL was applied, deploy the previous application first, then run `supabase/commission-schedule-rollback.sql` only with a separate approval. Do not restore a backup over production.

Unverified in this check: a live Stripe payment, refund or chargeback, production SQL, and a production administrator sign-in. Those were outside this local check.

No production SQL was run. Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls, the £5 minimum and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Risk controls and the £5 minimum stay off. Catalogue cron stays `*/15`. No service was purchased. Production listing records were not changed.

This check is waiting for a separate deployment approval. Deploying the system must not activate the proposed rates.

## Configurable seller commission release, 23 December 2026

The release commit is `f3bf7e9`. Vercel production deployment `dpl_DzxbjcsSFogDKGzSNcXDDyqB72EU` is Ready, Latest and Current, and aliased to https://grandmastertcg.co.uk. Production SQL was not run. The proposed 5% private and 4% business rates were not activated.

The live commission read returned unpublished 3.5% for private sellers and 3.5% for business sellers, capped at £150. The homepage still showed 3.5% commission, capped at £150. The fees page showed private sellers pay 3.5% and business sellers currently pay the same rate. The terms still said GrandmasterTCG keeps 3.5% of the cards in a basket, once, and never more than £150. Seller registration still showed 3.5% of the card price, capped at £150. A live £0.99 listing basket kept £0.03 from the cards. The public commission write for that listing returned 3 pence. Proposed 5% and 4% wording stayed unpublished.

An unsigned administrator commission read was refused with 401. An unsigned seller commission read was refused with 401. The live market still showed 44 listings. The sealed catalogue still said no approved sealed products match these filters.

No production SQL was run. Before and after the deployment the shop had 44 listings, 0 orders, 0 order items, 0 shipments, 1 payout account and 44 catalogue reviews. The price fingerprint was `78b04be1084eea40d3c9db9d6953cb95`, stock `6865fb8b7d2b651e9417c6142a8d8016`, photograph `07e8aa2fec60f999577c7a0b34ada600` and catalogue link `12122e813d0e0aca9899de3a54d26c33`. The commission schedule tables and the new order rate columns were still absent, so checkout kept the existing 3.5% formula. Risk controls stayed off and the £5 minimum stayed off.

The commission schedule checks, commission concurrency checks, sealed checks, inventory manage checks, seller tools checks, bulk upload checks, automated check suite, support centre and administrator MFA checks, TypeScript and a clean production build passed before the push. `/fees` compiled at 1.33 kB. `/admin` compiled at 12.1 kB. `/account` compiled at 15.6 kB.

Commission stays 3.5% with a £150 cap. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports were not changed. Commercial trading and sealed sales stay closed. `SEALED_TRADING_OPEN` stays false. Catalogue cron stays `*/15`. No service was purchased. Production listing records were not changed.

Rollback of the application is `git revert f3bf7e9` and a push, or a deployment of parent `e167985`. There is no database rollback because no SQL was run. Do not restore a backup over production. Applying `supabase/commission-schedule.sql` still needs a separate production SQL approval. Activating the proposed rates still needs a later administrator approval.
