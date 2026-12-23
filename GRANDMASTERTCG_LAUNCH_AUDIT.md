# GrandmasterTCG launch-readiness audit

9 December 2026. The 15 December 2026 sandbox results are at the end of this file and do not replace the measurements in the earlier sections. A continuation the same evening, covering signed local webhooks and a dispute after a transfer, follows that section. The financial-protection changes prepared after that continuation are in the section before the local verification. The local verification follows it. The deployment checks and the direct-charge proposal follow the local verification. The sandbox proof and the measured charges follow those checks. The 16 December payout section records the £26.00 standard payout, the checks before release, and the rollback for commit `c3d1fa0`. The commercial feasibility review follows that section. The deployment record follows the review and is live on commit `89d90da`. The finance dashboard correction follows that record and is live on commit `c9004e7`. The commercial-launch preparation on 16 December follows that correction. Search Console verification was completed later the same day. A further preparation the same day, covering order email, adviser briefings, data protection, reserves, database backups, and a launch plan, follows that record. Nothing in it authorises a commercial launch. This is a review of the live site, the source on `main`, the production record in `GRANDMASTERTCG_AUDIT.md`, and the official pages cited below. The interface fixes are live on commit `3d31e36`. The reserved-stock search and the finish-selection screen are live on commit `80de71b`. No payment was taken. The approved English pilot for Destined Rivals and Ascended Heroes is stored. The 44 pending catalogue reviews were not approved or linked, and no extra service was bought.

Nothing in this report is a legal opinion, a tax opinion, or a claim that the shop is compliant. Items marked for a solicitor, an accountant, or a data-protection adviser stay open until that person advises.

## Grades

- **PASS** — checked in this review, or re-checked from a test that passed on 9 December 2026, and the behaviour matches the shop’s own rules.
- **NEEDS IMPROVEMENT** — the feature exists and is usable, and a specific gap should be closed before or soon after launch.
- **FAILED** — a current fact blocks reliable, secure, or commercial operation, or contradicts a rule the shop already states.
- **NOT VERIFIED** — not exercised. Absence of a test is not treated as a pass.

## Critical launch blockers

1. **PASS — the production project is on Vercel Pro.** On 9 December 2026 the signed-in team `grandtcg` showed Pro Plan for `grandmaster-tcg`. The billing cycle is 9 December 2026 to 9 January 2027. The upcoming invoice showed $20.00. Usage for that cycle showed $0.00 of the $20.00 included credit, 24 CDN requests, 93 kB fast data transfer, 0.04 GB-hours of function memory, 8.76 seconds of CPU, 20 function invocations, 110 kB fast origin transfer, 1 observability event, and 17 schedule firings. Spend Management has one team budget, All Metered Resources, at $0 of $200. The project budget on the project settings page is Off. Alerts at 50, 75, and 100 percent apply when a project budget is added. No add-on was purchased and no budget was changed. The billing page also shows a Flat Rate CDN section and an Observability Plus control that was already checked. Those were left as they were. Vercel’s pricing pages, read the same day, say Observability Plus is on by default for a Pro team created or upgraded on or after 3 April 2026, at $1.20 per million events and with no $10 base fee. One event this cycle is a fraction of a cent. Standard Observability is included. Flat Rate CDN’s lowest tier is included with Pro: 1 million CDN requests and 1 TB of transfer, at no extra charge. Higher tiers are $20, $100, and $300 a month. Current use is 24 requests and 93 kB, inside that included tier. Going over a tier moves the project to the next tier at the start of the next cycle. Neither product was purchased, disabled, or upgraded.

2. **IMPROVED — the operator is identified from the Companies House record.** On 10 December 2026 the live site states: “GrandmasterTCG is operated by GRANDMASTERTCG LTD, a company registered in England and Wales under company number 17621175. Registered office: 66 Paul Street, London, England, EC2A 4NA, United Kingdom.” The registered office is described as the company’s official address. It is not a shop, and it is not a returns address. No VAT number, ICO registration number, telephone number, or returns address was added. No separate customer-support inbox is configured. The existing order address stays where the terms and privacy notice already name it for a cancellation, a complaint, or a privacy request, and it is not presented as a new reply inbox. A solicitor still needs to confirm that this disclosure meets the Electronic Commerce regulations and the company identification rules. An accountant still needs to decide VAT. Data-protection questions, including any ICO registration, stay open. This is not a legal or tax opinion.

3. **PARTLY CHECKED — test-mode charges, refunds, and one dispute were measured. Production still has no orders.** On 9 December 2026 the test-mode shell showed livemode false. A £3.89 card payment succeeded with no application fee. Its balance transaction charged 32p, described as Stripe processing fees, and the net was £3.57. A full refund of £3.89 succeeded with a refund fee of 0. The test balance then showed £0.00 available and −£0.32 pending, so the processing fee was not returned. The published UK domestic estimate for that amount is 26p. This test card was not charged that domestic figure. A declined test card returned card_declined, and an unconfirmed payment stayed unpaid. A later £20.80 payment, for a £5 card and a £10 card with £2.90 postage each, succeeded with no application fee. Its balance transaction charged 86p and the net was £19.94. A £1.00 refund of that charge succeeded with a refund fee of 0, and the remaining £19.80 was then refunded, also with a refund fee of 0, so the 86p was not returned. A separate £3.89 card opened a dispute. Stripe withdrew £3.89 and charged a dispute fee of £20.00. The net of that dispute entry was −£23.89. Two Express test accounts were created. The shop’s existing Accounts v1 create call was rejected, and the dashboard switch that would allow it again was not changed. A £1 transfer was refused because the transfers capability is not enabled. The onboarding link returned to its refresh address without a form, so no bank account was added and no payout was sent. No webhook was registered. The test secret was not copied, and the live secret was not used. A full-access test key named sandbox-check was created and expired the same day, unused. The 19 November test key remains the only active test key.

4. **IMPROVED — the order templates reached the owner mailbox.** The domain stays verified on the free plan, and the Production key is unchanged. Six application templates were accepted by Resend and opened in that inbox: the buyer order, the seller dispatch notice, the tracking notice, the buyer refund, the seller refund, and the payout notice. Amounts were £3.90 for the buyer and £3.86 for the seller. None of the templates includes an order reference. A provider failure does not undo a payment, a stock claim, a tracking number, a refund, or a transfer. `lib/mail.ts` still returns without sending, and without an error the buyer can see, when the key is missing. No customer was emailed.

5. **NEEDS IMPROVEMENT — HMRC seller identity is described and not collected.** The terms say the shop may have to collect seller details and report qualifying sales. The account flow collects a display name, a business legal name, address, and contact when the seller chooses “business”, and Stripe identity for payouts. It does not collect date of birth, National Insurance number, or a company tax identifier for a platform report. GOV.UK’s seller guidance, read on 9 December 2026, says UK platform operators report seller income, with an exception when a goods seller makes fewer than 30 sales and receives less than 2,000 euros in a calendar year. There are 0 sales today. The collection and reporting process has to exist before a seller crosses that line. Source: https://www.gov.uk/guidance/selling-goods-or-services-on-a-digital-platform. An accountant should design the report. This review does not say the shop is already required to file.

## High-priority improvements

6. **NEEDS IMPROVEMENT — the project is confirmed on the Free plan.** On 9 December 2026 the signed-in organization showed Free Plan, one project, Nano compute, and a healthy database in West EU (Ireland). The billing cycle is 18 November 2026 to 18 December 2026. Usage was under the included quota: database 27.82 MB of 0.5 GB, file storage 0 of 1 GB, egress 0.011 GB of 5 GB, and 2 of 50,000 monthly active users. The spend cap is on, so extra usage is not billed; if a quota is passed the project can become unresponsive or read-only. Scheduled backups are not included. The backups page says “Free Plan does not include project backups” and offers Pro for up to 7 days. The published Free plan still pauses a project after a week without activity. Nothing was purchased and the plan was not changed. A shop that can pause, or lose the ability to restore, is not ready to take orders until that is decided.

7. **NEEDS IMPROVEMENT — the 44 listings are still unmatched.** The English Destined Rivals and Ascended Heroes printings are stored. All other languages and Scryfall stay paused. All 44 catalogue reviews remain pending, and none of the 44 listings is linked. A local comparison on 8 December 2026 suggested each title matches one English TCGdex card by set and collector number. Those suggestions were not approved. Until an administrator approves them one by one, the live listings do not use a catalogue identity.

8. **NEEDS IMPROVEMENT — artwork stays hidden, correctly, and the shop therefore has no catalogue pictures.** `TCGDEX_ARTWORK_DISPLAY_PERMITTED` is false. The MIT licence covers TCGdex database text, Copyright (c) 2021 TCGdex. It is not a Pokémon artwork licence. Seller photographs are what buyers see. Do not turn artwork on, and do not approve a match that would display a TCGdex image, until a licence exists.

9. **NEEDS IMPROVEMENT — Magic and every other non-Pokémon game stay manual.** Scryfall’s API page, read for Phase 6, points at the Wizards Fan Content Policy and does not give a separate permission for a commission marketplace. YGOPRODeck, the OPTCG API, lorcana-api.com, digimoncard.io, fabdb, and the Star Wars Unlimited endpoints were reviewed in Phase 6 and were not connected. No new provider with a publisher licence was found in this pass. Selling those games means the seller types the card and uploads both photographs.

10. **NOT VERIFIED — Google Search Console still has no property.** On 9 December 2026 the signed-in welcome page was opened three times. Each time the URL-prefix box contained `https://grandmastertcg.co.uk`, and each time the form that was submitted was the empty domain form. Google reported `Failed to add domain property "" (Invalid domain).` No property was created. DNS was not changed. The HTML-tag method is prepared in source and is not deployed. No token has been supplied, so no deployment is requested yet. The sitemap to submit after verification is `https://grandmastertcg.co.uk/sitemap.xml`. The next step is manual: Add a website, choose the URL prefix tab, confirm the field is `https://grandmastertcg.co.uk`, and press the Continue button directly under that field. Then choose the HTML tag. Do not use the Domain tab and do not submit the sitemap first.

11. **NEEDS IMPROVEMENT — one member owns every listing, and there is no public shop page.** All 44 listings belong to the signed-in seller. `/seller/grandmastertcg1` returns 404 because no `seller_profiles` row exists. The “No reviews yet” heading, the “GrandmasterTCG has not verified this seller” sentence, and the shop contact button therefore do not appear. A second test buyer does not exist, so messaging between two people, an offer, and a purchase were not exercised on the live site.

12. **PASS — buyer-facing stock now excludes an accepted offer.** `supabase/market-available-stock.sql` was applied once on 9 December 2026. The market page, offer list, facets, and rails use the copies that are not held. Seller inventory still shows stored stock. With 0 offers the live pages cannot show a reserved copy disappearing. That case passed on the local database, including two reservations, a failed checkout, a delayed hold, and an expired offer.

## Medium and low-priority improvements

13. **PASS — the live homepage says “listings”.** After commit `3d31e36` the popular-set buttons read “Ascended Heroes Pokémon 27 listings” and “Destined Rivals Pokémon 17 listings”. The split “listing s” text is gone. The line does not wrap.

14. **PASS — each live Add button names the card.** The accessible name is `Add {card} to the basket`. That was read on the live homepage for the first page of listings, including Yanma. The visible label stays “Add”. No button was clicked, so the basket was not changed.

15. **NEEDS IMPROVEMENT — the terms still name a shorter Pokémon language list than the sell form.** The live terms say English, Japanese, Chinese, Korean, French, or German. The sell form also offers Traditional Chinese, Simplified Chinese, Spanish, Italian, Portuguese, Indonesian, and Thai. That longer list was not deployed. `pt-br`, `pt-pt`, Dutch, Polish, and Russian stay disconnected. This is a wording alignment. It is not a claim that the terms are legally complete.

