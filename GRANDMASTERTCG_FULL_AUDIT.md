# GrandmasterTCG full audit — corrected local preview, 10 December 2026

The redesign is deployed. Commit `6fbcbc9` is on `main`, and https://grandmastertcg.co.uk is serving Vercel deployment `dpl_3Puqbxw2CCmS8N25C4ShtsCt8aRw`. Nothing in this pass changed production data, live Stripe settings, commission, postage, refunds, payouts, legal pages, seller risk controls, or the minimum order. The English Pokémon catalogue import was not interrupted.

Commission remains 3.5%, capped at £150. Risk controls stay switched off. The minimum order stays off.

## Result

| Area | Result |
| --- | --- |
| Navigation at 768px, with Sign in and Basket still reachable | PASS |
| Menu appears before the desktop header is too wide (from 1100px down) | PASS |
| List view at 1024px | PASS |
| Filter sidebar becomes a drawer at tablet widths and still opens | PASS |
| Content width on 1440px and 1920px screens | PASS |
| Card grid cannot grow from the photograph’s intrinsic size | PASS |
| Overflow is fixed by shrinking and wrapping, not by hiding columns | PASS |
| Gold Add to basket, quantity, seller, price, condition, stock, postage | PASS |
| Existing basket (`gmtcg-basket`), not a second basket | PASS |
| Paused listings, vacation mode, and an accepted-offer reservation | PASS |
| Customers buying their own listings | PASS on the live site. The listing page and the basket both refuse it. Checkout was not started. |
| Front and back photograph enlargement | PASS. A live seller photograph opened at its full size. |
| Display titles no longer repeat number, set, rarity, and condition | PASS on the live site for the listing heading, page title, and market rows. One collector number written only in the stored name, such as 165/182, is shown in the number fact. A search suggestion and the own-listing basket sentence still use the stored name. Stored names were not rewritten. |
| Database product names were not rewritten | PASS |
| Grid and list views both remain | PASS |
| Searchable, collapsible rarity list | PASS |
| Human-readable filter chips | PASS |
| Language can be chosen before a game | PASS |
| Sorting, pagination, combined filters, and empty states | PASS |
| Chrome, every requested width | PASS |
| Edge, every requested width | PASS |
| Firefox | NOT VERIFIED. Firefox is not installed. |
| Safari | NOT VERIFIED. Safari is not installed. |
| Signed-in account, inventory, offers, messages, reviews, collection, and wishlist | PASS. Pages loaded. Vacation stayed off. No listing, offer, message, review, or collection row was changed. |
| Automated seller, collection, scan, offer, and shop checks | PASS |
| Genuine Stripe sandbox end-to-end tests | NOT VERIFIED. No test secret key is configured. |
| Isolated payment simulations | PASS. These are not Stripe tests. |
| Lighthouse on the local preview, homepage and a listing, desktop and mobile | PASS. The preview scored 100 in every category before deployment. |
| Lighthouse on the live site | NEEDS IMPROVEMENT. Homepage mobile is 98 and both desktop runs are 99 and 100. Listing mobile is 94, short of the 95 aim. Accessibility, best practices, and SEO are 100. |
| TypeScript and the Next.js 15.5.29 production build | PASS |
| Full automated check suite | PASS |
| Read-only production permission audit | PASS |
| Screenshots of the corrected preview | PASS |

## 1. Responsive layout

The header uses a compact Menu from 1100px downwards. Sign in and Basket stay on the first row. Search moves onto its own row. The filter column becomes a drawer from 1200px downwards. Opening it at a 1024px viewport showed a 360px drawer, Hide filters, the rarity control, and the language list. Page overflow stayed 0, and Sign in and Basket stayed inside the viewport.

The content shell is capped at 1440px. At a 1920px window the shell measured 1440px, with about 233px of space on the left. It was previously capped at 1180px.

List rows use shrinkable columns and wrapping text. Columns are not removed with `display: none`. Card tracks use `minmax(min(240px, 100%), 1fr)` and the cards themselves have `min-width: 0`, so a large photograph cannot widen the page.

A first measurement at 390px still overflowed by 34px. The category row’s minimum of 140px was forcing the page wider. That minimum is now `min(140px, 100%)`. After the rebuild, 390px overflow was 0 in both list and card view.

Chrome and Edge were driven separately, headless, against the local preview. Homepage list, homepage cards, and a listing page were measured at 320, 390, 430, 768, 1024, 1440, and 1920. Every combination had overflow 0. Sign in and Basket were inside the viewport on the homepage. Add to basket was inside the viewport on the listing page. At 768 and 1024 the Menu button was showing. At 1440 and 1920 the full desktop links were showing.

## 2. Product listing pages

A listing page now shows the card name on its own, then set, collector number, rarity, edition, finish, language, and condition as separate facts. The price is gold. The seller sentence names the private seller and says GrandmasterTCG is the marketplace, not the seller of the card.

The purchase control uses the existing `gmtcg-basket` localStorage key. Adding two copies of a three-copy listing wrote quantity 2 into that same basket. A one-copy listing offered only quantity 1. Postage for one raw card under £75 is still Large Letter at £2.90. That price was not changed.

These sale states were checked on the local database and then put back:

- A paused listing showed “The seller has paused this listing.” and had no Add to basket button. Pause was turned back off.
- Vacation mode showed “This seller is not taking new orders.” and had no Add to basket button. Vacation was turned back off.
- An accepted offer that had not expired showed “This copy is reserved.” and had no Add to basket button. That test offer was deleted.
- A listing with stock 0 showed “This listing is no longer in stock.” and had no Add to basket button.

The signed-in “you cannot buy your own listing” message was not seen, because the preview browser could not complete local sign-in. The checkout route still rejects a basket that contains the signed-in seller’s own listing, and it still rejects paused listings, sellers on vacation, and quantities above free stock. That code was not changed.

Front and back enlargement opened the local sample photographs. Both loaded. Escape closed the viewer. These samples are original geometric pictures used only so the local preview can enlarge a photograph. They are not catalogue artwork, and they were not uploaded to production.

## 3. Product presentation

Displayed names are calculated in the browser and on the server render. Stored product names were not updated. A stored name that also contains the collector number, rarity, set, game, and condition is shown as the card name, with those facts beside it.

Grid and list both remain. Card photographs use one aspect ratio. Stock uses “Only 1” when a single copy is left. Prices stay in gold.

## 4. Search and filters

Pokémon rarity is a collapsed “Rarity” button. Opening it shows a search box and at most 12 choices, with selected rarities first. The existing limit of 8 selected rarities is unchanged. The chip for a selected rarity reads “Common”, not an internal code.

