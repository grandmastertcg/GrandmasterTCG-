# GrandmasterTCG launch-readiness audit

9 December 2026. This is a review of the live site, the source on `main`, the production record in `GRANDMASTERTCG_AUDIT.md`, and the official pages cited below. The interface fixes are live on commit `3d31e36`. The reserved-stock search and the finish-selection screen are live on commit `80de71b`. No payment was taken. The approved English pilot for Destined Rivals and Ascended Heroes is stored. The 44 pending catalogue reviews were not approved or linked, and no extra service was bought.

Nothing in this report is a legal opinion, a tax opinion, or a claim that the shop is compliant. Items marked for a solicitor, an accountant, or a data-protection adviser stay open until that person advises.

## Grades

- **PASS** — checked in this review, or re-checked from a test that passed on 9 December 2026, and the behaviour matches the shop’s own rules.
- **NEEDS IMPROVEMENT** — the feature exists and is usable, and a specific gap should be closed before or soon after launch.
- **FAILED** — a current fact blocks reliable, secure, or commercial operation, or contradicts a rule the shop already states.
- **NOT VERIFIED** — not exercised. Absence of a test is not treated as a pass.

## Critical launch blockers

1. **PASS — the production project is on Vercel Pro.** On 9 December 2026 the signed-in team `grandtcg` showed Pro Plan for `grandmaster-tcg`. The billing cycle is 9 December 2026 to 9 January 2027. The upcoming invoice showed $20.00. Usage for that cycle showed $0.00 of the $20.00 included credit, 24 CDN requests, 93 kB fast data transfer, 0.04 GB-hours of function memory, 8.76 seconds of CPU, 20 function invocations, 110 kB fast origin transfer, 1 observability event, and 17 schedule firings. Spend Management has one team budget, All Metered Resources, at $0 of $200. The project budget on the project settings page is Off. Alerts at 50, 75, and 100 percent apply when a project budget is added. No add-on was purchased and no budget was changed. The billing page also shows a Flat Rate CDN section and an Observability Plus control that was already checked. Those were left as they were. Vercel’s pricing pages, read the same day, say Observability Plus is on by default for a Pro team created or upgraded on or after 3 April 2026, at $1.20 per million events and with no $10 base fee. One event this cycle is a fraction of a cent. Standard Observability is included. Flat Rate CDN’s lowest tier is included with Pro: 1 million CDN requests and 1 TB of transfer, at no extra charge. Higher tiers are $20, $100, and $300 a month. Current use is 24 requests and 93 kB, inside that included tier. Going over a tier moves the project to the next tier at the start of the next cycle. Neither product was purchased, disabled, or upgraded.

2. **FAILED — the operator is not identified on the site.** The terms say the owner’s legal name, postal address, and any company number or VAT number appear when they have been supplied. They have not been supplied, and they were not invented. Buyers and sellers currently see a trading name and `orders@grandmastertcg.co.uk` only. A solicitor needs to confirm which UK disclosure rules apply, including the Electronic Commerce regulations and any company or sole-trader trading-name rules. An accountant needs to decide VAT registration. The missing text is a launch blocker because the shop’s own terms promise it and because a buyer cannot see who they are contracting with.

3. **NOT VERIFIED — no card payment has ever completed.** Production still has 0 orders, 0 Stripe event rows from a real charge, and 0 seller transfers. The sandbox Connect profile was read on 9 December 2026 and was not changed. No test charge, refund, dispute, transfer, or payout was created. The test secret was not copied, and the live secret was not used. The payment code and the local tests below remain the evidence that exists.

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

Commercial observation, using Stripe’s published UK card price and the live £0.99 listings. https://stripe.com/gb/pricing/local-payment-methods lists standard UK cards at 1.5% + £0.20. On a 99 pence card, 1.5 percent is about 1.5 pence, so the fixed 20 pence is most of the processing cost. The shop’s commission on 99 pence is 3 pence (`commissionOnSale`). The terms say the seller pays Stripe’s actual charge and the shop keeps 3.5 percent of the card price. A solicitor and an accountant should confirm that split. The arithmetic shows a 99 pence sale does not cover the card fee out of the commission alone.

https://stripe.com/gb/connect/pricing offers two models. “Stripe handles pricing” bills connected accounts and adds no platform account or payout fee. “You handle pricing”, which Stripe describes as the marketplace model, is £2 per monthly active connected account that receives a payout, plus 0.25% + 10p per payout. The live dashboard was not opened, so which model this account uses is **NOT VERIFIED**. The code holds the buyer’s money on the platform and transfers later, which is Stripe’s “separate charges and transfers” pattern: https://docs.stripe.com/connect/charges.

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