16. **NEEDS IMPROVEMENT — contact filtering is incomplete, and that is already disclosed.** Ordinary email addresses and telephone numbers are replaced with “[removed]”. “buyer at example dot com” is kept. HTML tags are removed. A plain web address stays as text and is not turned into a link. A long certificate number can be removed by the telephone rule. The privacy notice says the filter does not catch every attempt.

17. **NEEDS IMPROVEMENT — a published review stays after a refund.** A new review cannot be added to an unpaid, cancelled, or refunded order. A review that was already saved keeps its stars if the parcel is later refunded or disputed. The count of paid sales that have not been refunded drops. A solicitor should say whether leaving that star in the public average is the right presentation under the CMA’s fake-review guidance. The technical rule is deliberate and tested. Sellers cannot change the stars or delete the review. A moderator can hide it, and that hide is logged.

18. **PASS for the current Tracked 48 prices, with packaging excluded.** On 9 December 2026 Royal Mail’s Tracked 48 online prices matched the shop: Large Letter £2.90, Small Parcel £3.75, Medium Parcel 2kg £5.70, and Medium Parcel 10kg £7.55. The live terms, postage table, basket, and seller account now name Royal Mail Tracked 48 for a parcel of £75 or under, and they say a sleeve, a toploader, and an envelope are not included. Special Delivery still starts above £75, still uses the counter prices, and still covers £750, then £1,000 and £2,500 at the existing additions. No postage amount was changed. Tracked 24 costs more, so a seller who buys Tracked 24 pays the difference.

19. **LOW — PostCSS advisories sit under Next.js 15.5.29.** `npm audit` on 7 December 2026 reported GHSA-qx2v-qp2m-jg93, GHSA-6g55-p6wh-862q, GHSA-r28c-9q8g-f849, and GHSA-fxqj-rqcc-2cmp. The offered fix was Next.js 16. Visitors cannot submit CSS. The finding matters for any future tool that compiles untrusted CSS. Staying on Next.js 15.5.29 was a project decision. Do not upgrade as part of this audit.

20. **LOW — `supabase_admin` can still grant broad access to a future table that role creates.** Existing shop tables are locked down. Migrations must keep using the `postgres` role, enable row-level security, and grant only `service_role`. The permission audit enforces that after each migration.

## Payment testing

No Stripe test-mode key was copied, and no production Stripe setting was changed. The sandbox API keys page rendered once and showed a truncated `pk_test` publishable key. A later navigation was stopped by Stripe’s browser check. No secret was read, and no test clock, test card, test connected account, or live charge was created.

What passed again on 9 December 2026, without calling Stripe:

- `scripts/stripe-events-check.ts`. A finished webhook is skipped. A second delivery waits while the first is processing. A stuck event can be retried. A failed event stays incomplete until the work finishes. Only one of two claims can take a failed or interrupted row. Dispute events that arrive late do not undo a dispute that is already won. A withdrawal after a lost dispute is still applied. Two purchases of the last copy produce one winner and stock 0. Idempotency keys for transfer, reversal, refund, and reinstatement are stable. A parcel refund is that seller’s proceeds, commission share, and recorded Stripe fee. Two sellers in one order are refunded as two amounts, and those amounts add up to the order.
- `scripts/offers-check.ts`. Commission stays 3.5 percent with a £150 cap. `commissionOnBasket(1_000_000)` is 15,000 pence. Postage is outside the commission. An accepted offer uses the stored price. The payment window is 24 hours. A second checkout of an open hold is refused.

What the code does, and what remains **NOT VERIFIED** against Stripe:

| Flow | In the code | This review |
| --- | --- | --- |
| Buyer registration and seller Stripe onboarding | Supabase Auth. Payouts use Stripe Connect. Checkout refuses a seller who has no confirmed account. | NOT VERIFIED. No second account was created and Connect onboarding was not started. |
| One seller and several sellers | One Checkout Session. One parcel and one postage line per seller. | NOT VERIFIED. No session was created. |
| Accepted offer | Server price only. 31 minute Checkout expiry. 45 minute stock hold. | NOT VERIFIED on Stripe. Local offer tests passed. |
| Paid, failed, and abandoned Checkout | `checkout.session.completed` finalises. `expired` and `async_payment_failed` release the offer hold. Cancel returns to `/?checkout=cancelled`. | NOT VERIFIED. |
| Two buyers, one copy | Database claim. The local test leaves stock at 0 after one winner. | PASS in the local database test. NOT VERIFIED on the live shop. |
| Full and partial refunds | One refund per parcel, including that parcel’s commission share and postage. A second seller is a second refund. | PASS as arithmetic and idempotency. NOT VERIFIED as a Stripe refund. |
| Seller payout and reversal | Separate charge on the platform, then `transfers.create` to the connected account. A later refund uses `transfers.createReversal`. | NOT VERIFIED. The code does not use `transfer_data`, destination charges, or `on_behalf_of`. |
| Disputes | `charge.dispute.created` holds an unpaid parcel. Funds withdrawn, reinstated, won, and lost are ordered so a late event does not undo a newer one. | PASS as event rules. NOT VERIFIED with a Stripe dispute. |
| Duplicate and delayed webhooks | `stripe_events` plus the claim rules above. The webhook route is not rate limited. | PASS locally. The live table has not recorded a real event. |
| Commission and cap | 3.5 percent of card prices, postage excluded, cap £150. | PASS. |
| Postage | `parcelQuote`. Large Letter 290 pence for a thin raw card at or under £75. Special Delivery above that. | PASS against the code. NOT VERIFIED against a current Royal Mail tariff or a Checkout line. |

The fee section below separates what this account showed from Stripe’s published prices. The code takes the card fee off the seller after Stripe reports it, so a completed sale leaves the shop with the commission. A refund, a dispute fee, or a Connect account or payout fee that the code does not deduct can cost more than that commission. No fee, commission, or payout figure was changed.

## Catalogue readiness

**PASS — the twelve languages are the ones already checked against TCGdex.** English `en`, Japanese `ja`, Traditional Chinese `zh-tw`, Simplified Chinese `zh-cn`, Korean `ko`, French `fr`, German `de`, Spanish `es`, Italian `it`, Portuguese `pt` (Brazilian paper, not Pokémon TCG Pocket), Indonesian `id`, Thai `th`. A blank search uses English. The words “Chinese” and `zh` do not become English. Pocket, `pt-pt`, Dutch, Polish, and Russian are not connected.

**PASS — identities can separate printings.** The Phase 5 pilot stored English `base1-4` Charizard as Holofoil and 1st Edition with different source ids and identity keys, and stored no price. Japanese `PMCG1` stayed separate from English. A second import of the same cards did not add rows. That pilot was a local database.

**PASS — imports cannot continue by themselves.** English is selected and paused. Destined Rivals `sv10` and Ascended Heroes `me02.5` are the only selected sets, and both are marked synced. Every other TCGdex language is paused and unselected. Scryfall is paused. The catalogue sync row is paused, so the 08:00 route returns before it downloads cards. Preview, link, approve, and dismiss were not clicked.

**NEEDS IMPROVEMENT — the 44 pending rows.** Each is an English Pokémon common or uncommon from Destined Rivals or Ascended Heroes, Near Mint, with no collector number stored on the listing, which is why the queue says it was not matched. The suggestion file maps them by title. Approving them is a later decision. This review did not approve, dismiss, or link any row.

Storage, from the local measurements already in the production audit, not from a new download:

- 720 bytes per printing, including indexes, is the safeguard figure.
- Planning budget 500 MB, with 256 MB reserved for the shop. Ceiling 355,350 printings.
- One printing for each of the 165,930 card records counted on 8 December 2026 is about 114 MB. Two printings for every record is about 228 MB. A third full set of printings would be refused.
- The live database after messaging was 13,678,259 bytes. The catalogue tables are empty, so that figure is the shop without a catalogue.
- Artwork is not stored. Bandwidth for a text import is the TCGdex JSON at 30 requests a minute, shared by every worker, in slices of eight cards. A byte total for that JSON was not measured in this pass, so the transfer size of a full import is **NOT VERIFIED**. It is not a photograph mirror.
- Ten thousand short notifications used about 1.9 MB. One million short messages used 163,586,048 bytes including indexes. Those tables are empty in production.

**PASS for the approved English pilot, with the limits below.** On 9 December 2026 the production database was backed up to `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261209-132934.dump` (558,783 bytes) and restored into `gmphase16verify`. The shop fingerprints matched before any card was stored. The live Import button then failed before writing a row: the current importer sends a `variant` field, and `catalogue_cards` has no such column. The 539 English cards were stored with the same catalogue fields the importer is allowed to keep, without that extra field and without a price. Destined Rivals has 416 stored printings and Ascended Heroes has 485. Of the 901 rows, 307 are the normal printing, 343 are Reverse Holofoil, and 251 are Holofoil. `sv10-127` is normal and reverse. `sv10-200` is Holofoil only. Every row is English. No other set or language was stored.