With no game selected, the language list includes English, Japanese, Chinese, and the other catalogue languages. After One Piece is selected, the language list narrows to the languages that game uses. A combined One Piece, Singles, and English filter showed the chips “One Piece”, “Singles”, and “English”, then “No listings match those filters.” Sports cards showed the chip “Sports cards” and the same empty state. Sort by name, the page-size control, and an empty later page all still work. List and card views both stayed available.

## 5. Browser coverage that could not be finished

Chrome and Edge completed the layout measurements above. Firefox and Safari are not installed on this computer.

The registration form submitted from the preview. Local authentication then returned “Failed to fetch”, and no account was created. Because of that, these browser sessions were not completed:

- Seller registration and Stripe onboarding
- Creating and editing a listing while signed in
- Photograph upload from the account
- CSV import and export from the account
- Bulk inventory changes from the account
- Vacation mode from the account screen
- Collection and wishlist while signed in
- Offers and counteroffers between two accounts
- The scanner camera
- Two sellers offering the same card in the browser
- Cross-account access in the browser

The automated checks for seller tools, collection, card scan, card-scan OCR, and offers passed. Those checks exercise the code. They are not a substitute for the signed-in browser sessions above.

Vacation mode, a paused listing, and an accepted-offer reservation were verified on listing pages by temporarily changing the local database, as recorded above. Those rows were restored.

## 6. Payments

No live payment was created. No live Stripe setting was changed.

`STRIPE_TEST_SECRET_KEY` is not set, so the launch payment check did not call Stripe. It passed the local commission and postage assertions and printed that the Stripe test-mode API was not called.

The payment simulation check passed. It uses made-up responses inside the test. It is not an end-to-end Stripe test. These five cases remain unverified with Stripe:

- A dispute on a shop charge before transfer
- A dispute after transfer
- A reversal Stripe refuses because the balance is too low
- Seller debt deducted from a later live transfer
- A bank payout moving through pending, in transit, paid, or failed

## 7. Lighthouse

Lighthouse ran locally against the preview, in headless Chrome. It did not measure the live site.

| Page | Form | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- | --- |
| Homepage | Desktop | 100 | 100 | 100 | 100 |
| Homepage | Mobile | 100 | 100 | 100 | 100 |
| Listing | Desktop | 100 | 100 | 100 | 100 |
| Listing | Mobile | 100 | 100 | 100 | 100 |

On the desktop homepage, the largest contentful paint was 0.2s and cumulative layout shift was 0.003. Three insight audits scored 0.5 (unused JavaScript, legacy JavaScript, and render-blocking resources). They did not lower the category scores. These numbers describe the local production server, not grandmastertcg.co.uk.

## 8. Automated checks, types, and the build

`npx next build` completed on Next.js 15.5.29 after the final CSS change. The build type-checks the project. The full check runner then finished with `ALL_CHECKS_PASSED`, including the risk-control concurrency test. That test now records whichever of the two parallel sellers actually received the budget. Risk-control SQL was not changed, and the live switch was not turned on.

The read-only production permission audit was run from this computer against the live database. It passed. It only reads permissions. No production row was changed, and the password is not written here.

## Screenshots

Saved beside the project, and not committed:

- `design-review/fix-home-desktop.png`
- `design-review/fix-home-tablet.png`
- `design-review/fix-home-mobile.png`
- `design-review/fix-listing-desktop.png`
- `design-review/fix-listing-mobile.png`

## What changed

Display and layout only, plus the listing purchase control and two checks:

- `app/globals.css`
- `app/home-market.tsx`
- `app/listing/[id]/page.tsx`
- `app/layout.tsx` (theme colour and colour scheme only; an existing Search Console hook in the same file was already uncommitted and was left in place)
- `components/shop-frame.tsx`
- `components/listing-purchase.tsx` (new)
- `components/photo-zoom.tsx` (new)
- `lib/card-display.ts` (new)
- `lib/catalog.ts`
- `lib/market-query.ts`
- `lib/public-market.ts`
- `scripts/market-query-check.ts`
- `scripts/risk-concurrency-test.ts`

The local sample photographs in `public/review/` were not committed. Production photographs were not changed.

## Live verification, 10 December 2026

https://grandmastertcg.co.uk returned the black background and the theme colour `#0B0D10`. The market still showed 44 cards and 44 listings. Chrome and Edge were measured separately at 320, 390, 430, 768, 1024, 1440, and 1920. List view, card view, and a listing page each had overflow 0. The account control and Basket stayed inside the viewport. Add to basket stayed inside the viewport on the listing page.

Search suggestions returned a matching card. Sports cards showed the chip “Sports cards” and 0 listings. A combined Pokémon, English, Near Mint, and Common filter showed those words as chips and returned matching cards. Page 2 is available. A live front photograph enlarged at 791×1088. One raw card under £75 still quotes Large Letter at £2.90. Quantity followed the one copy in stock. The basket total for that card was £0.99 plus £2.90 postage, £3.89. Optimise basket ran. The signed-in seller’s own listing was refused in the basket and on the listing page. Checkout was not started.

Account, inventory, offers, messages, reviews, collection, and wishlist loaded in the new colours. Vacation stayed off. The administrator switches “Turn the minimum on” and “Turn seller limits and the risk budget on” were unticked and were not saved. Terms, privacy, contact, the sitemap, and robots returned 200. The company number 17621175 and the registered office remain on the terms and privacy pages. Commission on the homepage is still 3.5%, capped at £150.

The scanner page loaded. The camera was not started, so a live scan is NOT VERIFIED. A CSV download and a CSV import were not run, so those live actions are NOT VERIFIED. The automated CSV checks had already passed. A second customer account was not used, so cross-account access is NOT VERIFIED. Firefox and Safari are not installed. No Stripe test key was available, so no sandbox payment was made. No extra service was bought. Operating cost of this deployment is £0 beyond the existing Vercel plan.

Lighthouse on the live site:

| Page | Form | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- | --- |
| Homepage | Desktop | 97 | 100 | 100 | 100 |
| Homepage | Mobile | 93 | 100 | 100 | 100 |
| Listing | Desktop | 97 | 100 | 100 | 100 |
| Listing | Mobile | 94 | 100 | 100 | 100 |

Mobile performance is under the 95 aim because the largest contentful paint was about 3 seconds. That is not a functional regression. The collector number still sitting in some titles is recorded above as NEEDS IMPROVEMENT. Neither item required a rollback.

Before screenshots from the old light theme, and after screenshots of the corrected preview, are in `design-review/` and were not committed.

## Collector numbers and photograph loading, 14 December 2026

Commit `1b3e726` is on `main`. Vercel deployment `dpl_Edaw4foeqzwvNQDj7R8jcYR5tLrN` is Ready and https://grandmastertcg.co.uk serves it. The rollback commit for this change is `6fbcbc9`. The production deployment immediately before it was `dpl_3B3JTfucLbdM6Atv8HtWp3uF9xdt`.

