# Checkout stock holds release

GRANDMASTERTCG LTD. 24 December 2026. This note prepares the independent stock reservation release. It does not deploy, run production SQL, enable Pay by Bank, or change commission.

## What the change does

Checkout currently checks listing stock, then takes stock after payment. Two buyers can start Checkout for the same last copy.

`supabase/checkout-stock-holds.sql` reserves the requested copies when Checkout starts. Stored stock stays unchanged until payment succeeds. A second buyer cannot reserve a held last copy. Failed, expired and abandoned sessions release the hold. A late payment can still take remaining stock. A late payment cannot take a copy that another buyer still holds or has already purchased. Duplicate takes stay blocked.

The application change is in `app/api/checkout/route.ts`, `app/api/stripe/webhook/route.ts`, `lib/checkout-holds.ts`, `lib/fulfillment.ts` and `lib/offer-store.ts`. Checkout sessions expire after 31 minutes.

## Independent of Pay by Bank

Stock reservations apply to every Checkout payment, including cards. They do not require Pay by Bank. Production Pay by Bank can stay off.

The current application refuses Checkout if the hold tables are missing. Apply the SQL first, then deploy the application. Do not deploy the application onto a database that does not yet have the hold tables.

Pay by Bank remains a separate Dashboard decision. Enabling it still needs its own approval.

## Commission error after the local shop restart

On 23 December 2026 a production build overwrote `.next` while the local shops were still running. The next commission read then failed with `Cannot find module` inside `.next`. That was a stale build output, not a commission-schedule fault.

A clean restart of the local shop on port 3025 and the isolated shop on port 3010 restored both commission reads. Both now return unpublished 3.5% with the £150 cap. Both fees pages and both homepages show 3.5% of the card price, capped at £150. Live production commission remains unpublished 3.5% with cap 15000. Proposed 5% and 4% stay unpublished.

## Late payments

A late payment can take a copy only when that copy remains free. Isolated checkout-hold checks proved:

- a losing checkout cannot take a held copy
- the holding checkout can take its own copy
- after the first hold is released, a second buyer can reserve the last copy
- the first buyer's late payment cannot take that reserved copy
- the reserving buyer can still take that copy
- a later late payment cannot take a copy already purchased by the other buyer

If a late payment cannot take stock, the parcel is held as sold out at payment and refunded.

## Migration compatibility with the existing production application

The live production application is commit `be22049`. It calls `take_listing_stock` with `p_listing`, `p_qty` and `p_except_offer`. Production currently has only that three-argument function. Production has no `checkout_stock_holds` table.

The first local migration kept a three-argument wrapper and also gave the four-argument function a default fourth argument. PostgreSQL then treated a three-argument call as not unique. That would have broken stock takes on the existing production application after SQL and before the new application.

The migration now drops both stock-take functions, recreates the four-argument function with no default, and recreates the three-argument wrapper. After that change:

- a named three-argument call still takes stock
- a named four-argument call still takes stock
- local PostgREST accepted both the existing three-argument call and the new four-argument call
- the three-argument call cannot take a copy reserved at checkout

The existing production application does not create checkout holds. During the SQL-then-application window it can keep taking stock through the three-argument wrapper. Holds begin only after the new application is deployed.

## Active checkout, expiry and rollback

Checkout creates a session that expires after 31 minutes, then reserves the basket. If the hold fails, the shop expires that session and refuses the quantity.

The webhook fulfils `checkout.session.completed` only when `payment_status` is `paid`. `checkout.session.async_payment_succeeded` also fulfils. `checkout.session.expired` and `checkout.session.async_payment_failed` release the offer hold and the checkout hold. Every Stripe webhook then releases expired checkout holds.

There is no dedicated checkout-hold cron. `checkout_hold_count` ignores holds whose `expires_at` is already past. `checkout_reserve_basket` releases expired holds before it reserves. The payouts cron still releases due payouts and reminds unposted sales. Catalogue cron stays `*/15`. `vercel.json` is unchanged.

Rollback: deploy the previous application first. Then run `supabase/checkout-stock-holds-rollback.sql` only with a separate approval. An isolated local rollback restored the three-argument stock take, removed the hold table, and left the four-argument function absent. Do not restore a backup over production.

## Failed refund that cannot be retried