The post-import backup is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-after-pilot-20261209-133859.dump` (610,846 bytes). Restoring it into `gmphase17verify` ignored 139 hosted-role errors and matched the shop: 44 products, 44 pending reviews, 0 chosen finishes, 0 linked listings, and the same four fingerprints. The restored database is 14,513,843 bytes. The catalogue table, including its indexes, is 1,171,456 bytes. There is no price column. A second insert of an existing source id was rejected by the unique index, and the row count stayed 901. The fetch used 541 requests to the TCGdex English API: 2 set lists and 539 cards. No other provider was called.

The public market still reports 44 groups and 44 listings. Croconaw still has stock 2 and is not linked to a catalogue row. The 44 reviews remain pending and Not selected.

Commit `1c9c870` is the production deployment on `grandmastertcg.co.uk`. The bulk importer omits `variant` before insert. `canMarkSetSynced` refuses to mark a set complete when the provider list is short, the read stopped early, or a card request failed. Public catalogue responses drop the TCGdex and Scryfall picture address. Seller photographs stay. No price is stored. The automated suite, both catalogue language database tests, TypeScript, and the production build passed before and after the push. No production SQL was run.

After that deploy, the public Murkrow search returned the three printings with the picture address and any price removed. The Holofoil card page has no image. The Yanma listing still shows the seller’s photographs. A seller search showed Normal, Reverse Holo, and Holofoil, and choosing Holofoil filled only the unsaved listing form. The collection search and the scanner showed both Ascended Heroes Croconaw printings from the shop catalogue. No collection card, wishlist row, or listing was created. The admin page still shows 44 reviews, all Not selected. English is the only selected TCGdex language, both of its sets are finished, and every catalogue language stays paused.

The isolated repeat test kept three English printings and one Japanese printing, updated them on a second import, and rejected a duplicate source id. Rolling the pilot back still means deleting only those 901 English rows and clearing the synced and selected flags on `sv10` and `me02.5`. That rollback was not run. Do not restore either dump into the live database.

## Legal and compliance

Confirmed technical facts are separated from the professional questions. This section does not say the site complies.

| Topic | What the site does today | Grade | Who decides |
| --- | --- | --- | --- |
| Terms | Long terms exist, dated with the shop rules, a cancellation form, England and Wales law, and `orders@grandmastertcg.co.uk`. | NEEDS IMPROVEMENT | Solicitor, because the legal name and address are absent and the Pokémon language list is shorter than the catalogue. |
| Privacy | Notice dated 9 December 2026. It covers accounts, orders, business seller details, messages, reviews, export, and the absence of automatic deletion. | NEEDS IMPROVEMENT | Data-protection adviser, for retention, account deletion versus tax records, and the earlier public read of business seller details. |
| Cookies | The notice says there are no advertising or analytics cookies. Sign-in keeps a session. Stripe’s cookies are on Stripe’s pages. There is no consent banner. | NOT VERIFIED as a cookie inventory | Adviser, on whether the session cookie is strictly necessary. No banner was added because none was verified as required. |
| Consumer rights | Business sales can be cancelled for 14 days after arrival. Faulty or misdescribed business goods are described as rejectable within 30 days. Private sales must match the listing. A model cancellation form is on the terms page. | NEEDS IMPROVEMENT | Solicitor, against the Consumer Rights Act 2015 and the Consumer Contracts regulations. The text is present. It has not been certified. |
| Business and private sellers | The seller chooses. The terms say choosing “private” does not decide the legal status. Business listings are supposed to show legal name, address, and contact before payment. The public market list omits those fields. The single-listing API returns them for a business listing. All 44 current listings are business listings. There is no private listing. The new seller-profile sentence says GrandmasterTCG has not verified the account type, and that page 404s because no profile exists. | NEEDS IMPROVEMENT | Solicitor. The listing line “a business seller” can be read as a status. The profile disclaimer is the clearer sentence and is not on screen. |
| Returns, refunds, cancellations | Untracked parcels refund after 5 days. Refund and dispute buttons exist before payout. After payout, the terms require the seller to repay where the law allows, and the code reverses the transfer when Stripe can. | NOT VERIFIED end to end | Solicitor for the private-seller distance-sale position. The 14 day business cancellation is written down. |
| FCA payment services | Stripe takes the card payment. The platform holds the funds and transfers the seller’s share later. | NOT VERIFIED | Solicitor. Whether an exclusion or Stripe’s authorisation covers this model is not decided here. The shop does not claim to be authorised. |
| HMRC platform reporting | Mentioned in the terms. The data fields for a report are not in the account form. | NEEDS IMPROVEMENT | Accountant. See blocker 5. |
| VAT | No VAT number is printed. | NOT VERIFIED | Accountant. |
| UK GDPR | Export of the signed-in member’s own messages and reviews exists. There is no automatic deletion. Orders are kept for tax. The public product API no longer returns business legal name, address, or contact. A past period when the public database key could read those columns is recorded for the adviser. | NEEDS IMPROVEMENT | Data-protection adviser. Do not claim a completed UK GDPR programme. The ICO fee is not recorded as paid. |
| Online Safety Act | Messages and reviews are user-to-user. Members can report a message or a review. An administrator can hide it with a written reason. Ofcom’s guide says providers must check whether the Act applies and complete an illegal-content risk assessment. No assessment is in the repository. | NOT VERIFIED | Solicitor, using https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/guide-for-services. |
| Fake reviews | A review requires a paid parcel that was delivered or marked received and not refunded. One review per buyer per seller per order. No seed reviews exist. Public averages are omitted when the count is 0. | NEEDS IMPROVEMENT | Solicitor, against CMA fake-review guidance (Digital Markets, Competition and Consumers Act 2024). The purchase check is a real control. The refund-after-publication rule needs advice. |
| Intellectual property and counterfeits | Terms prohibit counterfeit cards, fake slabs, proxies, and photos of a different card. Catalogue artwork stays off. Seller photos are the seller’s files. There is no automated counterfeit check. | NEEDS IMPROVEMENT | Solicitor for the artwork position, which is already conservative. Moderation of counterfeits is manual. |
| Business identification | Trading name and email only. | FAILED as a published identification | Solicitor. See blocker 2. |

## Website usability

Checked on https://grandmastertcg.co.uk on 9 December 2026. No listing was edited, no basket line was added, no checkout was opened, and no admin action was clicked.

| Page | Result |
| --- | --- |
| `/`, games, both set pages, Yanma listing, terms, privacy, login, signup, reset password, account, messages, reviews, offers, inventory, collection, scan, analytics, admin, moderation, catalogue, robots, sitemap, icon | HTTP 200 |
| `/games/magic`, `/browse/graded`, `/seller/grandmastertcg1` | HTTP 404. Empty games and a missing shop profile. Expected with the current data. |
| Search `/?q=Yanma` | One listing, the Yanma card, with a clear-filter control. |
| Homepage at 1,280 pixels | Scroll width 1,265. No horizontal overflow. Canonical `https://grandmastertcg.co.uk/`. Robots `index, follow`. 40 images, none missing an alt. Set filter had three options after load, including the two live sets. |
| Homepage at 390 pixels | Menu button replaces the wide navigation. Scroll width 390. No overflow. |
| Terms at 390 pixels | Scroll width 390. No overflow. Cancellation form is on the page. |
| Messages, reviews, moderation | Signed-in empty states from the Phase 12 check the same day. At 1,280 pixels the account column is 880. At 390 pixels the moderation reason field is 358 and does not overflow. |
| Tablet | A 768 pixel override did not become the layout width in this browser. The search page was then measured at 1,003 pixels with no overflow. A true 768 pixel tablet pass is **NOT VERIFIED**. |

**PASS** for the pages that returned 200 and did not overflow at 1,280 and 390, and for the live “listings” wording and named Add buttons. Checkout, a failed login, a photo error, and a second browser profile were **NOT VERIFIED** in this pass. Earlier phases already recorded a rejected text-file upload and a signed-out photo rejection.

### Conflicts between the twelve completed phases

- Buyer-facing search now uses the same free stock as checkout. Seller inventory still shows stored stock.
- Seller reputation and the clearer business disclaimer need a shop profile. None exists, so Phase 7’s public shop and Phase 12’s reputation do not show.
- The basket still holds one of the seller’s own listings and blocks paying for it. That protection works. It also means the only signed-in member cannot complete a test purchase of the live stock.
- The scanner is Beta, English only, and the catalogue it would match is empty. A scan does not create a listing by itself.
- Offers, messages, and reviews add no rows until someone uses them. They do not change the 44 listings.
- Order email is Resend. Message and review notifications are in-app only. The privacy sentence about Resend does not cover messages, and the message section says that.
- `robots.txt` allows `/` so Google can see `noindex` on account, admin, login, and message pages. Those URLs are not in the sitemap. That is intentional.
- The shop grid, the offer reservation, and the £0.99 stock of 1 are consistent only while no offer is reserved.

## Google and marketing readiness

| Check | Grade | Evidence |
| --- | --- | --- |
| Sitemap | PASS | `https://grandmastertcg.co.uk/sitemap.xml` returns 200. Phase 4 counted 53 URLs: home, terms, privacy, games, both sets, page 2, and 44 listings. No account, message, or admin URL. Re-fetched on 9 December 2026. It still has no message URLs. |
| robots.txt | PASS | `Allow: /` and the sitemap address. Private pages rely on `noindex`, which is present on messages, reviews, and moderation. |
| Canonical URLs | PASS | Homepage canonical is the bare origin. Phase 4 recorded self-canonicals on the game and set pages, and `noindex` for a combined filter. |
| Structured data | PASS with gaps | Phase 4 Rich Results Test on two listings found valid product, merchant listing, and breadcrumb items. `aggregateRating` is omitted when there are no reviews. `shippingDetails` and `hasMerchantReturnPolicy` were left out because postage is not one number. This review did not re-run Rich Results. |
| Search Console | NOT VERIFIED / not set up | No property on 8 December 2026. Two attempts today were rejected as an empty domain. |
| Titles and descriptions | PASS | Homepage title “GrandmasterTCG \| UK Trading Card Market”. Terms title “Terms and conditions \| GrandmasterTCG”. Listing titles include the card name. |
| Social previews | NOT VERIFIED on a social network | Open Graph title, description, and listing image were recorded in Phase 4. Facebook and X debuggers were not run. |
| Mobile performance | NOT VERIFIED today | Phase 4 Lighthouse, homepage: performance 99, accessibility 95, best practices 100, SEO 100. Listing: 100 in all four. The invalid table role was removed in a later deploy. Lighthouse was not repeated. |
| Accessibility of the current homepage | PASS for the two named fixes | Images have alt text. Popular sets say “27 listings” and “17 listings”. Each Add button’s accessible name includes the card. A full accessibility audit was not repeated. |

Organic traffic, without buying ads or changing DNS. The useful public URLs are the 44 listing pages, two set pages, the Pokémon page, and the English catalogue pages for the two imported sets. They can be submitted after Search Console verification. Titles already contain the card, the set, and the condition. There is no blog and no price guide. The imported card pages do not show TCGdex artwork. The 44 listings are not linked to those pages. Writing price-guide pages from TCGdex prices would copy data the shop has chosen not to store. That is not recommended here.

## Infrastructure and operating costs

Prices are the providers’ public USD or GBP figures on 9 December 2026. VAT is extra where the provider says so. No exchange rate was invented, so dollar prices stay in dollars. No plan was purchased. These are scenarios, not a quote.

Fixed platform, before any sales:

| Provider | Published price | When it becomes necessary |
| --- | --- | --- |
| Vercel Hobby | $0, 100 GB fast data transfer, 1 million function invocations, 1 million CDN requests, 4 CPU-hours. Commercial use is outside the terms. | It is already the wrong plan for a shop. Pro is $20 per month. |
| Supabase Free | $0, 500 MB database, 1 GB files, 5 GB egress, 50,000 monthly active users, pauses after a week idle. | Pro at $25 per month if the project is Free or if disk, files, or uptime require it. Micro compute is included via the $10 credit on one project. |
| TCGdex | Free, no key, 30 requests a minute in this app. | Stays free for text. Artwork is a licence question, not a TCGdex invoice. |
| Stripe | 1.5% + £0.20 per standard UK card, charged on the platform for this charge type. Connect “you handle pricing” adds £2 per active payout account per month and 0.25% + 10p per payout. | Only when a real charge or payout happens. |
| Resend | Free plan, confirmed 9 December 2026: 3,000 transactional emails a month and 100 a day. One domain is verified. One test used 1 of each allowance. | Before the first real order. The domain is already verified. |
| Domain and Companies House | Not priced. The domain already resolves. | A company filing is an accountant and solicitor decision. |

Illustrative monthly infrastructure, assuming Vercel Pro and Supabase Pro so the shop is allowed to trade and does not pause. Card fees are extra and depend on sales, not on registrations.

| Registered users | What is likely inside the published allowances | What can force a higher bill |
| --- | --- | --- |
| 100 | Pro floors: Vercel $20 plus Supabase $25. Database stays near 14 MB plus a small catalogue sample. Messages at the measured rate are a few megabytes even with thousands of short texts. 100 sign-ins are inside 100,000 monthly active users. | Seller photographs. Free file storage is 1 GB and Pro includes 100 GB then about $0.021 per GB. A seller uploading two 2 MB photos per listing reaches 1 GB at about 250 listings. |
| 1,000 | Same floors if each person visits occasionally and listings stay in the low thousands. 1,000 monthly active users are inside both auth quotas. | Photo storage and origin bandwidth. A full English catalogue text import, about 114 MB for one printing, still fits the 8 GB Pro disk. |
| 10,000 | Auth still inside the Pro quota of 100,000 monthly active users. | Function invocations and fast data transfer if the market is busy. Hobby would already have been invalid. Pro can buy overage. The $20 is a credit against some usage, not a cap. Watch the Vercel usage page rather than assuming the credit covers a marketing spike. |
| 100,000 | At the edge of Supabase Pro’s included 100,000 monthly active users. Extra users are $0.00325 each on the published Pro rate. | Database compute if the catalogue, messages, and orders outgrow Micro. One million short messages were 156 MB including indexes. One hundred million would be on the order of 15 GB and would need disk above the 8 GB included size at $0.125 per GB. Photo storage dominates before message storage does. Stripe Connect account fees, if “you handle pricing” is selected, are £2 for each seller who receives a payout that month. |