Stored listing names, prices, and stock were not rewritten. No production SQL was run. Commission stays 3.5%, capped at £150. Postage for one raw card under £75 is still Large Letter at £2.90. The signed-in basket total for a £0.99 card was £3.89. Checkout was not started. Risk controls and the minimum order were not switched on. The catalogue import was not interrupted.

A live listing whose number field is empty showed the heading “Ethan’s Adventure” and the number fact `165/182`. The page title is “Ethan’s Adventure Destined Rivals 165/182”. The front photograph enlarged and Close dismissed it. The signed-in seller saw “This is your listing. You cannot buy it.” Search for Yanma returned one card titled Yanma and a “Search: Yanma” chip. The suggestion list still shows the stored name, including the number and set. Pokémon, English, Near Mint (NM), and Common filters showed those chips and 22 cards with short titles. The basket line for the seller’s own card uses the short name. The refusal sentence under it still uses the stored name. That is NEEDS IMPROVEMENT, not a rollback.

Live Lighthouse:

| Page | Form | Performance | Accessibility | Best practices | SEO | Largest contentful paint |
| --- | --- | --- | --- | --- | --- | --- |
| Homepage | Desktop | 99 | 100 | 100 | 100 | 0.3s |
| Homepage | Mobile | 98 | 100 | 100 | 100 | 1.0s |
| Listing | Desktop | 100 | 100 | 100 | 100 | 0.7s |
| Listing | Mobile | 94 | 100 | 100 | 100 | 2.9s |

Homepage mobile rose from 93 to 98. Listing mobile stayed at 94, so it remains NEEDS IMPROVEMENT. The photograph host does not offer a smaller file. No image-resizing service was added. No extra cost.

Before the push, `npx tsc --noEmit` passed, the check runner finished with `ALL_CHECKS_PASSED`, and a clean `npx next build` completed on Next.js 15.5.29.

## Rollback

For the 14 December collector-number deployment, the shop commit to restore is `6fbcbc9`. The Ready deployment immediately before this one is `dpl_3B3JTfucLbdM6Atv8HtWp3uF9xdt`. Check out `6fbcbc9` and push that commit to `main`, or promote `dpl_3B3JTfucLbdM6Atv8HtWp3uF9xdt` in Vercel. Do not force-push. Nothing in the production database needs reversing.

The earlier redesign rollback remains commit `85a67bc` and deployment `dpl_BuNzBZBEAbdUaxTWac5QMnUUMuky`. Risk controls, the minimum order, postage, refunds, payouts, and commission stay as they were. The solicitor’s review, the accountant’s review, and the data-protection review remain outstanding.

## Premium browsing, 14 December 2026

This pass is live. Commit `1fbc951f9ed92f7370d859ad1d33cbd43323ab1a` is on `main`. Vercel deployment `dpl_D41sCbTRfrVu3qfqYhWKzrwCZaMt` is Ready and aliased to https://grandmastertcg.co.uk. The Ready deployment immediately before it is `dpl_6Gjs6ETKErURf1GNhiwgmFLzYVyT`, which serves commit `d78f662`.

Before the push, the diff was limited to the browsing files. Sandbox data, credentials, the Search Console hook, and unrelated local files were left out. `npx tsc --noEmit` passed. The check runner finished with `ALL_CHECKS_PASSED`. A clean `npx next build` completed on Next.js 15.5.29. Homepage script size is 19.7 kB, and the first load is 192 kB. Commission stayed 3.5% with the £150 cap. No production SQL was run. No payment was created. The catalogue import, postage, refunds, payouts, risk controls, and the minimum order were left as they were.

https://grandmastertcg.co.uk now has one search. At a wide layout the header shows Singles, Graded cards, Sports cards, Sell, Collection, and More. More contains Scan a card, Wishlist, Messages, and Offers. At 390 pixels the bottom bar reads Home, Market, Sell, Collection, and Account, and the basket stays in the header. The homepage opened on the card grid, with short titles such as Ethan’s Adventure and Yanma, 44 cards, and the Pokémon tile “2 sets listed”. List view showed the same cards as rows, and Cards restored the grid. The commission line still reads “3.5% of the card price, capped at £150.”

Search for “Yan” returned one card titled Yanma, the chip “Search: Yan”, Save this search, and the existing stock-alert link. The suggestion still includes words that exist only inside the stored name, with the set and `002/182` on the second line. That remains NEEDS IMPROVEMENT.

The listing heading is Ethan’s Adventure. The front photograph enlarged and Close dismissed it. The back photograph has its own enlarge control. Postage for that card alone is Large Letter at £2.90. The signed-in seller saw “This is your listing. You cannot buy it.” More from this seller listed other in-stock cards at £0.99. The page says GrandmasterTCG does not authenticate cards. Completed sales still say none are recorded.

The signed-in basket held one card, Team Rocket’s Giovanni, grouped under the seller. Cards were £0.99, postage was Large Letter £2.90, and the total was £3.89. The optimiser was visible and says the basket stays unchanged until the buyer chooses Use this basket. Secure checkout was not used.

The seller account showed the three-step checklist, the catalogue section, and the preview. Nothing was submitted. Collection opened on the Wishlist tab and still says a valuation appears only when asked and only when completed sales exist. The scanner loaded with its beta warning. The camera was not started. Offers and messages both rendered. Offer settings loaded a listing selector. Messages showed no open conversations. No message was sent and no export was downloaded.

The light theme set the background to `rgb(244, 240, 230)` and the text to `rgb(22, 22, 22)`. Dark was restored, and the background returned to `rgb(11, 13, 16)`. `/manifest.webmanifest` names GrandmasterTCG, starts at `/`, uses `standalone`, and points at `/icon.svg`. The browser had no service-worker registration.

Chrome on the live site, with overflow measured from the page:

| Width | Horizontal overflow | Bottom bar | Notes |
| --- | --- | --- | --- |
| 320 | 0 | Shown | List rows were on screen. A row button was 56 by 48 pixels. |
| 390 | 0 | Shown | Labels were Home, Market, Sell, Collection, Account. |
| 430 | 0 | Shown | |
| 768 | 0 | Shown | |
| 1024 | 0 | Shown | The layout width was 1009 pixels. |
| 1440 | 0 | Hidden | The layout width was 1425 pixels. The card grid showed 24 cards. |
| 1920 | 0 | Hidden | The layout width was 1905 pixels. The content column was 1440 pixels wide. |

Two live captures were saved outside the repository: `live-home-390.png` shows the single search, the Light control, the basket, and the seller photograph of Ethan’s Adventure. `live-home-1440.png` was cropped by the browser panel and shows the hero, Singles, and the Pokémon tile “2 sets listed”. The width table above is the layout measurement.

Live Lighthouse, 14 December 2026, on https://grandmastertcg.co.uk:

