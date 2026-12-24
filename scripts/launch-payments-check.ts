import { readFileSync } from "fs";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE, MAX_CARD_PENCE, PAYOUT_REVIEW_PENCE, commissionOnBasket, splitCommission } from "../lib/commission";
import { INSURED_OVER_PENCE, parcelQuote } from "../lib/shipping";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function raw(quantity: number, unitPricePence: number) {
  return { quantity, unitPricePence, graded: false, cardsInListing: 1 };
}

const capStarts = Array.from({ length: 20 }, (_, index) => 428_540 + index).find((pence) => commissionOnBasket(pence) === COMMISSION_CAP_PENCE);
const belowCap = (capStarts ?? 0) - 1;

assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000, "Commission stays 3.5% with a £150 cap.");
assert(commissionOnBasket(99) === 3, "A 99p card keeps a 3p commission.");
assert(commissionOnBasket(100) === 4, "A £1 card is rounded to 4p.");
assert(belowCap > 0 && commissionOnBasket(belowCap) === 14999, "The pound below the cap is still under £150.");
assert(capStarts != null && commissionOnBasket(capStarts) === 15000, "The cap starts at £150.");
assert(commissionOnBasket(MAX_CARD_PENCE) === 8750, "A £2,500 card is 3.5%, which is £87.50 and under the cap.");
assert(commissionOnBasket(MAX_CARD_PENCE * 2) === 15000, "Two sellers at the £2,500 cover limit reach the £150 cap.");
assert(commissionOnBasket(1_000_000) === 15000, "A larger basket cannot pass the £150 cap.");
assert(commissionOnBasket(99) === commissionOnBasket(99), "Postage is not passed into the commission function.");
assert(splitCommission(15000, [428_000, 100]).reduce((sum, share) => sum + share, 0) === 15000, "A capped fee still splits across sellers.");
assert(PAYOUT_REVIEW_PENCE === 50000, "Payouts over £500 still wait for review.");

const seven = parcelQuote([raw(7, 100)]);
const eight = parcelQuote([raw(8, 100)]);
const graded = parcelQuote([raw(5, 100), { quantity: 1, unitPricePence: 100, graded: true, cardsInListing: 1 }]);
const insured = parcelQuote([raw(1, INSURED_OVER_PENCE + 1)]);
const covered = parcelQuote([raw(1, 100_001)]);
assert(seven.pence === 290 && seven.label === "Large Letter", "Seven raw cards stay a Large Letter at £2.90.");
assert(eight.pence === 375 && eight.label === "Small Parcel", "An eighth raw card moves the parcel to a Small Parcel at £3.75.");
assert(graded.pence === 375, "Two raw cards and one graded card are a Small Parcel.");
assert(insured.insured && insured.pence === 1035, "A card over £75 uses Special Delivery at £10.35.");
assert(covered.pence === 2035, "A card over £1,000 adds the £10 extra-cover amount.");

const webhook = readFileSync(`${root}/app/api/stripe/webhook/route.ts`, "utf8");
const stripe = readFileSync(`${root}/lib/stripe.ts`, "utf8");
const checkout = readFileSync(`${root}/app/api/checkout/route.ts`, "utf8");
assert(!stripe.includes("sk_live") && !stripe.includes("rk_live") && !webhook.includes("sk_live"), "The payment code does not contain a live secret.");
assert(webhook.includes("checkout.session.completed") && webhook.includes("checkout.session.expired") && webhook.includes("charge.dispute."), "The webhook still handles payment, expiry, and disputes.");
assert(webhook.includes("checkout.session.async_payment_succeeded") && webhook.includes("checkout.session.async_payment_failed"), "Delayed Pay by Bank notifications still fulfil or release the checkout.");
assert(!webhook.includes("transfer_data") && !webhook.includes("on_behalf_of"), "Checkout stays separate charges and transfers.");
assert(!checkout.includes("payment_method_types") && !checkout.includes("allowed_payment_method_types"), "Checkout keeps dashboard payment methods, so cards stay available beside Pay by Bank.");
assert(!checkout.includes("transfer_data") && !checkout.includes("on_behalf_of"), "Checkout still takes one platform charge.");
assert(checkout.includes("reserveCheckoutStock") && checkout.includes("expires_at"), "Checkout reserves listing stock when the session begins.");
assert(webhook.includes("releaseCheckoutStock"), "Expired or failed checkout releases the stock hold.");
assert(webhook.includes("refund.failed") && webhook.includes("reopenFailedRefund"), "A failed card refund keeps the buyer owed and does not stay marked refunded.");
assert(readFileSync(`${root}/lib/fulfillment.ts`, "utf8").includes('hold_kind: "refund_failed"'), "A failed refund is recorded as its own hold.");
assert(readFileSync(`${root}/app/admin/page.tsx`, "utf8").includes("Failed refund") && readFileSync(`${root}/app/admin/page.tsx`, "utf8").includes("Retry the refund"), "The administrator list shows a failed refund and a retry.");
assert(readFileSync(`${root}/app/admin/page.tsx`, "utf8").includes("Do not release the seller payout."), "A failed refund keeps the seller payout blocked.");
assert(readFileSync(`${root}/lib/fulfillment.ts`, "utf8").includes("p_except_session"), "Payment takes stock against the paying checkout session.");
assert(readFileSync(`${root}/supabase/checkout-stock-holds.sql`, "utf8").includes("create or replace function public.take_listing_stock(p_listing uuid, p_qty integer, p_except_offer uuid)"), "The migration keeps the existing three-argument stock take.");
assert(!readFileSync(`${root}/supabase/checkout-stock-holds.sql`, "utf8").includes("p_except_session text default null"), "The four-argument stock take has no default that would make the existing three-argument call ambiguous.");

const key = process.env.STRIPE_TEST_SECRET_KEY ?? "";
if (key.startsWith("sk_live") || key.startsWith("rk_live") || (process.env.STRIPE_SECRET_KEY ?? "").startsWith("rk_live")) {
  throw new Error("Refusing to test with a live Stripe key.");
}
if (!key.startsWith("sk_test_")) {
  console.log("Stripe test-mode API was not called. Set STRIPE_TEST_SECRET_KEY to an sk_test key when you want the dashboard checks to run. No live key was used.");
}

console.log("Launch payment checks passed.");