Catalogue population does not require a paid TCGdex plan. It requires disk for about 114 MB to 228 MB of text and a decision on artwork. It does not require storing TCGdex prices.

Payment processing is the cost that scales with turnover. On the published standard UK card rate, a £10 card payment costs about 35 pence before any Connect payout fee. The shop’s 3.5 percent is 35 pence, so on that example the commission and the card fee are similar, and the seller is the one the terms charge for the card fee. Above the cap, commission stops at £150 while the card percentage continues. An accountant should model the real card mix, including premium cards at 2.8% + £0.20.

## Security

| Finding | Grade |
| --- | --- |
| Row-level security, no `anon` or `authenticated` grants, service role without truncate, re-audited after each migration including messaging | PASS |
| Webhook signature checked before an event is stored. A bad signature was rejected in an earlier live check. | PASS |
| Rate limits on checkout, listing writes, messages, reviews, and reports. Webhook and both cron routes stay unlimited so Stripe and the schedules are not locked out. | PASS |
| Checkout and payout idempotency keys | PASS in local tests |
| Messages readable only by the two participants. Admin access to a reported thread is logged. | PASS in the application rules and the database permission test. NOT VERIFIED with two live members. |
| Public product API omits business legal name, address, and contact | PASS on 9 December 2026 |
| Business details on the single-listing response when the seller is a business | NEEDS IMPROVEMENT as a disclosure design. It is intentional so a buyer can read them before paying. |
| Seller account id in the public market, used to stop a self-purchase | NEEDS IMPROVEMENT. It is not an email. It is still an identifier. |
| Contact filter | NEEDS IMPROVEMENT. Documented as incomplete. |
| `supabase_admin` default privileges | NEEDS IMPROVEMENT for future tables. Current tables passed the audit. |
| PostCSS advisories in the build toolchain | NEEDS IMPROVEMENT. Not a visitor exploit in this shop. |
| Secrets | PASS for this review. No password, database URI, or Stripe secret was printed or committed. |
| Cookies and session | NOT VERIFIED as a full cookie inventory. |

No new production permission audit was run in this phase. The one after `trust.sql` on 9 December 2026 passed, and no migration has been run since.

## Competitor comparison

Figures below are copied from the provider’s own page on 9 December 2026, or are omitted. A blog summary was not used as a fee.

### Cardmarket

Sammelkartenmarkt GmbH & Co. KG, Berlin. The English general terms dated 26 November 2026 say Cardmarket arranges contracts and is not the seller, registration and buying are free, and the seller fee is withheld under a Fee Table. The Fee Table percentage was not visible in the help page text retrieved, so no seller percentage is stated here. The Trustee Service holds payment on tracked orders until the buyer confirms arrival. Help text says it applies above 25 euros and to a new seller’s first five sales. Cardmarket has a deep multi-game catalogue, wants, messaging, and professional sellers. GrandmasterTCG is stronger on a stated 3.5 percent cap, GBP checkout, UK-only postage quoted once per seller, purchase-gated reviews, and the collection and basket tools. GrandmasterTCG is weaker on catalogue coverage, number of sellers, and liquidity. Those gaps are the whole current catalogue.

### TCGplayer

Help Centre “TCGplayer Fees”, read on 9 December 2026. A Level 1–4 marketplace seller pays 10.75 percent of the order subtotal, capped at $75 per product, plus a transaction fee of 2.5 percent + $0.30. Pro and Direct schedules are different and higher or lower by product. TCGplayer is a US marketplace with a large catalogue, Direct fulfilment, and seller tools. It is not a UK checkout. GrandmasterTCG’s stated commission is lower. GrandmasterTCG has no equivalent of Direct, no US shipping, and no populated catalogue.

### CardTrader

https://static.cardtrader.com/en/pages/payments-fees-and-refunds, read on 9 December 2026. For subscriptions from March 2026 the page lists EU seller item fees of 5.3 percent and 7.3 percent, minimum 1 cent, and extra-EU fees of 7.0 percent and 10.0 percent. The page structure places the higher figure with CardTrader Zero. VAT is added to those seller fees. Buyer safeguard fees are a table of euro amounts by item value. CardTrader Zero is a warehouse programme. GrandmasterTCG has no warehouse and a lower stated headline commission than those Zero rates. CardTrader has EU catalogue depth and a stock-holding service this shop does not offer.

### eBay UK

Business seller fees, last updated 1 December 2026: https://www.ebay.co.uk/help/selling/fees-credits-invoices/fees-business-sellers?id=4809. Collectables and Toys & Games are each 10.9 percent of the total sale, including postage, plus £0.30 on an order of £10 or under and £0.40 above that, plus a regulatory operating fee of 0.35 percent. The official table does not publish a separate “trading card” percentage, so cards are not given a rate beyond the categories eBay lists. Private seller fees, last updated the same day: UK private sellers pay no final value fee or regulatory operating fee on ordinary domestic sales, with 300 free listings a month. Optional upgrades, extra listings, and overseas delivery still cost. eBay has auctions, buyer protection, and far more traffic. GrandmasterTCG has no auctions by design. Its 3.5 percent is lower than eBay’s published business rate and higher than eBay’s current private-seller final value fee of zero. GrandmasterTCG adds a structured condition, a per-seller postage quote, and purchase-gated reviews that eBay’s general marketplace does not centre on singles.

### Other UK shops

Magic Madhouse, Chaos Cards, and similar UK sites are retailers with their own stock. They were not treated as marketplaces and their prices were not copied. A feature comparison with a retailer would mix a shop account with a seller account.

### Where GrandmasterTCG is stronger

- Commission is 3.5 percent of the card price, capped at £150, and is not added on top of the buyer’s card price. Postage is outside that percentage.
- Checkout is GBP and UK addresses only. One postage charge per seller, including a mixed basket.
- Reviews require a completed paid parcel. Empty sellers show no invented average.
- Offers reserve one copy for 24 hours and do not reveal a private minimum.
- Collection tracking, basket optimisation, inventory tools, and a beta on-device scanner exist.
- Messages are private, text only, and absent from the sitemap.

### Where it is weaker or missing

- No second seller, no completed order, and no public shop profile.
- No populated catalogue and no licensed artwork.
- No warehouse, no international delivery, and no auction. Auctions were excluded on purpose.
- Seller tools that competitors advertise, such as TCGplayer Direct or CardTrader Zero, are absent.
- Hosting is on Vercel Pro. Search Console is not verified. Supabase is confirmed on the Free plan, with no scheduled backups.
- The fixed card fee is large relative to a 99 pence card.

## Prioritised launch checklist

Do these in order. Each line is a decision for approval, not work already done.

1. Instruct a solicitor on identification, consumer terms, private versus business sellers, the Online Safety Act, fake-review presentation after a refund, intellectual property, and whether the Stripe holding model needs any permission. Instruct an accountant on VAT and HMRC platform reporting. Instruct a data-protection adviser on retention, deletion, and the historic business-detail exposure.
2. Put the legal name and address on the terms when they are supplied. Do not invent them.
3. Vercel Pro is in place. Observability Plus is usage-priced and Flat Rate CDN’s included tier is already enough. A budget email does not stop spend. If a hard stop is wanted, set the team on-demand budget to about $20 past the included credit and turn on “Pause production deployments”. That pause takes the site offline after a short delay. Do not change the current $200 budget until that is approved. Confirm Supabase will not pause. Buy nothing else.
4. The owner-mailbox templates are delivered. A missing `RESEND_API_KEY` is still silent. No customer has been emailed.
5. Create a Stripe test-mode platform and two test accounts. Run the payment table above. Do not use the live secret.
6. Decide the English catalogue sample. Keep artwork off. Leave the 44 reviews pending until that sample is accepted.
7. Add an HTML Search Console check only after approval. Submit the sitemap. Do not change DNS.
8. The “listings” label, the named Add buttons, and the mobile collection layout are live on `3d31e36`. The terms language list is still only in the working copy. Deploy it only when that wording is approved.
9. Create one real shop profile only when a seller should be public, so “No reviews yet” and the unverified-account sentence can be seen.
10. Keep commission, postage code, the £150 cap, the £2,500 card cap, and the 44 listings unchanged until a separate decision.

## Finding index

| ID | Finding | Grade |
| --- | --- | --- |
| L1 | Vercel Pro for the production project | PASS |
| L2 | Legal name and address absent | FAILED |
| L3 | No completed payment, in test or live | NOT VERIFIED |
| L4 | Order templates delivered; a missing key stays silent | NEEDS IMPROVEMENT |
| L5 | HMRC seller fields not collected | NEEDS IMPROVEMENT |
| L6 | Supabase is Free, with no backups and a pause risk | NEEDS IMPROVEMENT |
| L7 | Catalogue empty, 44 reviews pending | NEEDS IMPROVEMENT |
| L8 | Artwork stays off | PASS |
| L9 | Non-Pokémon catalogues have no publisher licence | NEEDS IMPROVEMENT |
| L10 | Search Console property missing | NOT VERIFIED |
| L11 | No public seller profile and only one seller | NEEDS IMPROVEMENT |
| L12 | Buyer-facing stock excludes accepted offers | PASS |
| L13 | “listings” label on the live homepage | PASS |
| L14 | Add button names on the live homepage | PASS |
| L15 | Terms still name fewer Pokémon languages than the sell form | NEEDS IMPROVEMENT |
| L16 | Contact filter incomplete and disclosed | NEEDS IMPROVEMENT |
| L17 | Review remains after a later refund | NEEDS IMPROVEMENT |
| L18 | Postage matches Tracked 48 and names that service | PASS |
| L19 | PostCSS advisories in the toolchain | NEEDS IMPROVEMENT |
| L20 | Future `supabase_admin` grants | NEEDS IMPROVEMENT |
| P1 | Commission 3.5 percent and £150 cap | PASS |
| P2 | Separate parcel refunds and webhook idempotency | PASS |
| P3 | Simultaneous stock claim in the local test | PASS |
| P4 | Live or test-mode Stripe charge, refund, payout, dispute | NOT VERIFIED |
| C1 | Twelve Pokémon languages and paused imports | PASS |
| C2 | Printing identity in the local pilot | PASS |
| C3 | English storage measured on a local database, not imported | NEEDS IMPROVEMENT |
| G1 | Sitemap, robots, canonical, noindex on private pages | PASS |
| G2 | Rich Results and Lighthouse repeated today | NOT VERIFIED |
| U1 | Public and account routes return 200, except expected 404s | PASS |
| U2 | Desktop 1,280 and phone 390 do not overflow | PASS |
| U3 | Tablet 768 | NOT VERIFIED |
| U4 | Checkout and a second buyer | NOT VERIFIED |
| S1 | Permission audit after messaging | PASS |
| S2 | Public API omits business contact details | PASS |
| S3 | Cookie inventory | NOT VERIFIED |

The 44 listings, the 44 pending catalogue reviews, the 3.5 percent commission, the £150 cap, postage, and Stripe settings were left as they were. Phase 13 stopped there.

## Phase 14 — interface fixes live, the rest waiting for approval

9 December 2026. Commit `3d31e36` is on `main` and Vercel reported that deployment successful. It changes only the listing-count wording, the Add button names, and the collection layout under 700 pixels. No production SQL was run. No catalogue card was imported. No pending review was approved. No live or test Stripe charge was created. No DNS record was changed. No extra Vercel product was bought. Commission, the £150 cap, postage, and the Stripe charge-then-transfer design were not changed.