| Page | Form | Performance | Accessibility | Best practices | SEO | Largest contentful paint |
| --- | --- | --- | --- | --- | --- | --- |
| Homepage | Desktop | 100 | 100 | 100 | 100 | 0.2s |
| Homepage | Mobile | 96 | 100 | 100 | 100 | 2.7s |
| Listing | Desktop | 100 | 97 | 100 | 100 | 0.6s |
| Listing | Mobile | 95 | 97 | 100 | 100 | 2.9s |

Listing mobile performance rose from 94 to 95. The only failed accessibility audit on the listing is colour contrast. The basket link on listing and account pages inherits `#d9d3c7` from `.mk-nav-actions a`, which overrides the dark text on the gold basket button. Lighthouse measured contrast of 1.41. The homepage basket is a button and scored 100. This is NEEDS IMPROVEMENT. The site still searches, lists, and opens the basket, so the deployment stays up. The photograph host still does not resize images. No image service was added. Extra cost is £0.

Firefox and Safari are not installed. A second signed-in account was not created. The live camera and CSV import were not exercised. The five Stripe sandbox payment cases remain unverified. No real payment was made. The solicitor’s review, the accountant’s review, and the data-protection review remain outstanding.

### Rollback for this deployment

Restore commit `d78f662` and push that commit to `main`, or promote deployment `dpl_6Gjs6ETKErURf1GNhiwgmFLzYVyT` in Vercel. Do not force-push. Nothing in the production database needs reversing. Commission, postage, refunds, payouts, risk controls, and the minimum order stay as they are. The earlier collector-number rollback remains commit `6fbcbc9` and deployment `dpl_3B3JTfucLbdM6Atv8HtWp3uF9xdt`. The redesign rollback remains commit `85a67bc` and deployment `dpl_BuNzBZBEAbdUaxTWac5QMnUUMuky`.

## Light theme, dark theme, and registration, 14 December 2026

This pass is live. Commit `0d3e0e74ea38306c51b51d3e8573fef8e622287b` is on `main`. Vercel deployment `dpl_xAQn6inwsU4BK5T1qCcjzpnUi8Dz` is Ready and aliased to https://grandmastertcg.co.uk. The Ready deployment immediately before it is `dpl_3P61Si6j2x9HpQPUAoEkTvXFoBqf`, which serves commit `64f706b`.

Before the push, `npx tsc --noEmit` passed, `scripts/auth-feedback-check.ts` passed, and the check runner finished with `ALL_CHECKS_PASSED`. A clean `npx next build` completed on Next.js 15.5.29. The commit contains the theme and registration files only. Sandbox data, credentials, the Search Console hook, and unrelated local files were left out. Commission stayed 3.5% with the £150 cap. No production SQL was run. No payment was created. Email confirmation, rate limits, postage, refunds, payouts, risk controls, the minimum order, and the catalogue import were left as they were.

### What was wrong

Light mode only replaced a few colours, so many pages kept dark surfaces and light text, or the reverse. Typed text in the registration fields could sit on a white field while the text colour stayed near-white. Error text used the muted colour, so a failure was hard to read. The listing basket link was measured on the live site at contrast 1.41: the nav link colour `#d9d3c7` beat the dark text on the gold button. Gold used as text on the light paper was about 1.85, below WCAG AA.

The registration button could stay disabled. A thrown network error on “Forgot password” had no `finally`, and a raw `Failed to fetch` was shown as the account error. An empty form could also look idle when the browser submitted it before the page script was ready.

### What changed

Colours now come from one set of variables on `:root`, with a light override on `html[data-theme="light"]`. Dark text is `#F5F5F5`, muted text `#D0D0D0`, and the page `#0B0D10`. Light text is `#161616`, muted text `#3f3a32`, and the page `#f4f0e6`. Gold buttons stay `#D4AF37` with `#0B0D10` text in both themes. Gold used as text becomes `#7a5a0c` in light mode. Errors use `#ffb4a8` on dark panels and `#8a2e24` on light panels. Success notes use `#22C55E` in the dark theme and `#0d6b32` in the light theme. Fields, placeholders, select options, the header, filters, the basket drawer, the admin desk, offers, the bottom bar, and the legal pages use those variables. The logo badge, the skip link, and the hero photograph well stay gold or dark on purpose.

The theme is stored as `gmtcg-theme` in local storage. A small script in the page sets it before the first paint, and another tab hears the storage event. Signing in does not clear it. The same Light/Dark control is on the shop, the account chrome, registration, sign-in, password reset, terms, privacy, contact, and the admin pages.

Registration checks the display name, email, and password before it contacts the account service. A name must be 2 to 40 characters, the email must contain a name and a domain, and the password must be at least 8 characters. Those messages are shown immediately and the button stays “Create account”. If the account service cannot be reached, times out, or returns an error, the page shows a readable message and the button is enabled again. “Forgot password” and password reset use the same recovery. Sign-out shows “Sign-out failed. Check your connection and try again.” when the call fails. Email confirmation, the password rules on the server, and the rate limits were not changed.

`app/layout.tsx` also still contains the uncommitted Search Console hook from the earlier verification work. A later commit of the theme should leave that hook out unless verification is meant to go live with it.

### Contrast that was measured

On the local production registration page:

| Text | Theme | Contrast |
| --- | --- | --- |
| Heading | Light | 17.80 |
| Label | Light | 11.09 |
| Field text | Light | 17.80 |
| Gold link | Light | 6.27 |
| Error | Light | 8.27 |
| Gold button | Both | 9.25 |
| Heading | Dark | 16.15 |
| Label | Dark | 11.41 |
| Field text | Dark | 17.85 |
| Gold link | Dark | 8.37 |
| Error | Dark | 10.35 |

The listing basket link, which was 1.41 on the live site, measured 9.25 in both themes locally: `#0B0D10` on `#D4AF37`. Filter selects and their options measured 17.80 in the light theme. Every checked pair is above the WCAG AA 4.5:1 line for normal text.

A headless Chrome pass opened the homepage, sign-in, registration, password reset, sell, account, collection, wishlist, messages, offers, admin, terms, privacy, and contact at 390, 768, and 1440 pixels, in both themes. Horizontal overflow was 0 on each. Two reported failures were the logo letter on its gold badge and the photograph caption on the dark hero stage. Both sit on a gradient or image, so the plain background colour the checker walked up to was the wrong surface. The caption is `#D0D0D0` inside the dark hero, and the logo letter is `#0B0D10` on the gold badge.

### The “Failed to fetch” registration error

The words “Failed to fetch” come from the browser when the account request does not complete. They are not a rejected password and they are not a disabled button.

