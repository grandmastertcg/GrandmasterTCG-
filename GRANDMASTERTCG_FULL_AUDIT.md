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