After the deployment, https://grandmastertcg.co.uk showed “27 listings” and “17 listings”, and the first page of Add buttons included the card name. At 390 pixels the homepage scroll width was 390. At 1,280 pixels it was 1,265. The deployed collection CSS stacks each row under 700 pixels and shows `.collection-label`. The collection itself has no cards, so a filled row was not on the live page. The public market API still reports 44 groups and 44 listings. A read-only catalogue request still returns 44 pending reviews, 0 catalogue cards, and all 12 Pokémon languages unselected and paused. No Import, Approve, Dismiss, Preview, Link, or finish button was clicked.

### Hosting and spend

The production project is on Pro, as recorded in finding L1. `vercel.json` was not edited. Keep payouts every 15 minutes. Keep the catalogue job daily at 08:00 while every language is paused. Move the catalogue job to every 15 minutes only after an English import is approved, then put it back.

Observability Plus is already on. Vercel’s current price is $1.20 per million events, with no monthly base fee. This cycle has 1 event. Flat Rate CDN’s included Pro tier is 1 million requests and 1 TB. This cycle has 24 requests and 93 kB. Do not buy a higher CDN tier. Do not turn either product off or on from here.

A spend budget sends alerts. It does not, by itself, stop usage. On Pro, the team budget counts usage beyond the $20 monthly credit. The control that stops further metered usage is “Pause production deployments”. It can take a few minutes, and it takes the site offline. Seats and monthly add-ons are outside the budget. The current team budget is $200, with $0 used, and the project budget is off. The lowest practical hard stop for this shop is an on-demand cap of about $20 past the included credit, with pause turned on. Leave the $200 figure until that change is approved.

### Payments

The local suite, TypeScript, and `npx next build` on Next.js 15.5.29 passed before the deploy. `scripts/launch-payments-check.ts` checks the commission and postage rules and refuses a live key. It does not call Stripe when no `sk_test` key is set. A 99p card is 3p. A £1 card rounds to 4p. A £2,500 card is £87.50. Two sellers at £2,500 each reach the £150 cap. Seven raw cards stay a Large Letter at £2.90. An eighth raw card, or five raw cards plus one graded card, is a Small Parcel at £3.75.

No `sk_test` key is on this machine. The sandbox platform profile, read 9 December 2026 without editing it, sets Stripe fee collection to the platform. That is the model in which the platform pays Stripe. The page did not show a card rate or the published £2 account fee. The pricing-tool Get started button was not clicked. The payment, refund, dispute, transfer, and payout tests against Stripe remain **NOT VERIFIED**. On a 99p card the published 20p fixed fee is more than the 3p commission. No live key was copied and no charge was created.

An isolated test needs a separate database and a test webhook. Do not point either at the production project. On this computer only:

1. Open https://dashboard.stripe.com/test/apikeys with Test mode on. The page must say Test mode.
2. Reveal the secret key. It must begin with `sk_test_`. If it begins with `sk_live_` or `rk_live_`, stop.
3. Set `STRIPE_TEST_SECRET_KEY` on this computer only. Do not add it to Vercel Production and do not commit it.
4. Create a new Supabase project, or use the local Postgres on port 5433 with a new database name. Do not use the production project. Apply the shop SQL there, not to production.
5. Add a webhook endpoint whose URL is the test app, not `https://grandmastertcg.co.uk`. Copy that endpoint’s signing secret only.
6. Create two Express accounts in test mode. Do not use the live account.
7. Register a test buyer, pay one seller, pay two sellers in one basket, pay an accepted offer, use card `4242 4242 4242 4242` for success and `4000 0000 0000 0002` for a decline, close Checkout for an abandoned payment, refund one parcel in full and one in part, reverse a transfer, and open a test dispute. Send the same test webhook twice.

A later test-mode shell measured the £3.89 charge and its full refund, a decline, an unpaid payment, a £20.80 charge and its refunds, and one dispute. Two Express test accounts were created, and a transfer was refused because the account cannot receive one yet. The separate database, the test webhook, the accepted offer, the stock change, the delivery confirmation, the payout, and a repeated webhook were not run. The fee section records the measured amounts.

### Catalogue

All 44 pending suggestions match an English TCGdex card by name, collector number, and set. None is a first edition. Every one has both a normal finish and a reverse finish. The listings do not store a finish, so none of the 44 is treated as normal or reverse. Nothing was approved. The two-set import is recorded above and did not link these reviews.

A local database of 2,000 short catalogue rows measured 851,968 bytes in total, 409,600 bytes of heap and 409,600 bytes of indexes, which is 426 bytes a row including indexes. Real names are longer, so 426 bytes is a floor. At that floor, 24,147 English cards stored as two finishes would be about 20 MB including indexes. The earlier planning figure of 720 bytes a printing is about 35 MB. Destined Rivals (`sv10`) is 244 cards and Ascended Heroes (`me02.5`) is 295. Together that is the 539-card English pilot. Those totals overlap: a card can have more than one printing, and both sets contain holofoil cards. Artwork, prices, and the other languages stay off or paused.

`supabase/catalogue-finish.sql` was applied once, in its own transaction, on 9 December 2026. It adds `chosen_finish` with only `''`, `normal`, or `reverse`. Empty means not chosen. After it ran, all 44 values were still empty, all 44 reviews were still pending, and none was linked. The live admin screen shows “Not selected.” on all 44, with a Normal button and a Reverse Holo button. Those buttons save a note only. They do not approve, import, or link. None was clicked. A blank catalogue finish is labelled Not selected. Normal, Reverse Holo, and Holofoil are named only when that printing is known.

### Search and indexing

Search Console is signed in and still has no property. Three attempts submitted the empty domain form. Google rejected each one. No property was created and DNS was not changed. Do not submit the sitemap until verification succeeds. The next step is the manual URL-prefix Continue described in finding 10.

Use the right-hand URL-prefix form, not the domain form:

1. Open https://search.google.com/search-console/welcome and choose Add a website.
2. In the URL-prefix box, type `https://grandmastertcg.co.uk`. Leave the domain box empty.
3. Press Continue on that URL-prefix form. The two Continue buttons sit side by side. The right-hand one belongs to the URL prefix.
4. Choose the HTML tag method and copy only the token.
5. Set `GOOGLE_SITE_VERIFICATION` for a later approved deploy. The source can print that token. It is not deployed, and no token exists yet.
6. After the tag is on the live homepage, press Verify.
7. Then submit `https://grandmastertcg.co.uk/sitemap.xml`.

### Reserved stock

`supabase/market-available-stock.sql` was applied once on 9 December 2026. It replaces the buyer-facing reads in `market_search`, `market_offer`, `market_text_ids`, `market_facets`, and `market_rails`. Seller inventory still reads stored stock. The production permission audit passed after this migration and again after the finish column. `market_available_stock` and `market_hold_counts` are security invoker. `anon` and `authenticated` cannot execute them. `service_role` can. The live shop still has 0 offers, so the homepage cannot show a reserved copy disappearing. The local test covered that case. Checkout already refuses to sell a reserved copy to anyone except the buyer who holds it.

### Legal questions still open

This is not legal, tax, or data-protection advice, and it does not say the site is compliant. The legal name, postal address, company number, and VAT number are still absent. They were not invented. The email on the site is `orders@grandmastertcg.co.uk`. A Vercel billing address was not copied here.

Still for a solicitor: identification and e-commerce disclosure, private versus business cancellation, whether holding funds and later transferring them needs anything beyond Stripe, the Online Safety Act for user-to-user messages, a review that stays up after a later refund, and intellectual property before any catalogue import.

Still for an accountant: VAT on the 3.5 percent commission and the Stripe fees, and HMRC platform reporting. Date of birth, National Insurance number, and a company tax identifier are not collected. The published exception is under 30 goods sales and under 2,000 euros. There are 0 sales.

Still for a data-protection adviser: the ICO fee, the lawful basis, retention against account deletion, and transfers to Stripe, Supabase, Vercel, and Resend.

### Still needs you

- Create the Stripe test key, a separate test database, a test webhook, and two Express test accounts. Do not use a live key. Run the test-mode payment and payout checks.
- Open Stripe in Test mode and confirm whether this account is “Stripe handles pricing” or “You handle pricing”.
- Use the right-hand Search Console URL-prefix Continue, then send the HTML token. Do not change DNS and do not submit the sitemap first.
- Approve the English two-set pilot before any import. The 44 reviews are still pending and Not selected. The sets also contain holofoil printings. Do not guess a listing’s finish.
- Supply the legal name, address, company number, and VAT position after a solicitor and an accountant have reviewed them.
- No further Resend DNS change is needed. Leave the three verified records below as they are. Do not buy a plan and do not send a customer email.
- Decide whether to lower the Vercel on-demand budget and turn pause on. The $200 budget was not changed.
- Decide whether to move Supabase off the Free plan before launch. The plan is confirmed, nothing was purchased, and the project has no scheduled backups.

## Phase 14 stock and finish — live

9 December 2026. Commit `80de71b` is on `main`. Vercel reported “Deployment has completed”. The database changes were applied before that deploy. Commission stays 3.5 percent with a £150 cap. The Stripe charge-then-transfer design, payout schedules, and the Vercel spend settings were not changed. No auction, payment, catalogue import, or paid service was added.

### Backup and migrations

A fresh custom-format backup was taken through the session pooler and restored into the new local database `gmphase15verify`. The file is `C:\Users\james\AppData\Local\gm-postgres\backups\grandmastertcg-20261209-130755.dump`, 555,953 bytes. The local restore cannot install Supabase’s vault extension or its hosted roles. The shop data matched the live database before either migration: 44 products, 44 pending reviews, 0 orders, 0 order items, 0 offers, 0 messages, 0 seller reviews, and 0 catalogue cards. The price, stock, photograph, and catalogue-link fingerprints were `78b04be1084eea40d3c9db9d6953cb95`, `6865fb8b7d2b651e9417c6142a8d8016`, `07e8aa2fec60f999577c7a0b34ada600`, and `12122e813d0e0aca9899de3a54d26c33`.

`supabase/market-available-stock.sql` then ran once and committed. The production permission audit passed. Both new functions are security invoker. Only `service_role` can execute them. `supabase/catalogue-finish.sql` then ran once in a separate transaction. The permission audit passed again. Every `chosen_finish` was still empty. The same counts and fingerprints were still true. TCGdex has 12 paused, unselected languages. Scryfall has 10 paused, unselected languages. The older local check databases were left in place.

### Rollback

Deploy the previous application, `b985db8`, before running `supabase/market-available-stock-rollback.sql`. That file restores the previous buyer-facing search functions and then drops the two helpers. It does not change listings, offers, prices, or payouts. `supabase/catalogue-finish-rollback.sql` drops `chosen_finish` only while every value is still empty. If any review has a saved finish, that file stops and leaves the column in place. Do not run either file unless the shop is being returned to the previous behaviour. Do not restore the dump into the live database.

### Live check

https://grandmastertcg.co.uk still shows 44 groups and 44 listings. The popular sets still read 27 listings and 17 listings, and the Add buttons still include the card name. Seller inventory still says 44 matching listings and shows stored stock, including Croconaw at 2 and Yanma at 1. Catalogue administration shows 44 reviews, each “Not selected.”, and 0 saved finishes. All 12 Pokémon language boxes are unchecked. Artwork and external prices stay off. No Normal, Reverse Holo, Dismiss, Import, Approve, Preview, or Link button was clicked.

### Limitations

