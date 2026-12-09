import { readFileSync } from "fs";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE, DELIVERY_PAYOUT_DAYS } from "../lib/commission";
import { shopFinance } from "../lib/finance-report";
import {
  debtDeduction,
  parcelRefundPence,
  payoutAlreadyRecorded,
  refundIdempotencyKey,
  reversalIdempotencyKey,
  reversalResult,
  sellerDebtMarker,
  simulatedPayoutOutcome,
  transferIdempotencyKey
} from "../lib/payment-guards";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const shipment = "11111111-1111-4111-8111-111111111111";

assert(reversalResult("Insufficient funds in your Stripe account for this transfer.") === "short", "A simulated insufficient balance is recorded as a shortfall.");
assert(reversalResult("Balance insufficient to reverse this transfer. balance_insufficient") === "short", "Stripe's insufficient-balance code is the same shortfall.");
assert(reversalResult("This transfer has already been fully reversed.") === "reversed", "A second reversal of a finished transfer is not a new debt.");
assert(reversalResult("The destination account is closed.") === "error", "An unexpected reversal error is not treated as a shortfall.");

const partial = debtDeduction(2600, 1208);
assert(partial.taken === 1208 && partial.payout === 1392 && partial.remaining === 0, "A later payout repays only the recorded shortfall.");
const covered = debtDeduction(800, 2000);
assert(covered.taken === 800 && covered.payout === 0 && covered.remaining === 1200, "A payout smaller than the debt pays nothing and leaves the rest.");
assert(debtDeduction(1208, 0).payout === 1208 && debtDeduction(1208, 0).taken === 0, "A seller with no debt is paid the full proceeds.");
assert(sellerDebtMarker(shipment, 1208) === `owed:${shipment}:1208`, "The shortfall marker keeps the existing text.");

const beforeTransfer = shopFinance([
  { refunded_at: null, stripe_fee_pence: 54, payout_error: null, hold_kind: "chargeback" }
]);
assert(beforeTransfer.openDisputes === 1 && beforeTransfer.outstandingDebtPence === 0 && beforeTransfer.unrecoveredFeePence === 0, "A dispute before any transfer holds the parcel and creates no seller debt.");

const afterShort = shopFinance([
  { refunded_at: null, stripe_fee_pence: 102, payout_error: `${sellerDebtMarker(shipment, 2600)} Stripe could not take this payout back.`, hold_kind: "chargeback" }
]);
assert(afterShort.openDisputes === 1 && afterShort.outstandingDebtPence === 2600 && afterShort.unrecoveredFeePence === 0, "A reversal refused for insufficient funds is seller debt, and the fee stays off the unrecovered total until the parcel is refunded.");

const sameDebtTwice = shopFinance([
  { refunded_at: "2026-12-09", stripe_fee_pence: 47, payout_error: sellerDebtMarker(shipment, 1208), hold_kind: null },
  { refunded_at: null, stripe_fee_pence: 102, payout_error: sellerDebtMarker(shipment, 1208), hold_kind: null }
]);
assert(sameDebtTwice.outstandingDebtPence === 1208 && sameDebtTwice.unrecoveredFeePence === 47, "One shortfall is counted once, and only a refunded parcel's fee is unrecovered.");

const sandboxLedger = shopFinance([
  { refunded_at: "2026-12-09", stripe_fee_pence: 32, payout_error: null, hold_kind: null },
  { refunded_at: "2026-12-09", stripe_fee_pence: 45, payout_error: null, hold_kind: null },
  { refunded_at: "2026-12-09", stripe_fee_pence: 47, payout_error: null, hold_kind: null },
  { refunded_at: null, stripe_fee_pence: 102, payout_error: null, hold_kind: null },
  { refunded_at: null, stripe_fee_pence: 54, payout_error: null, hold_kind: null }
]);
assert(sandboxLedger.refundedParcels === 3 && sandboxLedger.unrecoveredFeePence === 124 && sandboxLedger.openDisputes === 0 && sandboxLedger.outstandingDebtPence === 0, "The exposure report matches the recorded sandbox parcels.");
assert(sandboxLedger.planningReservePence === 20000, "The planning figure stays £200.");

for (const status of ["pending", "in_transit", "paid", "failed", "canceled"] as const) {
  const outcome = simulatedPayoutOutcome(status);
  assert(outcome.recordedOnParcel === false, "A simulated payout status does not change a parcel.");
  assert(outcome.bankPaid === (status === "paid"), "Only a paid simulation is treated as money in the bank.");
  assert(outcome.failed === (status === "failed" || status === "canceled"), "A failed or canceled simulation is not a paid payout.");
}
const webhook = readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8");
assert(!webhook.includes("payout.paid") && !webhook.includes("payout.failed"), "The webhook does not apply payout status changes.");

assert(transferIdempotencyKey(shipment, 1392) === transferIdempotencyKey(shipment, 1392), "The same payout uses the same transfer key.");
assert(reversalIdempotencyKey(shipment, 1208) === "reversal_11111111-1111-4111-8111-111111111111_1208", "A repeated reversal uses the same Stripe key.");
assert(refundIdempotencyKey(shipment) === refundIdempotencyKey(shipment), "A repeated refund uses the same Stripe key.");
assert(payoutAlreadyRecorded({ transfer_id: "tr_simulated", released_at: null, refunded_at: null }), "A recorded transfer is not sent again.");
assert(parcelRefundPence({ proceeds_pence: 1208, commission_pence: 35, stripe_fee_pence: 47 }) === 1290, "The smaller sandbox parcel still refunds its own gross.");

assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000 && DELIVERY_PAYOUT_DAYS === 14, "Commission, the cap, and the payout wait are unchanged.");
const mail = readFileSync(new URL("../lib/mail.ts", import.meta.url), "utf8");
const fulfillment = readFileSync(new URL("../lib/fulfillment.ts", import.meta.url), "utf8");
assert(mail.includes("A missed email must not undo a paid order."), "A missed sale email does not undo the payment.");
assert(fulfillment.includes("The refund has already been sent."), "A missed refund email does not undo the refund.");

console.log("payment simulations passed");
console.log("These are isolated simulated responses, not completed end-to-end Stripe tests.");
console.log("Unverified with Stripe: a dispute on a shop charge before transfer, a dispute after transfer, a reversal Stripe refuses for insufficient balance, seller debt deducted from a later live transfer, and a bank payout moving through pending, in_transit, paid, or failed.");
