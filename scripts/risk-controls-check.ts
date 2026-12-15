import { readFileSync } from "fs";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE, MAX_CARD_PENCE, PAYOUT_REVIEW_PENCE } from "../lib/commission";
import { PLANNING_RESERVE_PENCE } from "../lib/finance-report";
import { POSTAGE_SIZES } from "../lib/shipping";
import {
  budgetMark,
  decideNewOrder,
  debtSurvivesStripeReplacement,
  DISPUTE_WINDOW_DAYS,
  newOrderTailPence,
  exposureTotal,
  parcelTailPence,
  platformExposurePence,
  PROPOSED_RISK_SCHEDULE,
  PROPOSED_SELLER_TIERS,
  riskStress,
  STRIPE_DIRECT_CHARGE_STUDY,
  unconfirmedExposureBlocksNewOrder,
  sellerOrderLimit,
  settleConcurrentOrders,
  STRIPE_PRICING_FINDING,
  type SellerRecord
} from "../lib/risk-controls";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const clear: SellerRecord = {
  successfulOrders: 0,
  openDisputes: 0,
  outstandingDebtPence: 0,
  outstandingOrderPence: 0,
  adminApproved: false
};

const postage = POSTAGE_SIZES[0].onlinePence;
const newSeller = sellerOrderLimit(clear);
assert(newSeller.limitPence === 5000, "A new seller starts at £50.");
assert(sellerOrderLimit({ ...clear, successfulOrders: 9 }).limitPence === 5000, "Nine completed orders stay at £50.");
assert(sellerOrderLimit({ ...clear, successfulOrders: 10 }).limitPence === 10000, "Ten completed orders raise the limit to £100.");
assert(sellerOrderLimit({ ...clear, successfulOrders: 25 }).limitPence === 25000, "Twenty-five completed orders raise the limit to £250.");
assert(sellerOrderLimit({ ...clear, successfulOrders: 50 }).limitPence === 50000, "Fifty completed orders raise the limit to £500.");
assert(sellerOrderLimit({ ...clear, successfulOrders: 50, adminApproved: true }).limitPence === MAX_CARD_PENCE, "An approved seller can reach the postage cover.");
assert(sellerOrderLimit({ ...clear, successfulOrders: 50, outstandingDebtPence: 2000 }).limitPence === 5000, "Outstanding debt keeps the seller at the new-seller limit.");
assert(sellerOrderLimit({ ...clear, successfulOrders: 50, openDisputes: 1, adminApproved: true }).limitPence === 5000, "An open dispute keeps even an approved seller at £50.");
assert(PROPOSED_SELLER_TIERS[3].limitPence === PAYOUT_REVIEW_PENCE, "The £500 tier matches the existing payout review.");
assert(PROPOSED_RISK_SCHEDULE.budgetPence === PLANNING_RESERVE_PENCE, "The proposed budget is the £200 planning figure.");
assert(DISPUTE_WINDOW_DAYS === 120, "The dispute window stays a 120-day planning figure.");

const blocked = decideNewOrder({
  enabled: true,
  sellerId: "seller",
  sellerName: "Ada",
  cardPence: 6000,
  postagePence: postage,
  record: clear,
  platformExposurePence: 0
});
assert(!blocked.allowed && blocked.message.includes("£50.00"), "A £60 order is refused for a new seller.");

const secondOrder = decideNewOrder({
  enabled: true,
  sellerId: "seller",
  sellerName: "Ada",
  cardPence: 2000,
  postagePence: postage,
  record: { ...clear, outstandingOrderPence: 4000 },
  platformExposurePence: 0
});
assert(!secondOrder.allowed, "Open orders and a new order are counted together.");

const switchedOff = decideNewOrder({
  enabled: false,
  sellerId: "seller",
  sellerName: "Ada",
  cardPence: 6000,
  postagePence: postage,
  record: clear,
  platformExposurePence: 0
});
assert(switchedOff.allowed, "The control does nothing while it is off.");

const tail = newOrderTailPence(5000, postage);
const budgetFull = decideNewOrder({
  enabled: true,
  sellerId: "seller",
  sellerName: "Ada",
  cardPence: 5000,
  postagePence: postage,
  record: clear,
  platformExposurePence: PLANNING_RESERVE_PENCE - tail + 1
});
assert(!budgetFull.allowed, "A new order is refused when it would pass the risk budget.");
const warning = budgetMark(Math.floor(PLANNING_RESERVE_PENCE * 0.75), PROPOSED_RISK_SCHEDULE);
assert(warning.warning && !warning.blocked, "75% of the budget is a warning, not a block.");
const review = budgetMark(Math.floor(PLANNING_RESERVE_PENCE * 0.9), PROPOSED_RISK_SCHEDULE);
assert(review.review && !review.blocked, "90% of the budget asks for review and still allows the order.");