The live shop has 0 offers, so the reserved-copy display was not visible on production. It was tested locally. A blank finish is Not selected. It is never labelled Normal unless the saved printing is the normal one. Holofoil is labelled only when a catalogue row is the holofoil printing. The 44 reviews do not offer a Holofoil button, because none of those cards is holofoil.

Postage prices are unchanged. The terms, postage table, basket note, and seller account now say Royal Mail Tracked 48 for a parcel of £75 or under, and they say packaging is not included. Special Delivery still starts above £75 and the compensation amounts are unchanged.

### Email verification

On 9 December 2026 the Resend account was already on the free plan. Transactional sending allows 3,000 messages a month and 100 a day. Marketing is also free. Nothing was purchased and Upgrade was not used. The domain `grandmastertcg.co.uk` was already Verified. Resend showed DNS verified on 24 November 2026, Resend Forge Ready, provider Wix, region Ireland (`eu-west-1`). Receiving was off. Sending is on. No DNS record was added or changed on that date. Receiving was turned on on 15 December 2026. The record and the inbox checks are in `GRANDMASTERTCG_FULL_AUDIT.md`.

These records are already published on `ns2.wixdns.net` and `ns3.wixdns.net`. Leave them exactly as they are:

1. TXT `resend._domainkey.grandmastertcg.co.uk` = `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDTcgiU9bYM+EPNyxqN7E56zbWuzvIbF7vAQZERavoHUDvhWCcfCVwmhdt54RvqY8Ypqm40vlMr8o6kPwpJ7rORkwTnkiNjQAKrY1/twdhh0DJIsUagVXfrxybbEOGxjvjaR5y91PDuopqsqsAc58OBsM/14O/jdKV61QcTQNiOHwIDAQAB`. Resend marks it Verified.
2. CNAME `rsend.grandmastertcg.co.uk` → `rsend-euw1.forge.rmta.net`. The name is `rsend`. Resend marks it Verified.
3. CNAME `send.grandmastertcg.co.uk` → `send.forge.rmta.net`. This is Resend Forge’s own sending name, and Resend marks it Verified. The target publishes SPF `v=spf1 ip4:52.3.252.119 ip4:44.222.39.36 ip4:199.249.231.0/24 ~all`. Do not add another record on `send`. A CNAME cannot share its name with an MX or a TXT record.

On 9 December 2026 the root had no TXT and no MX. `_dmarc.grandmastertcg.co.uk` stays `v=DMARC1; p=none;`. `orders.grandmastertcg.co.uk` does not exist. The apex MX added on 15 December 2026 is recorded in `GRANDMASTERTCG_FULL_AUDIT.md`.

A sending-only API key named `production-orders`, limited to `grandmastertcg.co.uk`, was created and saved as the Vercel Production value of `RESEND_API_KEY`. The value is not recorded here. The copy on this computer and the clipboard were removed. The two older Resend keys were left in place. `ORDER_FROM_EMAIL` is unset. `lib/mail.ts` already defaults the sender to `GrandmasterTCG <orders@grandmastertcg.co.uk>`, which is on the verified root domain, so a separate variable was not added.

Vercel production deployment `EhHc7r9fJxCeVg5Nkci6GBTJaekt` is Ready. It is a redeploy of the current `main` commit, “Record the live catalogue importer deploy and the checks that remain.”, with the new Production setting. The custom domain is `grandmastertcg.co.uk`. No application code changed in that redeploy.

One plain test was sent to the mailbox that owns the Resend account. Resend accepted it as message `01a25b26-fb64-77a4-a45e-42667c2cfa10`. The subject was “GrandmasterTCG order notification test”. The same message is in that inbox. Usage then read 1 of 3,000 for the month and 1 of 100 for the day.

The six application templates were then sent to that same mailbox only, with isolated figures and no production order. One card at £1.00, commission 4p, Large Letter postage £2.90, buyer total £3.90, and seller proceeds £3.86. The ship-to line was “Isolated test, Test Lane, Test Town, TE5 7ST, GB”. The tracking number was `ISOLATEDTEST0001`. Resend accepted all six. Each one was opened in the inbox:

| Template | Resend id | What the inbox showed |
| --- | --- | --- |
| Your GrandmasterTCG order | `01a25b34-f043-73e7-be15-a6199f1b4fea` | Payment received for £3.90. 1 × Isolated test card. Links to `/account` and `/terms`. |
| You have a GrandmasterTCG sale to post | `01a25b34-f0cd-7bba-9fdc-308b68161d85` | You receive £3.86. The synthetic ship-to address. Link to `/account`. |
| Your GrandmasterTCG parcel has a tracking number | `01a25b34-f14f-77a3-b361-f018d63f8269` | Royal Mail: `ISOLATEDTEST0001`. Link to `/account`. No Royal Mail tracking URL. |
| Your GrandmasterTCG parcel has been refunded | `01a25b34-f1c8-7cc1-b24b-29e8881dea10` | The five-day reason and the card line. No pound amount. Link to `/account`. |
| A GrandmasterTCG sale was refunded | `01a25b34-f242-7715-92da-b943ced6e2bc` | “You are not paid for this parcel.” No pound amount. Link to `/account`. |
| You have been paid for a GrandmasterTCG sale | `01a25b34-f2b9-7c02-8ef6-e8a91fcce4f6` | £3.86 has been sent to the Stripe payout account. Link to `/account`. |

None of the six includes an order id. The messages are plain text. A print view of the order email and of the payout email each fitted one sheet, with the long sentences wrapping and the links on their own lines. A phone-width browser was not used. No customer was emailed. The temporary sending key used for these six messages was deleted afterwards. The Production key `production-orders`, and the two older keys, were left in place. Usage after these six was not re-read.

A local check of `lib/mail.ts`, `lib/fulfillment.ts`, and the shipment route confirmed the order of work. Payment and stock are saved before the sale emails. The tracking number is saved before the tracking email. The transfer is recorded before the payout email. The refund finishes before the refund email. A thrown network error and an HTTP error from Resend are caught and do not undo those steps. `deliver()` does not inspect the HTTP status, so a rejected send is also ignored after the payment is already saved. When `RESEND_API_KEY` is missing, `deliver()` returns without sending and without an error the buyer can see. The privacy notice already says Resend sends order emails.

The front photograph of each of the 44 listings was reviewed on 9 December 2026. None is a holofoil picture. The reverse pattern is not clear enough in these photographs to choose Normal or Reverse Holo, so all 44 reviews stay Not selected. No finish was saved.

Stripe test charges, seller onboarding, refunds, disputes, transfers, payouts, and webhooks remain outstanding. The Connect profile now records that the platform collects Stripe’s fees, without a card rate on the page. Search Console, the legal name and address, a solicitor, and an accountant remain outstanding. Resend domain verification and the six owner-mailbox templates are done. The English two-set pilot is stored. The Supabase plan is confirmed as Free.

A later Search Console attempt on the same day selected URL prefix and entered `https://grandmastertcg.co.uk`. The Continue control associated with that field was not the control that submitted. Google returned “Failed to add domain property "" (Invalid domain).” That was the third empty-domain rejection. No property exists. The sitemap was not submitted and DNS was not changed. Further attempts in the narrow automation browser were stopped. The manual step is in finding 10.

### Reserved stock

`supabase/market-available-stock.sql` adds `market_hold_counts` and `market_available_stock`, then replaces the buyer-facing reads in `market_search`, `market_offer`, `market_text_ids`, `market_facets`, and `market_rails`. Seller inventory still reads stored stock. The market page joins one hold count for the whole result. The offers on that page use the per-listing helper. Both functions are security invoker. Execute is revoked from `public`, `anon`, and `authenticated`, and granted to `service_role`. Security definer is not used, because the search function already runs as the server role and a definer function would keep offer access if execute were later granted more widely.

The reserved buyer still pays through `take_listing_stock`, which ignores that buyer’s own offer. A failed checkout releases the checkout hold, and the accepted offer keeps the copy until it expires. A checkout that is still open keeps the copy after the offer deadline, so a delayed webhook does not free it. Basket optimisation subtracts the same reservation count before it offers a replacement. That application change is in commit `80de71b`.

A local database test passed for two reservations, a free copy, both reserved buyers, a failed payment, a delayed hold, and an expired offer. The existing concurrent-purchase test passed again. On local Postgres the page search took 18 ms at 1,000 listings, 57 ms at 10,000, and 366 ms at 100,000. A count of stored stock at 100,000 listings was 16 ms. The same count after subtracting holds was 35 ms. The temporary database was dropped. `supabase/market-available-stock-rollback.sql` restores the previous search functions and drops the helpers.

### Catalogue

All 44 pending card ids were read from TCGdex English. Each has normal and reverse, and no other finish. Blank remains a valid `chosen_finish`, so an uncertain review can stay unselected. The buttons do not approve or import. None was clicked. `supabase/catalogue-finish-rollback.sql` refuses to drop the column once a finish has been saved.

Destined Rivals `sv10` is 244 cards and Ascended Heroes `me02.5` is 295, which is the 539-card pilot now stored as 901 English printings. The set counts also include holofoil. `sv10-200`, Team Rocket’s Murkrow, is holofoil only and is stored as Holofoil. No price was stored. Artwork display stays off. The other eleven languages stay paused and unselected. The seller’s catalogue buttons name Normal, Reverse Holo, or Holofoil only when that printing is known. A blank or unknown finish says Not selected. The 44 listing photographs were checked and none was clear enough to select. Those reviews were not approved or linked.

### Postage

Royal Mail’s Tracked 48 page, read 9 December 2026, gives these online prices: Large Letter £2.90 up to 1kg, Small Parcel £3.75 up to 2kg, Medium Parcel £5.70 up to 2kg, and Medium Parcel £7.55 up to 10kg. The Post Office prices are £3.45, £4.70, £7.60, and £9.60. Those are the shop’s current figures. Large Letter depth is 2.5cm, which matches the 25mm rule. Tracked compensation is £75, which is why the shop changes to Special Delivery above £75. Special Delivery by 1pm, from Royal Mail’s page the same day, is £10.35 at the counter and £9.85 online for 100g with £750 cover. The extra £3 to £1,000 and £10 to £2,500 match the shop’s additions. The shop uses the counter price, so an online label does not cost more than the buyer paid.

Tracked 24 online is £3.90 for a Large Letter and £4.80 for a Small Parcel. A seller who buys Tracked 24 instead of Tracked 48 pays about £1 more than the buyer was charged. Signature and the 50p parcel collection are also extra. The postage figure is the label only. A toploader and a rigid envelope are not included. The live terms now name Royal Mail Tracked 48 and say packaging is not included. The prices, the £75 Special Delivery threshold, and the compensation amounts were not changed. A toploaded card was not moved to a Letter.

### Email, Stripe, and spend

`lib/mail.ts` returns without sending when `RESEND_API_KEY` is missing. That variable is set only in Vercel Production, not on this computer, and there is no env file. The six templates and the failure check are in the email section above. Leave `send.grandmastertcg.co.uk` pointed at `send.forge.rmta.net`. No paid plan was bought.