The local account service was up. A direct call, outside the browser, created an isolated `@example.com` account and received a session, rejected a wrong password with invalid login credentials, signed in, and accepted a password-reset request. The local mail catcher had a message titled “Reset your password”. The test account was then deleted. Local email confirmation is already off in the local stack, so that successful signup returned a session. That setting was not changed. When the API returns no session, the page still says to check email and then sign in. Production confirmation was not changed and was not tried with a live email.

Chrome can open the local account health page when that address is in the address bar. A shop page on port 3000 cannot call the account service on port 54321, or the local mail catcher on its own port. The same page can call itself. Node and PowerShell can call the account service. The IDE browser and headless Chrome both stop at the cross-port call. A CORS preflight allows every origin and does not send `Access-Control-Allow-Private-Network`. Turning off the older private-network flags, and granting the `localNetworkAccess` permission, did not let the page through. This is a local browser restriction between loopback ports. It is not a validation bug, and it is not a reason to weaken confirmation, rate limits, or database rules. The live site calls the public account service, so this loopback block does not apply there.

In the browser, an empty registration shows “Enter a display name between 2 and 40 characters.” and the button stays “Create account”. When Chrome blocks the account call, the page shows “The account service could not be reached. Check your connection and try again.” and the button returns to “Create account”. An empty sign-in shows “Enter your email and password.” and the button stays “Sign in”.

The chosen theme survived navigation from registration to the homepage to a listing, and it survived a reload. A browser sign-in could not be finished because Chrome blocked the account call, so theme persistence through a completed browser sign-in was not seen. The sign-in code does not clear `gmtcg-theme`.

### Checks

`npx tsc --noEmit` passed. `scripts/auth-feedback-check.ts` passed. The shop check runner finished with `ALL_CHECKS_PASSED`. A clean production build completed on Next.js 15.5.29.

Local Lighthouse against that production server, not the live site:

| Page | Form | Performance | Accessibility | Best practices | SEO | Largest contentful paint |
| --- | --- | --- | --- | --- | --- | --- |
| Homepage | Desktop | 100 | 100 | 100 | 100 | 0.2s |
| Homepage | Mobile | 100 | 100 | 100 | 100 | 0.8s |
| Listing | Desktop | 100 | 100 | 100 | 100 | 0.2s |
| Listing | Mobile | 100 | 100 | 100 | 100 | 0.7s |
| Registration | Desktop | 100 | 100 | 100 | 63 | 0.2s |
| Registration | Mobile | 100 | 100 | 100 | 63 | 0.8s |

Registration scores 63 on SEO because the page is blocked from indexing. That is intentional. The listing accessibility score is 100 locally, so the 1.41 basket contrast is fixed in this build. The live listing remains 97 until this pass is deployed.

### Screenshots

Saved outside the repository, in the browser screenshot folder:

- `signup-light-mobile.png` shows the light registration page at 390 pixels, including “Enter a display name between 2 and 40 characters.”
- `signup-light-desktop.png` and `signup-light-tablet.png` show the same page at a desktop panel and at 768 pixels. The tablet capture is cropped by the panel. The page itself had no horizontal overflow.
- `signup-dark-mobile.png` shows the dark registration page at 390 pixels with the same error.
- `login-dark.png` shows “Enter your email and password.” under the gold Sign in button.
- `filters-light.png` shows the light filter drawer, with labels and dropdowns readable.

The dark desktop capture is only the page background. At 1440 pixels the card sits in the centre and the panel showed the margin. The layout width was 1425 pixels and overflow was 0.

### Not exercised

Firefox and Safari are not installed. The signed-in seller form, listing editor, collection, wishlist, messages, offers, and admin pages were scanned while signed out, so they showed their signed-out state. Checkout was not opened and no payment was created. The live camera and CSV import were not used. Production email confirmation was not sent. The five Stripe sandbox cases remain unverified. Commission stays 3.5% with the £150 cap. Postage, refunds, payouts, risk controls, the minimum order, production data, and the catalogue import were not changed.

### Live verification, 14 December 2026

https://grandmastertcg.co.uk loaded the existing signed-in account after the deploy. The account page showed Sign out, the basket count stayed 1, and the header showed the existing display name. The session was not signed out. A fresh password sign-in for that existing account was not repeated, because the password was not entered and signing out would have ended the session that had just loaded.

The light theme set the page to `rgb(244, 240, 230)` and the text to `rgb(22, 22, 22)`. On the account page the heading measured 15.90, a navigation link 5.60, and the basket link 9.25. Dark mode kept the basket link at 9.25. The light choice survived navigation from the account page to the homepage and then to registration. Dark, chosen next, survived navigation to sign-in and a later return to the account page. The homepage filter select measured 17.80 in the light theme. Sort options were readable. The homepage still says “3.5% of the card price, capped at £150.” It showed 44 cards.

An empty registration shows “Enter a display name between 2 and 40 characters.” and the button stays “Create account”. An empty sign-in shows “Enter your email and password.” and the button stays “Sign in”. Captures saved outside the repository: `live-signup-light.png` and `live-signup-dark.png`.

A separate browser, not the signed-in session, submitted a new registration to an isolated address on the existing mailbox. The account service answered “Signups not allowed for this instance”. The button returned to “Create account”. Signing in with that same unused address was rejected as invalid credentials, and the button returned to “Sign in”. The password-reset control then said the email was sent. Email confirmation was not reached, because the auth service refused the new account before a confirmation message. The Supabase CLI has no access token on this machine, so the Auth log page was not opened. The sanitised browser message is the finding. This refusal comes from the auth service, not from the theme commit. Rolling the site back would not turn new registrations on. The setting was not changed.

Chrome on the live site, with overflow measured from the page:

| Width | Page | Horizontal overflow | Notes |
| --- | --- | --- | --- |
| 390 | Homepage | 0 | Bottom bar labels were Home, Market, Sell, Collection, Account. Light theme. |
| 768 | Homepage | 0 | The layout width was 753 pixels. |
| 1440 | Homepage | 0 | The layout width was 1425 pixels. Filters opened. |
| 390 | Account | 140 | The signed-in heading is one long address and does not wrap. Access still works. |

The account heading overflow is a narrow-layout note. It does not block sign-in, and it is not a reason to roll this deployment back.

### Rollback for this deployment

Restore commit `64f706b` and push that commit to `main`, or promote deployment `dpl_3P61Si6j2x9HpQPUAoEkTvXFoBqf` in Vercel. Do not force-push. Nothing in the production database needs reversing. Commission, postage, refunds, payouts, risk controls, the minimum order, and email confirmation stay as they are. The earlier browsing rollback remains commit `d78f662` and deployment `dpl_6Gjs6ETKErURf1GNhiwgmFLzYVyT`. Leave the Search Console hook uncommitted unless that verification is meant to ship.

## Registration settings and the account heading, 14 December 2026