const paid = parcelTailPence({
  refunded: false,
  paidOut: true,
  openDispute: false,
  reversalFailed: false,
  withinWindow: true,
  disputeFeeRecorded: false,
  proceedsPence: 5000,
  stripeFeePence: 32
});
const failed = parcelTailPence({
  refunded: false,
  paidOut: true,
  openDispute: false,
  reversalFailed: true,
  withinWindow: true,
  disputeFeeRecorded: false,
  proceedsPence: 5000,
  stripeFeePence: 32
});
const recordedFee = parcelTailPence({
  refunded: false,
  paidOut: true,
  openDispute: true,
  reversalFailed: false,
  withinWindow: true,
  disputeFeeRecorded: true,
  proceedsPence: 5000,
  stripeFeePence: 32
});
const older = parcelTailPence({
  refunded: false,
  paidOut: true,
  openDispute: false,
  reversalFailed: false,
  withinWindow: false,
  disputeFeeRecorded: false,
  proceedsPence: 5000,
  stripeFeePence: 32
});
const recoveredProceeds = parcelTailPence({
  refunded: false,
  paidOut: true,
  openDispute: true,
  reversalFailed: false,
  withinWindow: true,
  disputeFeeRecorded: true,
  proceedsPence: 5000,
  stripeFeePence: 32,
  recoveredPence: 5000
});
assert(paid > 5000 && failed === 0 && recordedFee === 5032 && recoveredProceeds === 32, "A failed reversal is not added again. An open dispute after payout keeps unrecovered proceeds, and confirmed recovered proceeds are removed.");
assert(older === 2000 && older < paid, "After 120 days one dispute fee remains. The window does not end liability, and the proceeds are not counted again.");
const exposure = platformExposurePence([
  { refunded: false, paidOut: true, openDispute: true, reversalFailed: false, withinWindow: true, disputeFeeRecorded: false, proceedsPence: 5000, stripeFeePence: 32 },
  { refunded: true, paidOut: true, openDispute: false, reversalFailed: false, withinWindow: true, disputeFeeRecorded: false, proceedsPence: 5000, stripeFeePence: 32 }
], 2600);
assert(exposure === 5000 + 32 + 2000 + 2600, "An open dispute after payout keeps unrecovered proceeds, the card fee, and one dispute fee. A refund adds nothing and debt is added once.");
const once = exposureTotal({ parcelPence: 2000, debtPence: 2600, reservationPence: 7290, acceptedOfferPence: 5290 });
assert(once === 2000 + 2600 + 7290 + 5290, "Parcels, debt, reservations, and accepted offers are added once.");
const reviewOrder = decideNewOrder({
  enabled: true,
  sellerId: "seller",
  sellerName: "Ada",
  cardPence: 5000,
  postagePence: postage,
  record: { ...clear, successfulOrders: 50 },
  platformExposurePence: 12000
});
assert(reviewOrder.allowed && reviewOrder.budgetReview && reviewOrder.message.includes("have not been charged"), "The review line holds the order and tells the buyer they have not been charged.");
const firstSeller = decideNewOrder({
  enabled: true,
  sellerId: "seller-a",
  sellerName: "Ada",
  cardPence: 8710,
  postagePence: postage,
  record: { ...clear, successfulOrders: 50 },
  platformExposurePence: 0
});
const secondSeller = decideNewOrder({
  enabled: true,
  sellerId: "seller-b",
  sellerName: "Bea",
  cardPence: 8710,
  postagePence: postage,
  record: { ...clear, successfulOrders: 50 },
  platformExposurePence: firstSeller.exposureAfterPence
});
assert(firstSeller.allowed && !secondSeller.allowed, "A basket of two sellers is judged on the combined exposure.");
assert(!reviewOrder.message.includes("£500"), "The £500 payout review stays on the existing payout path.");

const race = settleConcurrentOrders(0, PLANNING_RESERVE_PENCE, [
  { id: "first", tailPence: 15000 },
  { id: "second", tailPence: 15000 }
]);
assert(race[0].allowed && !race[1].allowed && race[1].exposurePence === 15000, "Two orders that both read an empty budget cannot both be taken.");
const stress = riskStress();
assert(stress[0].covered && !stress[1].covered && !stress[2].covered, "One dispute fits in £200. Three failed £50 reversals, and two failed £500 reversals, do not.");
assert(debtSurvivesStripeReplacement(2600, 0) === 2600, "Replacing a Stripe account does not clear seller debt.");
assert(STRIPE_PRICING_FINDING.decision.includes("No Stripe setting is changed."), "Stripe pricing is recorded as an investigation, not a change.");
assert(unconfirmedExposureBlocksNewOrder(true, null) && !unconfirmedExposureBlocksNewOrder(false, null) && !unconfirmedExposureBlocksNewOrder(true, 0), "Only a new order is refused when the controls are on and the Stripe reading is missing.");
assert(STRIPE_DIRECT_CHARGE_STUDY.decision.includes("not enabled"), "The direct-charge study does not enable direct charges.");
assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000, "Commission stays 3.5%, capped at £150.");

const checkout = readFileSync("app/api/checkout/route.ts", "utf8");
const webhook = readFileSync("app/api/stripe/webhook/route.ts", "utf8");
const fulfillment = readFileSync("lib/fulfillment.ts", "utf8");
const refunds = readFileSync("app/api/admin/refunds/[id]/route.ts", "utf8");
const sql = readFileSync("supabase/risk-controls.sql", "utf8");
const rollback = readFileSync("supabase/risk-controls-rollback.sql", "utf8");
assert(checkout.includes("payment_intent_data: { receipt_email: buyer.email }"), "Checkout still sends only the receipt email to Stripe.");
assert(checkout.includes("reserveCheckout"), "Checkout can reserve a new order when the control is on.");
assert(!webhook.includes("risk_reserve") && !webhook.includes("reserveCheckout"), "Webhook processing is not gated by the risk budget.");
assert(!fulfillment.includes("reserveCheckout") && !fulfillment.includes("risk_reserve"), "Seller payouts are not gated by the risk budget.");
assert(!refunds.includes("reserveCheckout") && !refunds.includes("risk_reserve"), "Refunds are not gated by the risk budget.");
assert(sql.includes("risk_controls_enabled boolean not null default false"), "The control is off until an administrator turns it on.");
assert(sql.includes("pg_advisory_xact_lock"), "Simultaneous checkouts share one lock.");
assert(!/drop table|delete from public\.seller_recovery|delete from public\.seller_debt_events/i.test(rollback), "Rollback does not delete seller debt history.");
assert(rollback.includes("risk_controls_enabled = false"), "Rollback turns the risk control off.");

console.log("risk control checks passed");