Those steps were not run. They cannot be run until the test key, the separate database, and the test webhook exist.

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

On 9 December 2026 the Resend account was already on the free plan. Transactional sending allows 3,000 messages a month and 100 a day. Marketing is also free. Nothing was purchased and Upgrade was not used. The domain `grandmastertcg.co.uk` was already Verified. Resend showed DNS verified on 24 November 2026, Resend Forge Ready, provider Wix, region Ireland (`eu-west-1`). Receiving is off. Sending is on. No DNS record was added or changed.

These records are already published on `ns2.wixdns.net` and `ns3.wixdns.net`. Leave them exactly as they are:

1. TXT `resend._domainkey.grandmastertcg.co.uk` = `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDTcgiU9bYM+EPNyxqN7E56zbWuzvIbF7vAQZERavoHUDvhWCcfCVwmhdt54RvqY8Ypqm40vlMr8o6kPwpJ7rORkwTnkiNjQAKrY1/twdhh0DJIsUagVXfrxybbEOGxjvjaR5y91PDuopqsqsAc58OBsM/14O/jdKV61QcTQNiOHwIDAQAB`. Resend marks it Verified.
2. CNAME `rsend.grandmastertcg.co.uk` → `rsend-euw1.forge.rmta.net`. The name is `rsend`. Resend marks it Verified.
3. CNAME `send.grandmastertcg.co.uk` → `send.forge.rmta.net`. This is Resend Forge’s own sending name, and Resend marks it Verified. The target publishes SPF `v=spf1 ip4:52.3.252.119 ip4:44.222.39.36 ip4:199.249.231.0/24 ~all`. Do not add another record on `send`. A CNAME cannot share its name with an MX or a TXT record.

The root has no TXT and no MX. `_dmarc.grandmastertcg.co.uk` stays `v=DMARC1; p=none;`. `orders.grandmastertcg.co.uk` does not exist. Receiving stays off, so no root MX is required. No new DNS change is requested.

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

The sandbox Connect platform profile was opened in test mode. Stripe warned that the page shows settings which affect live mode, so nothing on it was edited. The page titles the rows as recommended defaults for the integration. It shows buyers purchasing from the platform, sellers paid individually, refund and chargeback liability on the platform, and that liability acknowledgement completed on 4 December 2026. Stripe fee collection is set to the platform. Account creation is onboarding hosted by Stripe, the dashboard is Express, and ongoing seller compliance is Stripe. The optional compliance acknowledgement was not clicked. The platform pricing tool still offers Get started and has no application fee of its own. The shop’s commission is set on the Payment Intent, and that page says a Payment Intent fee overrides the tool. Get started was not clicked. Plans and fees, still in test mode, showed a Radar custom plan of £0.08 per screened transaction, £0.75 per monthly active connected account, and £0.004 per abuse event. The Fees tab said there are no fees yet. No card rate and no £2 connected-account fee were shown. Connect overview showed £0.00 payment volume and 0 new accounts. The connected-accounts page offered Create and did not list a seller. One full-access test secret exists, created 19 November 2026, and its last-used value was empty. It was not revealed. No test charge, seller onboarding, refund, dispute, transfer, payout, or webhook was created. A test webhook must use a test URL, not https://grandmastertcg.co.uk, and a separate database. No live key was used and no live setting was changed. Stripe’s published UK pages still say standard cards are 1.5% + 20p, and the platform-pays model is £2 per monthly active connected account plus 0.25% + 10p per payout. Those published figures are not this account’s invoice.

A Vercel budget sends alerts at the thresholds you set. It does not stop usage. Pause production deployments does stop further metered use, after a short delay, by taking the site offline. While it is offline, a buyer cannot pay, Stripe cannot deliver a webhook until it retries, and the payout schedule does not run. A transfer Stripe has already created is not undone by the pause. Stripe retries webhooks for a limited time, so a pause of a few minutes can be recovered and a long pause can leave a paid order unrecorded until the event is replayed. Do not turn pause on without approving that risk. The $200 budget was not changed.

The existing automated tests, including the concurrent-offer test, passed again after the pilot. The two catalogue language database tests passed. TypeScript passed. `npx next build` passed on Next.js 15.5.29. The 44 listings, their prices, stock, photographs, and catalogue links were not changed. The 44 reviews stayed pending and unselected. The import did not change database functions, so the earlier permission audit was not run again.