The sandbox Connect platform profile was opened in test mode. Stripe warned that the page shows settings which affect live mode, so nothing on it was edited. The page titles the rows as recommended defaults for the integration. It shows buyers purchasing from the platform, sellers paid individually, refund and chargeback liability on the platform, and that liability acknowledgement completed on 4 December 2026. Stripe fee collection is set to the platform. Account creation is onboarding hosted by Stripe, the dashboard is Express, and ongoing seller compliance is Stripe. The optional compliance acknowledgement was not clicked. The platform pricing tool still offers Get started and has no application fee of its own. Checkout does not set an application fee. Commission is kept by reducing the later transfer. Get started was not clicked. Plans and fees, still in test mode, showed a Radar custom plan of £0.08 per screened transaction, £0.75 per monthly active connected account, and £0.004 per abuse event. The Fees tab said there are no fees yet. No card rate and no £2 connected-account fee were shown. Connect overview showed £0.00 payment volume and 0 new accounts. The connected-accounts page offered Create and did not list a seller. One full-access test secret exists, created 19 November 2026, and its last-used value was empty. It was not revealed. The measured test charge, refund, decline, and unpaid payment are in the fee section below. Seller onboarding, a transfer, a payout, a dispute, and a webhook were not created. A test webhook must use a test URL, not https://grandmastertcg.co.uk, and a separate database. No live key was used and no live setting was changed. Stripe’s published UK pages still say standard cards are 1.5% + 20p, and the platform-pays model is £2 per monthly active connected account plus 0.25% + 10p per payout. Those published figures are not this account’s invoice.

A Vercel budget sends alerts at the thresholds you set. It does not stop usage. Pause production deployments does stop further metered use, after a short delay, by taking the site offline. While it is offline, a buyer cannot pay, Stripe cannot deliver a webhook until it retries, and the payout schedule does not run. A transfer Stripe has already created is not undone by the pause. Stripe retries webhooks for a limited time, so a pause of a few minutes can be recovered and a long pause can leave a paid order unrecorded until the event is replayed. Do not turn pause on without approving that risk. The $200 budget was not changed.

The existing automated tests, including the concurrent-offer test, passed again after the pilot. The two catalogue language database tests passed. TypeScript passed. `npx next build` passed on Next.js 15.5.29. The 44 listings, their prices, stock, photographs, and catalogue links were not changed. The 44 reviews stayed pending and unselected. The import did not change database functions, so the earlier permission audit was not run again.

## Who pays the Stripe fee

Read on 9 December 2026 from the payout code and the sandbox profile. Nothing was changed. No charge was created, so the card rate below is not this account’s measured rate.

The terms say the seller pays Stripe’s real card fee, and the shop keeps 3.5 percent of the card prices. The sandbox platform profile says Stripe fee collection is the platform. Both describe the same checkout. The buyer pays the platform. Stripe deducts its fee from the platform balance. `applyStripeFee` then reads `balance_transaction.fee` and subtracts each seller’s share from that seller’s proceeds before the transfer. The shop remains the Stripe customer. The seller pays the card fee only when that fee has been stored and it fits inside the proceeds.

`createPendingOrder` sets proceeds to the card prices, minus that seller’s commission, plus that seller’s postage. Commission uses `commissionOnBasket`: 3.5 percent of the card prices in the basket, postage excluded, capped at £150, rounded to the nearest penny. The transfer in `paySeller` is the proceeds after the fee share. The fee is split by `proceeds_pence + commission_pence`, which is each seller’s cards plus postage. The largest fractional penny is allocated first. A share is capped at that seller’s proceeds. Any remainder stays with the platform. Checkout does not set `application_fee` or `transfer_data`. The later transfer uses `source_transaction`.

The account did not show a card rate, a £2 connected-account fee, or a payout fee. The Fees tab said there are no fees yet. Plans and fees did show a Radar custom plan: £0.08 per screened transaction, £0.75 per monthly active connected account, and £0.004 per abuse event. No payment has been screened, so it is not known whether the 8p is inside `balance_transaction.fee`. If it is, the code deducts it from the seller. The £0.75 is a monthly account charge. The code does not deduct it. Stripe’s published UK pages, read the same day, say standard cards are 1.5% + 20p, refunds do not return that processing fee, “Stripe handles pricing” adds no platform account or payout fee, and “You handle pricing” is £2 per monthly active connected account plus 0.25% + 10p per payout. Those published Connect amounts were not on this account’s pages.

The table uses the shop’s postage and commission code for one raw card and one seller. The card fee column is the published 1.5% + 20p on the buyer’s total, rounded to the nearest penny. It is an estimate. At £75 or under the parcel is a Large Letter at £2.90. Above £75 it is Special Delivery by 1pm, £10.35 up to £1,000 cover and £20.35 at £2,500. A completed sale leaves the shop with the commission, because the estimated card fee is taken from the seller. The payout-fee column applies the published 0.25% + 10p to the transfer and is not a measured charge. The refund column is what the shop loses if the parcel is refunded in full and Stripe keeps the processing fee: the buyer is refunded the card price plus postage, the seller returns only the net proceeds, and the commission goes back inside that refund.

| Card | Postage | Buyer pays | Commission | Estimated card fee | Seller receives | Shop keeps | Shop if the published payout fee applies | Shop loses on a full refund |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| £0.99 | £2.90 | £3.89 | £0.03 | £0.26 | £3.60 | £0.03 | −£0.08 | £0.26 |
| £5.00 | £2.90 | £7.90 | £0.18 | £0.32 | £7.40 | £0.18 | £0.06 | £0.32 |
| £10.00 | £2.90 | £12.90 | £0.35 | £0.39 | £12.16 | £0.35 | £0.22 | £0.39 |
| £25.00 | £2.90 | £27.90 | £0.88 | £0.62 | £26.40 | £0.88 | £0.71 | £0.62 |
| £50.00 | £2.90 | £52.90 | £1.75 | £0.99 | £50.16 | £1.75 | £1.52 | £0.99 |
| £100.00 | £10.35 | £110.35 | £3.50 | £1.86 | £104.99 | £3.50 | £3.14 | £1.86 |
| £500.00 | £10.35 | £510.35 | £17.50 | £7.86 | £484.99 | £17.50 | £16.19 | £7.86 |
| £2,500.00 | £20.35 | £2,520.35 | £87.50 | £38.01 | £2,394.84 | £87.50 | £81.41 | £38.01 |

A completed 99p sale does not, by itself, make the shop lose the estimated 26p card fee. On that estimate the seller receives £3.60 and the shop keeps 3p. The measured fee on this test card was 32p, so the same sale would pay the seller £3.54 and the shop would still keep 3p. The shop loses money on that sale when a cost is not deducted from the seller. A full refund costs the estimated 26p, which is more than the 3p commission. The published payout fee on the £3.60 transfer is about 11p, which would leave the shop 8p down. The published £2 monthly account fee, and the Radar £0.75 shown on the plans page, are each larger than the 3p commission and are not taken from the seller. None of those three has appeared on an invoice.

Two sellers, at £5 and £10, one raw card each, are one basket. Commission is 53p, split 17p and 36p by the card prices. Postage is £2.90 each. The buyer pays £20.80. The estimated card fee is 51p, split 19p and 32p by each seller’s cards plus postage. The sellers receive £7.54 and £12.22. The shop keeps 53p. Those shares add back to the buyer’s payment.

A dispute debits the platform balance for the payment first. `recoverPaidSellers` reverses the seller’s transfer, or records it against the next payout if the bank balance is short. `syncDisputeFee` reads the dispute balance transactions and adds that fee to the seller’s next payout, except for a parcel the shop sold itself. Until the seller sells again, or if the bank refuses the reversal, the platform balance carries the amount. On 9 December 2026 a test-mode dispute charged a £20.00 fee, described as a dispute fee, and withdrew the £3.89 payment. The net was −£23.89. That is one test-mode measurement, not a live invoice. No seller had been paid, so there was no transfer to reverse and the platform held the whole amount. Stripe’s pricing page confirms that card processing fees are not returned when a payment is refunded.

On 9 December 2026 the test-mode shell, with livemode false, took a £3.89 card payment. There was no application fee. The balance transaction fee was 32p, one Stripe processing fee, and the net was £3.57. The full refund was £3.89 with a refund fee of 0. Available balance stayed £0.00 and pending became −£0.32, so this test refund did not return the processing fee. The 26p figure in the table remains the published UK domestic estimate. It is not the fee this test card was charged. A declined card returned card_declined and created no charge. An unconfirmed payment of £3.89 stayed at requires_payment_method with £0.00 received. The same shell then took a £20.80 payment, livemode false and with no application fee. The balance transaction fee was 86p, one Stripe processing fee, and the net was £19.94. The published 51p estimate above is not the fee this test card was charged. The shop code, using that measured 86p and the weights of cards plus postage, splits it 33p and 53p. The sellers would receive £7.40 and £12.01. A second pass leaves those amounts unchanged, so the fee is not deducted twice. The transfers would be £19.41 and the shop would keep the 53p commission. Each whole-parcel refund is still £7.90 and £12.90, which add back to the £20.80. A £1.00 refund succeeded with a refund fee of 0, and the remaining £19.80 was refunded with a refund fee of 0. The shop’s refund function returns one seller’s whole parcel. It does not refund a chosen amount inside one parcel, and that function was not changed. A separate £3.89 card opened a dispute. Stripe withdrew £3.89 and charged £20.00. Two Express test accounts were created in test mode. Accounts v1 creation, which the shop uses, was rejected. The dashboard switch that would allow it was not changed, because that page can affect live mode. A £1 transfer was refused because the transfers capability is not enabled. Hosted onboarding returned to the refresh address without a form. No bank account was added and no payout was sent. No webhook was registered, and none points at the live site. The app was not pointed at a database. Local Postgres has no PostgREST interface, and no extra database project was created, so accepted offers, stock changes, delivery confirmation, and repeated webhook delivery were not written as application rows. The existing event check already blocks a duplicate event and lets only one retry claim a failed event. The public market still reports 44 listing groups and 44 listings. The test secret was not copied. A key named sandbox-check was created and expired unused. The 19 November test key remains the only active test key. After these tests the sandbox balance was −£23.89 available and £2.39 pending. Together that is −£21.50: the 32p and 86p Stripe kept on the refunds, the 32p on the disputed charge, and the £20 dispute fee. The live balance was not changed. Search Console is waiting for the HTML token.

The terms refund the buyer the postage, the shop’s fee, and that parcel’s share of the card fee. After the seller has been paid, the seller repays the amount paid to the seller, not the card fee again. Stripe kept the 32p and the 86p. The seller is therefore made whole and the shop bears the fee Stripe does not return. The terms do not say that in those words. The measured dispute fee is £20, and the terms put that fee on the seller’s next payout except for a parcel the shop sold. Until there is a next payout, the platform carries it. These are legal questions. No refund rule was changed.

The working copy puts the order id and parcel id on each transaction email, states the refunded amount, and adds the carrier’s own tracking link for Royal Mail, Parcelforce, Evri, DPD, UPS, DHL and FedEx. A phone-width preview of that text kept the order reference, parcel reference, Royal Mail link, £3.89 refund, and £0.32 fee on separate wrapped lines. The new text was not sent.

## Email delivery claim, 9 December 2026

Resend’s own documentation says an idempotency key is remembered for 24 hours. The same key and the same message return the original response and do not send a second email. After 24 hours the key can send again. A timeout, a 408, a 409, or a 5xx response is recorded as uncertain, because the message may already have been accepted. Those are not retried automatically. An administrator can check an uncertain message only inside those 24 hours, using the same key. A definite 4xx rejection, other than 408 or 409, is recorded as failed and can be sent later. Two workers cannot both insert the same key. The row does not store the recipient, the address, or the message. A missed email still does not undo a payment, refund, or payout.

The migration was applied on an empty local database and on the restored copy. Row level security is on. `anon` and `authenticated` have no privileges. `service_role` can select, insert, and update, and cannot delete or truncate. The permission audit passed on both local databases. A stock reduction of one card was rolled back, and the stock total stayed 48.