The production account service is the hosted project whose host is `xymgsqwyhsyeayeifhgg.supabase.co`. Registration was refused with “Signups not allowed for this instance” because “Allow new users to sign up” was off. No project note says that switch was turned off as a launch precaution. After approval, the switch was saved on. The public settings then reported `disable_signup` false, `mailer_autoconfirm` false, and the email provider on. Email confirmation stayed on.

Current production Authentication settings:

| Setting | Current value |
| --- | --- |
| Allow new users to sign up | On |
| Email provider | On |
| Confirm email | On |
| Phone, anonymous, and third-party providers | Off |
| Custom SMTP | Off |
| Emails that can be sent per hour | 2 |
| Sign-up and sign-in requests | 30 per 5 minutes per IP address |
| Verification requests | 30 per 5 minutes per IP address |
| Minimum time between emails to one user | 60 seconds, and only after custom SMTP is on |
| Minimum password length | 6 |
| Secure email change | On |
| Leaked-password rejection | Off, and only offered on the Pro plan |
| Site URL | https://grandmastertcg.co.uk |
| Allowed shop redirect | https://grandmastertcg.co.uk/** |
| Allowed redirect for password reset | https://grandmastertcg.co.uk/reset-password |

The allow list still has the Vercel project URLs and the mistyped wildcard `https://grandmstertcg.co.uk/**`. The real-domain wildcard was added, so a confirmation link may return to `/account`. The site URL was not changed. The shop form still asks for 8 characters. The service itself still accepts 6. No rate limit was changed. The existing signed-in account was left signed in, and its password was not changed.

Auth mail is still the built-in sender, `noreply@mail.app.supabase.io`, not the shop’s own mail service. One confirmation and one password reset use the whole hourly allowance.

A new account was created on an address already owned for this shop. The confirmation email arrived, the link confirmed the account and returned to `/account`, and that account could sign in and sign out. The password-reset email also arrived. Opening it reached `/reset-password` without a recovery session, so the password was not changed. The original password still signs in. A further reset email was refused by the 2-email hourly limit. Signing in with a new password is still outstanding until that allowance opens again, at about 23:52 UTC.

The account heading wraps. Commit `1b53f69`, deployment `dpl_14qqy3FeASoR2VjY9NSDkA5e9dtp`, is Ready. On the live signed-in account, the long address fits inside the page in light and dark mode. At 320 and 390 pixels it wraps onto two lines. At 768 and 1440 pixels it stays on one line. The first 320-pixel check still scrolled sideways because the bottom navigation and a listing row were wider than the screen. Commit `ff95964`, deployment `dpl_75twVCuqPjadCYZSo2erWW9fUuT9`, is Ready and removes that overflow. Rechecked live: overflow 0 in both themes at 320, 390, 768, and 1440. Registration at 320 pixels also had overflow 0, and the theme button switched the page. The existing account still loaded after both deploys.

`npx tsc --noEmit` passed. `scripts/auth-feedback-check.ts` passed. The check runner finished with `ALL_CHECKS_PASSED`. A clean `npx next build` completed on Next.js 15.5.29. Commission, postage, refunds, payouts, the catalogue import, and production database permissions were not changed. No payment was created.

## Recovery session, mail, and redirect list, 15 December 2026

The password reset email used Supabase’s `ConfirmationURL`. Opening that address is a GET to `/auth/v1/verify`, and that GET spends the one-time token before the shop can keep a session. The shop client uses the implicit flow, not PKCE. The reset page only called `getSession()`, so a missing fragment or an already-spent token left the page with nothing to save.

The fix is deployed. Commit `b2aefd4` is production deployment `dpl_8edhnVvTQowHmhrPnnc65FgdBpCZ`, Ready, and aliased to `https://grandmastertcg.co.uk`. A reset link that carries `token_hash` and `type=recovery` shows Continue and does not call the account service until that button is pressed. Continue calls `verifyOtp` with type `recovery`, removes the token from the address bar, and only then shows the password form. The form still requires 8 characters and a session. An `otp_expired` fragment says the link has expired. Any other error says the link is not valid. A page with no recovery link asks for a fresh email. The password form stays hidden until a session exists.

The live Reset password template now links to `{{ .SiteURL }}/reset-password?token_hash={{ .TokenHash }}&type=recovery`. Checked again after the mail work: it still contains `TokenHash` and does not contain `ConfirmationURL`. The signup confirmation template was not changed and still uses `ConfirmationURL`. Public settings still report signups on, email confirmation required, and the email provider on.

On the live reset page, an expired fragment showed the expired message, an `access_denied` fragment showed the invalid message, and a bare reset page asked for a fresh email. None of those showed the password form. A well-formed unused hash showed Continue and no form. Pressing Continue cleared the hash and showed the expired message, which is the code the service returns for a hash it will not accept.

The redirect allow list was checked again and the preview wildcards had returned. They were removed and the page was reloaded. The site URL is still `https://grandmastertcg.co.uk`. The only allowed redirects are `https://grandmastertcg.co.uk/account` and `https://grandmastertcg.co.uk/reset-password`. The existing signed-in account still has a session, the account heading still wraps, and the account page has no horizontal overflow at 320px or 1440px. That account was not changed.

Custom SMTP was turned on with host `smtp.resend.com`, port 465, username `resend`, sender `auth@grandmastertcg.co.uk`, and the name GrandmasterTCG. The authentication email cap is 3 per hour. The per-person gap is 60 seconds. Other rate limits were left as they were. The free Resend plan allows 100 emails per UTC day and 3,000 per month, shared with order mail. Three authentication emails an hour stays inside that shared allowance. No plan was bought. `send.grandmastertcg.co.uk` was not changed. The orders integration and its key were not changed.

`grandmastertcg.co.uk` is verified on the free Resend plan. A new key named `production-auth` has Sending access only and is restricted to that domain. The orders key, the shop key, and the onboarding key were left in place. SMTP authentication with the new key returned 235, and an empty Resend API call returned 422 rather than 401, before any customer email was sent. That key was then saved as the custom SMTP password. The auth log recorded `reloading api with new configuration` at 14:31 UTC. The sender, host, port, username, 3-per-hour cap, and 60-second gap were read back afterwards and were unchanged. No new `535` appears after that reload. The key is not in git, Vercel, this file, or chat.

A new customer was registered on an owned mailbox. The confirmation and the reset both arrived from GrandmasterTCG at `auth@grandmastertcg.co.uk`. Resend marks both Delivered. The older order-payment email is still in the Resend log and was not changed. The test used two of the three hourly sends. A fresh over-limit send was not made. Earlier the same day, before this key was saved, the same 3-per-hour cap had already answered `email rate limit exceeded`.

No application code changed for this mail fix, so the type check, `scripts/auth-feedback-check.ts`, the check runner, and the production build were not run again. The results recorded for `b2aefd4` still stand. Commission, postage, refunds, payouts, the catalogue import, and production database permissions were not changed. No payment was created. The test account was left in place.