When a card refund fails, the webhook reopens the parcel as `refund_failed`. The administrator list labels that hold “Failed refund” and shows: “The buyer is still owed this parcel. Retry the refund. Do not release the seller payout.” The only action on that row is “Retry the refund”.

If Stripe refuses another refund, the shop reopens the parcel again and returns “The card refund failed. The buyer is still owed this parcel.” The parcel stays on the Failed refund list. The buyer remains owed. The seller payout stays blocked.

Administrator procedure:

1. Open Refunds and disputes and find the Failed refund row.
2. Read the parcel, the buyer and the amount still owed.
3. Retry the refund. Do not release the seller payout.
4. If the retry succeeds, the buyer has been refunded and the row leaves the open list.
5. If the retry fails, leave the parcel on Failed refund. Do not mark it refunded. Do not release the seller payout.
6. Check the Stripe refund for that parcel. Retry again only after the card or bank issue is resolved.
7. If Stripe still refuses, keep the hold, contact the buyer, and do not pay the seller for that parcel.

## Fresh encrypted production backup and recovery verification plan

These steps need a separate approval. They are not authorised by this note. Take the fresh dump immediately before any later production SQL. The newest weekly dump on this PC is still `grandmastertcg-20261223-210132.dump.enc` from 23 December 2026.

1. Keep commission at 3.5% with the £150 cap. Leave proposed 5% and 4% unpublished.
2. Keep commercial trading and sealed sales closed. `SEALED_TRADING_OPEN` stays false.
3. Keep production Pay by Bank off.
4. Run `C:\Users\james\AppData\Local\gm-backup\run-backup.ps1`. That script takes a read-only production dump, encrypts it, restores it locally, compares the shop counts, and copies only the encrypted file to OneDrive. It does not restore over production.
5. Confirm the backup log ends with `RESULT=BACKUP_OK`.
6. Run `C:\Users\james\AppData\Local\gm-backup\verify-latest.ps1`. The newest encrypted weekly dump must decrypt, restore into local `gmcheck_verify` on port 5432, and match the live shop counts. Hosted-role and vault warnings are expected. Any other restore error stops the release.
7. Confirm production still has no `checkout_stock_holds` table, and that `take_listing_stock` is still the three-argument function.
8. Do not restore a backup over production. Do not print the database password or the encryption key.

A live comparison of a fresh dump remains unverified until that approved backup run.

## Production migration and application deployment sequence

These steps need a separate approval. They are not authorised by this note.

1. Complete the backup and recovery verification plan above.
2. Confirm production still has no `checkout_stock_holds` table.
3. Apply `supabase/checkout-stock-holds.sql` once, as one transaction.
4. Confirm both `take_listing_stock` signatures exist, and that a three-argument call is unique.
5. Run `supabase/permission-audit.sql` read-only. Anonymous and signed-in roles must not execute the hold functions. `service_role` can execute them and cannot delete products.
6. Confirm the existing production application can still take stock through the three-argument call.
7. Deploy the application only after the SQL and permission audit have passed.
8. Confirm unsigned checkout still returns 401, unsigned webhook still returns 400, and a second buyer cannot reserve a held last copy.
9. Keep Pay by Bank off. Keep commission at 3.5% with the £150 cap.

Do not deploy the application first. The new application refuses Checkout if the hold tables are missing.

## Checks on 24 December 2026

The automated suite printed `ALL_CHECKS_PASSED`. Checkout-hold, offer, commission, seller-debt and risk concurrency checks passed. Reserved-stock database checks passed. The PGlite permission audit, the local permission audit SQL, and a read-only production permission audit passed. TypeScript checks passed. The production build completed with 67 routes. The homepage compiled at 19.5 kB and 200 kB first load. `/fees` compiled at 1.33 kB.

After the build, the local shops were restarted. Both commission reads returned unpublished 3.5% with the £150 cap. Unsigned checkout returned 401. An unsigned webhook returned 400. Unsigned administrator refund lists returned 401.

## What stays unchanged

Commission stays 3.5% with a £150 cap. Proposed rates stay unpublished. Stripe, postage, refunds, payouts, administrator MFA, financial controls and catalogue imports stay unchanged unless a later approval says otherwise. Production Pay by Bank stays off. No live payment is created by this preparation. Production SQL was not applied. Nothing was deployed.

Waiting for separate approval. Do not deploy, run production SQL, create live payments, enable production Pay by Bank, publish the proposed commissions, or open sealed or commercial trading.
