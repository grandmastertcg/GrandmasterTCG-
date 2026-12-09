import { readFileSync } from "fs";
import { completedSaleRecord } from "../lib/price-history";
import { firstPaidAt, postingDeadlineDue, postingStart, stripePaidAt, webhookRequestRejection } from "../lib/payment-guards";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const day = 24 * 60 * 60 * 1000;
const opened = Math.floor(Date.parse("2026-12-01T12:00:00.000Z") / 1000);
const paid = Math.floor(Date.parse("2026-12-06T15:04:05.000Z") / 1000);
const duplicate = Math.floor(Date.parse("2026-12-06T15:04:08.000Z") / 1000);
const now = Date.parse("2026-12-09T12:00:00.000Z");

assert(stripePaidAt(opened) === "2026-12-01T12:00:00.000Z", "A Stripe timestamp is the event time, not the local clock.");
assert(stripePaidAt(paid) === "2026-12-06T15:04:05.000Z", "A delayed charge uses the charge time.");
assert(stripePaidAt(null) === null && stripePaidAt(0) === null && stripePaidAt(Number.NaN) === null, "A missing Stripe time is not invented.");

const original = stripePaidAt(paid);
const again = firstPaidAt(original, stripePaidAt(duplicate));
assert(again === original, "A duplicate webhook keeps the original payment time.");
assert(firstPaidAt(original, null) === original, "A refund or a later call does not clear the payment time.");
assert(firstPaidAt(null, original) === original, "The first verified payment time is stored.");

const delayed = { created_at: stripePaidAt(opened), paid_at: original };
assert(postingStart(delayed, true) === original, "The posting deadline starts at payment, not when checkout opened.");
assert(postingDeadlineDue(postingStart(delayed, true), now) === false, "A payment two days ago is not yet past five days, even if checkout opened earlier.");
assert(postingDeadlineDue(stripePaidAt(opened), now) === true, "The old checkout-open time would already be past five days. That clock is not used once paid_at exists.");
assert(postingStart({ created_at: stripePaidAt(opened), paid_at: null }, true) === null, "A paid row with no Stripe time does not start the deadline from checkout creation.");
assert(postingStart({ created_at: stripePaidAt(opened), paid_at: null }, false) === stripePaidAt(opened), "Before the column exists, the previous created_at fallback remains.");
assert(postingDeadlineDue(original, Date.parse(original!) + 5 * day) === true, "The deadline falls on the fifth day after payment.");
assert(postingDeadlineDue(original, Date.parse(original!) + 5 * day - 1) === false, "The deadline has not fallen a millisecond early.");

const kept = firstPaidAt(original, stripePaidAt(Math.floor(now / 1000)));
assert(kept === original, "Recording a refund does not replace the payment time.");
assert(completedSaleRecord({ status: "paid", paidAt: kept, livemode: true, refunded: false, pricePence: 800 })?.paidAt === original, "Price history uses the original payment time.");
assert(completedSaleRecord({ status: "paid", paidAt: original, livemode: true, refunded: true, pricePence: 800 }) === null, "A refunded parcel is not a completed sale.");
assert(completedSaleRecord({ status: "paid", paidAt: original, livemode: false, refunded: false, pricePence: 800 }) === null, "A sandbox charge is not a public completed sale.");
assert(completedSaleRecord({ status: "pending", paidAt: null, livemode: true, refunded: false, pricePence: 800 }) === null, "An unpaid checkout is not a completed sale.");
assert(completedSaleRecord({ status: "paid", paidAt: null, livemode: true, refunded: false, pricePence: 800 }) === null, "A sale without a payment time is not shown.");

const fulfillment = readFileSync(new URL("../lib/fulfillment.ts", import.meta.url), "utf8");
const webhook = readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8");
const payout = fulfillment.slice(fulfillment.indexOf("function payoutDue"), fulfillment.indexOf("export async function parcelNeedsReview"));
assert(!payout.includes("paid_at"), "Seller payout timing does not use the payment timestamp.");
assert(fulfillment.includes("stripePaidAt(chargeCreated)") && fulfillment.includes("verifiedEventCreated"), "The stored time comes from the Stripe charge or the verified payment event.");
assert(!fulfillment.includes("const paidAt = new Date().toISOString()"), "The shop clock is not stored as the payment time.");
assert(fulfillment.includes('.is("paid_at", null)'), "A second event can fill an empty timestamp and cannot replace one.");
assert(webhook.includes("checkout.session.async_payment_succeeded") && webhook.includes("finalizeCheckout(session.id, event.created)"), "A delayed payment is recorded from that Stripe event.");
assert(webhook.includes('session.payment_status === "paid"'), "An ordinary checkout is fulfilled only when Stripe says it is paid.");
assert(fulfillment.includes('session.payment_status !== "paid"') && fulfillment.includes("This payment is not complete."), "The shop reads the Checkout Session again and refuses to fulfil it before payment succeeds.");
assert(webhook.includes("checkout.session.async_payment_failed") && webhook.includes("releaseOfferSession"), "A failed delayed payment releases its offer hold and is not fulfilled.");
assert(webhook.indexOf("const rejection = webhookRequestRejection") < webhook.indexOf("claimStripeEvent(eventRecord"), "An unsigned or invalid request is rejected before any order is recorded.");
const missingSecret = webhookRequestRejection(undefined, null);
const unsigned = webhookRequestRejection("whsec_present", null);
const blankSignature = webhookRequestRejection("whsec_present", "  ");
const signed = webhookRequestRejection("whsec_present", "t=1,v1=abc");
assert(missingSecret?.status === 500, "A missing webhook secret remains a configuration failure.");
assert(unsigned?.status === 400 && blankSignature?.status === 400, "An unsigned request is rejected with HTTP 400.");
assert(signed === null, "A presented signature still goes to Stripe's signature check.");

const migration = readFileSync(new URL("../supabase/paid-at.sql", import.meta.url), "utf8");
const rollback = readFileSync(new URL("../supabase/paid-at-rollback.sql", import.meta.url), "utf8");
assert(migration.includes("add column if not exists paid_at timestamptz"), "The migration adds the timestamp column.");
assert(!migration.includes("drop column"), "The migration does not remove a timestamp.");
assert(!/drop column|set paid_at\s*=\s*null|update public\.orders/i.test(rollback), "The rollback does not delete or clear payment timestamps.");

console.log("paid_at checks passed");