### Authentication results, 15 December 2026

| Check | Result |
| --- | --- |
| Domain `grandmastertcg.co.uk` verified, free plan | PASS |
| `production-auth` is sending-only and limited to that domain | PASS |
| SMTP authentication (235) and the password saved | PASS |
| New registration, confirmation still required | PASS |
| Confirmation email delivered from `auth@grandmastertcg.co.uk` | PASS |
| Opening the confirmation link verifies the account and signs in | PASS |
| Sign out, sign in with the first password, sign out again | PASS |
| Reset email delivered, shop link uses `token_hash` and `type=recovery` | PASS |
| Continue, then save a new password | PASS |
| Sign in with the new password, then sign out | PASS |
| Old password rejected with “Invalid login credentials” | PASS |
| Used recovery link shows Continue, then the expired message, and hides the form | PASS |
| Expired fragment, invalid fragment, and a bare reset page | PASS |
| Empty sign-in, empty reset, invalid email, short display name, and short password | PASS |
| Auth pages at 390px and 1440px, light and dark, no horizontal overflow | PASS |
| Hourly cap and 60-second gap still saved as 3 and 60 | PASS |
| A new send that deliberately exceeds the hourly cap | NOT VERIFIED |
| Supabase auth log shows the new login, the rejected old password, and `otp_expired` for the used link | PASS |
| Resend shows both test messages Delivered | PASS |

The auth log also shows one `535` at 14:22 UTC, which is the last failure from the masked password, before this key was saved.

### Rollback

To take the reset page back, restore commit `df65985` and push that, without a force-push. Put the Reset password template back on `{{ .ConfirmationURL }}` only if the page is rolled back too. Do not turn custom SMTP off unless the template reset is accepted: the dashboard warns that disabling it wipes the custom templates and drops the email cap back to 2 per hour. The redirect rollback is to add back only an address that is still needed. The two shop routes above are the ones production uses. No database change needs reversing. Email confirmation and the existing accounts stay as they are.

## Accounts sender, 15 December 2026

The authentication sender is now `accounts@grandmastertcg.co.uk`, with the display name GrandmasterTCG Accounts. The existing `production-auth` key was left in place. Host, port, username, the 3-per-hour cap, and the 60-second gap were not changed. The signup template still uses `ConfirmationURL`. The reset template still uses `TokenHash` and does not use `ConfirmationURL`. Email confirmation stays required. No DNS change was made, no plan was bought, and no new API key was created. Order mail still comes from `orders@grandmastertcg.co.uk`. Support mail stays on that address too.

The auth service reloaded the new sender at 14:58 UTC. A later registration confirmation and a password-reset email both arrived from GrandmasterTCG Accounts at `accounts@grandmastertcg.co.uk`. Resend marks both Delivered. The reset link still opens `grandmastertcg.co.uk/reset-password` with `token_hash` and `type=recovery`. Opening the confirmation link signed the new account in. The auth log for the hour after the change has no SMTP authentication error.

The privacy notice now says order and support mail come from `orders@grandmastertcg.co.uk`, and that account confirmation and password reset come from `accounts@grandmastertcg.co.uk`. `support@grandmastertcg.co.uk` is not published on the site.

| Check | Result |
| --- | --- |
| Sender saved as `accounts@grandmastertcg.co.uk` | PASS |
| Display name saved as GrandmasterTCG Accounts | PASS |
| Existing sending key, host, port, username, templates, and rate limits kept | PASS |
| Confirmation email delivered from the accounts sender | PASS |
| Confirmation link verifies the account | PASS |
| Password-reset email delivered from the accounts sender | PASS |
| Reset link still uses the recovery hash on the shop address | PASS |
| No SMTP authentication error after the sender change | PASS |
| Order and support addresses left on `orders@grandmastertcg.co.uk` | PASS |

## Support inbox, 15 December 2026

The apex of `grandmastertcg.co.uk` had no MX record, so nothing at that domain could receive mail. Resend’s receiving record was reconfirmed on the live enable-receiving step before it was added: MX, name `@`, value `receive-euw1.forge.rmta.net`, priority 10. Wix’s “other MX records” form rejects an empty host, so the same apex record was saved through the mailbox option “Other”. The published record is the one that was approved. Public DNS and the Wix nameservers both answer MX 10 `receive-euw1.forge.rmta.net`. The website address `216.198.79.1` was left as it was. `send.grandmastertcg.co.uk` still points at `send.forge.rmta.net`. No sending record, API key, or plan was changed. Nothing was bought.

Three inboxes now exist on the free plan, with no new API key:

- `support@grandmastertcg.co.uk`, reply name GrandmasterTCG Customer Support
- `accounts@grandmastertcg.co.uk`, reply name GrandmasterTCG Accounts
- `orders@grandmastertcg.co.uk`, reply name GrandmasterTCG Orders

Open them in Resend under Inboxes, while signed in to the existing Resend account. A message can be read and answered from the inbox. The Receiving log keeps a copy as well, and that log itself has no reply button.

A message to support was received, a reply went out as GrandmasterTCG Customer Support, and the follow-up came back into the same thread. Messages to `accounts@` and `orders@` were also received. Mail that arrived before those two inboxes existed stays in Emails → Receiving. Later mail to those addresses arrives in the matching inbox.

After the MX record was live, a new registration confirmation was Delivered from GrandmasterTCG Accounts at `accounts@grandmastertcg.co.uk`. A fresh password-reset email was not sent: the 3-per-hour cap still included the reset from 15:41 UTC and this confirmation. The reset template, host, port, username, and sending key were not changed. No order was created and no card was charged. Order mail still sends from `orders@grandmastertcg.co.uk`. This deploy sets Reply-To to `support@grandmastertcg.co.uk` and names that address on the contact page, the footer, the terms, and the privacy notice. Cancellation and the statutory form stay on `orders@grandmastertcg.co.uk`.

| Check | Result |
| --- | --- |
| Apex MX is `receive-euw1.forge.rmta.net` at priority 10 | PASS |
| Website address and `send` record unchanged | PASS |
| Support inbox receives, replies, and receives a follow-up | PASS |
| Accounts and orders addresses receive mail | PASS |
| Registration confirmation still delivered from the accounts sender | PASS |
| Fresh password reset after the MX change | NOT RE-SENT |
| Order email with no payment | NOT RE-SENT |

## Featured cards on the homepage, 15 December 2026

Commit `fd1fe34` is on main. Vercel reported the production deployment complete, and `grandmastertcg.co.uk` is serving that release. Stripe, commission, postage, payouts, email, and catalogue imports were not changed. No production SQL was run and no payment was taken.