A fresh production dump was taken through the session pooler, `grandmastertcg-20261209-153427.dump`, 610,824 bytes. Restoring it into `gmemailpre` matched 44 products, 44 pending reviews, 901 catalogue cards, 0 orders, and the price, stock, photograph, and catalogue-link fingerprints. It was not restored into the live database. The live database then matched that restore. `supabase/email-deliveries.sql` was applied once. The production permission audit passed, and the same counts and fingerprints were unchanged.

## Accounts v1, 9 December 2026

The test-mode shell rejected `POST /v1/accounts` with Stripe’s message that Accounts v1 is no longer recommended for a new Connect integration, and that v1 creation has to be enabled in the dashboard if the integration needs it. Stripe’s migration guide says that setting controls only whether the platform can create accounts with `POST /v1/accounts`. Other v1 calls can continue. The shop creates Express accounts with that call, then uses account links and separate transfers. No connected seller account exists yet, so the first seller registration, in test or live, uses the call that was rejected. Enabling the dashboard switch was not done. Partner guidance says enabling it for test mode also enables it for live mode, so it is a live-mode setting. No application code was changed to Accounts v2. The two v2 test accounts could not receive a transfer, and their onboarding link did not open a form. A v2 migration would be a payment-architecture change and is not deployed.

## Refund and dispute model, 9 December 2026

There are no production orders, so 1%, 2%, and 5% are assumptions, not observed rates. The model uses 100 sales. The 99p case uses the measured 32p fee. The £10 case uses the published 39p fee, because that single basket was not charged. The dispute fee is the measured test-mode £20.00. One refunded 99p sale costs the shop 32p. One 99p dispute costs £20.32 if the seller transfer is reversed and the £20 is not collected from a later payout, or £23.86 if the £3.54 transfer also stays with the seller. At 5% of 100 sales that is £1.60, £101.60, or £119.30. The same 5% on the £10 case is £1.95, £101.95, or £162.75. A 99p seller’s £3.54 payout cannot clear a £20 dispute fee. About six further 99p payouts would, and the terms keep new listings off while it is unpaid. If the seller does not sell again, the platform keeps the loss. A planning cash buffer of £200 covers the 5% case above for 100 sales. It is not an accounting provision. No refund rule was changed. Search Console is still waiting for the HTML token.

## Accounts v2, local only, 9 December 2026

This is not deployed. No production SQL was run, no live Stripe setting was changed, and the Accounts v1 creation switch was not enabled. The live site still uses the Accounts v1 create call that Stripe rejected. The 901 printings, 44 listings, and 44 pending reviews were not changed. Commission stays 3.5 percent of the card prices, capped at £150. Postage and the payout schedules were not changed.

`lib/connect-account.ts` builds the Accounts v2 request from Stripe’s marketplace guide. A new seller is `POST /v2/core/accounts` with Stripe-Version `2026-11-18.preview`, country `GB`, an Express dashboard, the recipient configuration, and `stripe_balance.stripe_transfers` requested. `fees_collector` and `losses_collector` are both `application`, so the platform still pays Stripe’s fees and still carries negative balances. The request does not set an application fee, a destination charge, or a payout schedule. Hosted onboarding is `POST /v2/core/account_links` with `account_onboarding` and `eventually_due`, which is the call that collects identity and the bank account. An existing seller still tries the Express login link first. The address returned to the browser must be `https` on `connect.stripe.com` or `accounts.stripe.com`. The response is the link only, not the account id.

`paySeller` still creates a separate transfer with `source_transaction`. Refunds, disputes, and transfer reversals were not rewritten. `ensureSellerBankDebit` still asks for `debit_negative_balances` through the existing v1 account update. If that write is rejected, it sends the same flag to `POST /v1/balance_settings` and does not set a payout interval. Neither write was confirmed against the sandbox in this session.

The admin page has a read-only Platform exposure section. It counts refunded parcels, the card fees recorded on those parcels, open chargebacks, and seller-debt markers already stored for a later payout. It can also show the Stripe balance for whichever key the server has, labelled live or test. It does not collect a debt, refund a buyer, or change who pays a fee. The £200 line is the planning estimate only.

The test-mode workbench was open and the account switcher said Test mode. `stripe accounts retrieve` with the account id was rejected because that shell does not take a positional id. `stripe get /v1/accounts/{id}` is not available in the browser shell. The API explorer lists Accounts v2, Account Links v2, and Balance Settings. Selecting Accounts v2 was covered by the workbench tray, so the request was not sent. No new charge, transfer, payout, refund, dispute, or webhook was created. The two existing test accounts were not changed. They still cannot receive a transfer until onboarding makes `stripe_transfers` active. No webhook points at the live site.

Stripe CLI 1.56.1 is installed. Supabase CLI 3.5.0 was downloaded to the local tools folder and its checksum matched. Rancher Desktop 1.25.0 is installed, with Kubernetes left off and telemetry off. Its first start failed with “Error registering WSL2 distribution”. WSL has no distribution. A Windows restart was not performed. Docker was not given a running engine, so `supabase start` was not run. No production credentials and no customer records were copied into a local project. There is no Stripe test secret on this computer, so the application could not call Stripe or receive a forwarded webhook.

These marketplace steps were not run through the application: two seller registrations, completed onboarding, payout eligibility, buyer registration, single-seller and multiple-seller checkout, an accepted offer, a stock reservation and reduction, a failed or abandoned payment, delivery confirmation, a seller transfer, a bank payout, a refund, a dispute, a transfer reversal, a duplicate or delayed webhook, and an order email. The earlier sandbox measurements remain separate from live pricing. The sandbox balance was not read again. The last reading was −£23.89 available and £2.39 pending, together −£21.50, all in test mode. The live balance was not read.

All 16 existing check scripts passed, including the new Accounts v2 request check and the permission checks inside the security and Stripe-event scripts. TypeScript passed. `npx next build` passed on Next.js 15.5.29 and generated 54 pages. The admin screen was not opened because this copy is not running against an isolated login, and the live admin does not contain it.

No paid subscription was added. Supabase remains the free project. Vercel was not changed. The £200 figure was not turned into a collected reserve.

Still for a solicitor, and not decided here: who bears a card fee Stripe does not return, and whether the terms should say so; if the bank refuses and the seller never sells again, whether the shop can keep listings off and pursue the dispute fee and any unpaid transfer; whether a 14-day cancellation changes who bears the fee; and whether Stripe’s platform liability is compatible with recovering only where the law allows and only the amount paid to the seller.

Still for an accountant: whether the unreturned fee is a cost of sale or a reduction of commission; what reserve is appropriate, because £200 is only the planning figure for the 100-sale illustration; VAT, with no VAT number on file; whether dispute losses must be tracked per seller; and confirmation that commission is on card prices only, not postage, and stops at £150.

Rollback, if this working copy is not wanted: restore `app/api/account/connect/route.ts`, `lib/seller-payout.ts`, `app/admin/page.tsx`, and `scripts/security-phase-check.ts` from commit `67f9602`. Delete `lib/connect-account.ts`, `lib/finance-report.ts`, `app/api/admin/finance/route.ts`, and `scripts/connect-account-check.ts`. Do not revert `app/layout.tsx` as part of that undo. No production row changes, so there is no database rollback. The two test accounts can stay; they cannot be paid until onboarding finishes. Uninstalling Rancher Desktop or the two CLIs does not affect the live site. A Windows restart may be needed before WSL can register a distribution. It was not done. Do not deploy this copy until the isolated shop and the sandbox checkout have both been run.

## Isolated Accounts v2 test, continued 9 December 2026

The Windows restart let the local stack start. Nothing in this section was deployed. No production SQL was run, no live Stripe setting was changed, and the live account was not selected. The live catalogue was not opened, so the 901 printings, 44 listings, and 44 pending reviews are unchanged.

WSL2 runs the existing rancher-desktop distribution. Kubernetes stays off. The Rancher Desktop application still does not start, because it misreads the WSL list. Docker 29.9.2 and Compose 2.32.4 run inside the distribution, and Supabase CLI 3.5.0 serves Auth, Postgres, and PostgREST on 127.0.0.1. The gitignored local env points at that API and at the named sandbox only. It does not contain the production database host or a live key. The local database has the shop schema and no catalogue rows, listings, orders, or offers. Its permission audit passes after the extra default grants added by the local Supabase install were removed. Those grants were not changed on the live database.

The Stripe CLI is authorised only for GrandmasterTCG sandbox, acct_1Ud6ML11j2oHmMDK. A balance read returned livemode false, with £2.65 available and nothing pending. That sandbox is separate from the live account's test mode, where the earlier fee measurements were taken. Webhook forwarding goes to the local app only. The signing secret stays in the gitignored env.

Two sellers and one buyer were registered with synthetic example.com addresses. Both sellers were created by the application with Accounts v2. Both are livemode false, country GB, and dashboard express: acct_1Uko7T11j2p4rb5c and acct_1Uko7l11j2MMnE7p. Neither can be paid yet.

Hosted onboarding opened on connect.stripe.com in test mode. The test phone number and the test code 000000 were accepted, and the business-type page was shown. The Continue button sits inside a Stripe frame, and the automated browser could not press it. Stripe will not accept the terms through the API, because Stripe collects those requirements. A v1 update of the person and bank account was refused. A v2 identity update for the first seller succeeded and stayed livemode false. That seller still needs a bank account and the terms date and IP. The second seller still needs the business URL, the person, the bank account, and the terms. The published test bank account was not stored. Payouts are disabled and transfers are inactive, so the shop will not accept a listing or a checkout yet.

These steps were not run, because onboarding is unfinished: one-seller and two-seller checkout, an accepted offer, a successful, declined, or abandoned payment, stock reservation and reduction, delivery confirmation, a transfer, a simulated bank payout, a refund, a dispute, a transfer reversal, a duplicate or delayed webhook, an order email, and a new measured fee. The 3.5% rate and the £150 cap were not exercised on a new charge. No new charge, transfer, refund, or dispute was created. Commission, postage, and the payout schedule were not changed.

All 16 existing checks passed. TypeScript passed. The production build passed on Next.js 15.5.29, with 54 pages. That build was made while the local env was present, so it must not be deployed. The built output does not contain the production database host or a live key.

The integration is not ready for production approval. The remaining block is the hosted onboarding Continue step, which a person has to press, and the checkout tests that follow it. The solicitor and accountant questions above are unchanged.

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

The sandbox does not offer the dispute test payment method, and raw card numbers are refused. The remaining sandbox seller balance was £0.00 available and £26.00 pending, so a payout was refused. The platform balance has no GBP bank account, and the pre-existing available amount must not be paid out as if it were this sale. Further sandbox testing of these five needs a decision to enable the sandbox dispute cards, or to wait until the pending £26.00 can be paid to the test bank and then reversed. That work was not started.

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

The seller balance in `seller_recovery` is the balance that counts once a seller has a row. Stripe is updated to match it. A new or reconnected Stripe account does not clear it, and a stale Stripe figure does not recreate a settled debt. Each change has one event key, so a repeated reversal or a payout deduction does not apply twice. An isolated database test ran two copies of the same reversal, then a reversal and a deduction at the same time. The balance was £26.00 once, then £27.00 after the £5.00 reversal and the £4.00 deduction. A seller repaid to £0.00 kept both history rows. `supabase/loss-prevention-rollback.sql` then turned the minimum off and left those rows, the outstanding balance, and both debt tables in place. It does not delete historical debt, including debts that have already been settled.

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
| Finance page after the full reversal | PASS | Reserved funds £27.50, counted once. Seller debt stays £40.00. Confirmed reversals stay £23.35. Pending recovery stays £0.00. Seller funds pending £0.00. Exposure £468.52. Stripe reads are present, not zero. |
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