The right-hand hero panel no longer shows “Latest seller photograph”. It shows up to six marketplace listings that are active, not paused, not in vacation mode, still in stock after offer holds, and carrying the seller’s own photograph. Catalogue artwork is not used. The six places are chosen on the server for the UTC day: sellers are rotated, then one listing is taken from each seller in turn, so one seller cannot fill the panel. Within a seller, the starting listing also moves on with the day. The carousel does not advance by itself. The first photograph is loaded immediately and the later photographs load only when that card is shown. Arrow keys and a horizontal swipe move between cards. Previous, next, and the dots stay hidden when only one listing qualifies. The panel is left out entirely when none qualify. Each View card button opens that listing. The name, set, collector number, condition, language, and price are the listing’s own. A missing fact is omitted. No price, review, stock figure, or seller name is invented.

On the live homepage the six cards are Carbink, Ralts, Ultra Ball, Thick Scale, Team Rocket’s Dottler, and Riolu. Each photograph is the seller’s JPEG on `images.carduploader.com`, and each asking price is £0.99. Those prices, names, sets, collector numbers, conditions, and languages match the listing pages. View card opened the Ultra Ball listing at £0.99 with the same photograph. Next and previous moved between Carbink and Ralts. The right arrow key and a horizontal swipe also moved the carousel. The homepage still lists 44 cards and 44 listings, and the commission line is still 3.5% of the card price, capped at £150.

Light and dark both use the existing cream, black, and gold. The View card button keeps the existing gold fill with dark text. Measured contrast is about 17:1 for the title and 6:1 for the price in light mode, and about 16:1 and 8:1 in dark mode. The button is about 9:1 in both. At 390 pixels the photograph sits above the text. At 768 and 1440 pixels they sit side by side. There is no horizontal overflow at those widths.

To roll this back, revert `fd1fe34` and push main. Vercel will restore the previous homepage. Nothing in the database, Stripe, postage, payouts, or email needs to be undone.

| Check | Result |
| --- | --- |
| Existing automated checks, before deploy | PASS |
| TypeScript, before deploy | PASS |
| Production build, before deploy | PASS |
| Vercel production deployment of `fd1fe34` | PASS |
| Live photographs, prices, and listing pages | PASS |
| Previous, next, arrow key, swipe, and View card | PASS |
| Light and dark at phone, tablet, and desktop widths | PASS |
| Desktop Lighthouse performance / accessibility, live | 97 / 100 |
| Desktop largest paint / layout shift, live | 1.1 s / 0.002 |
| Mobile Lighthouse performance / accessibility, live | 93 / 100 |
| Mobile largest paint / layout shift, live | 3.1 s / 0 |
| Homepage listings and 3.5% commission cap | UNCHANGED |
| Stripe, postage, payouts, email, catalogue, SQL, payment | UNCHANGED |

## Featured photograph loading, 15 December 2026

Commit `150b16f` is on main. Vercel reported the production deployment complete. Stripe, commission, postage, payouts, email, and catalogue imports were not changed. No production SQL was run and no payment was taken. The featured carousel from `fd1fe34` is unchanged apart from how its photographs are delivered.

Vercel Image Optimization was not used. That product bills transformations after the included allowance, then cache reads and cache writes, and it draws on the Pro usage credit. The carousel instead makes a display copy on the existing server. A copy is made only when all of these are true: the address is HTTPS on `images.carduploader.com`, the path is a stored card photograph, there is no query, port, or sign-in, the width is 480 or 720, and that exact address is already saved on a listing. Anything else is refused with a 404 and is not fetched. A photograph over 8 MB, or over 16 megapixels, is not resized. The file must be a JPEG, PNG, or WebP. Two copies can be made at once on one server; a third waits and is told to retry. The same photograph already being made is not made twice. A failed copy is not cached. A finished copy is kept by the CDN for a day and may be served stale for a week while it is refreshed. Repeat views of the six live photographs came from that cache. The first copy of each size took a few seconds of compute; the cached copy came back in well under a second. The cost stays inside ordinary function time for the photographs already stored, two widths each, once per CDN region per day. It does not add a new paid product.

The earlier mobile score of 93 came from waiting 2.1 seconds before the browser requested the first photograph. The homepage now sends that address as soon as the featured listings are known, without waiting for the rest of the market. Phones that can read AVIF are offered a 480 pixel copy, and sharper screens a 720 pixel copy. The frame stays 240 CSS pixels. Later cards still load only when they are shown. A browser that cannot read AVIF keeps the original file. One stored JPEG of 184 KB became a 40 KB AVIF at 480 pixels and an 86 KB AVIF at 720 pixels. On the live homepage the card name, set text, and artwork stayed clear in light and dark, on a phone and on a desktop. Next, previous, the arrow keys, and a swipe moved between the cards. View card opened the Ralts listing at £0.99. Enlarging that listing used the original seller JPEG, about 792 pixels wide, from `images.carduploader.com`, not the display copy. The homepage still lists 44 cards and 44 listings, and the commission line is still 3.5% of the card price, capped at £150.

Live Lighthouse 13.8, three times each, after the display copies were cached:

| Run | Performance | Accessibility | Largest paint | Layout shift |
| --- | --- | --- | --- | --- |
| Mobile 1 | 99 | 100 | 1.7 s | 0.023 |
| Mobile 2 | 99 | 100 | 1.6 s | 0.020 |
| Mobile 3 | 98 | 100 | 1.7 s | 0.022 |
| Desktop 1 | 100 | 100 | 0.3 s | 0.005 |
| Desktop 2 | 100 | 100 | 0.4 s | 0.005 |
| Desktop 3 | 100 | 100 | 0.3 s | 0.005 |

To roll this back, revert `150b16f` and push main. The featured carousel from `fd1fe34` stays, and the photographs go back to the original seller files. Nothing in the database, Stripe, postage, payouts, or email needs to be undone.

| Check | Result |
| --- | --- |
| Existing automated checks, before deploy | PASS |
| TypeScript, before deploy | PASS |
| Production build, before deploy | PASS |
| Route accepts only a stored seller photograph | PASS |
| Arbitrary addresses, odd widths, and path tricks, live | 404, not fetched |
| CDN cache of a finished copy | HIT on repeat |
| Vercel production deployment of `150b16f` | PASS |
| Mobile Lighthouse, three live runs | 99 / 99 / 98, largest paint 1.7 / 1.6 / 1.7 s |
| Desktop Lighthouse, three live runs | 100 / 100 / 100, largest paint 0.3 / 0.4 / 0.3 s |
| Accessibility, all six runs | 100 |
| Photograph, carousel, light and dark, phone and desktop | PASS |
| Listing enlargement uses the original photograph | PASS |
| Homepage listings and 3.5% commission cap | UNCHANGED |
| Stripe, postage, payouts, email, catalogue, SQL, payment | UNCHANGED |
| Vercel Image Optimization | NOT USED |
