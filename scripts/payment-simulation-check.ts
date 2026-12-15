import { readFileSync } from "fs";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE, DELIVERY_PAYOUT_DAYS } from "../lib/commission";
import { additionalConnectedExposure, connectedShortfall, reversalBooks } from "../lib/exposure";
import { shopFinance } from "../lib/finance-report";
import {
  chargebackNote,
  debtDeduction,
  liveTransferId,
  parcelRefundPence,
  payoutAlreadyRecorded,
  refundIdempotencyKey,
  reversalIdempotencyKey,
  ledgerTag,
  reversalAlreadyRecorded,
  reversalResult,
  withLedgerTag,
  transferAlreadyRecorded,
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
assert(reversalResult("This transfer only has (£1.00) remaining to reverse. We cannot reverse (£2.50).") === "error", "A reversal larger than the remaining amount stays an error.");
assert(reversalAlreadyRecorded({ requestedPence: 400, transferAmountPence: 400, amountReversedPence: 400, sameRequestFound: false }) === "reuse", "A finished transfer is not reversed again after the idempotency key expires.");
assert(reversalAlreadyRecorded({ requestedPence: 100, transferAmountPence: 400, amountReversedPence: 300, sameRequestFound: true }) === "reuse", "The same reversal request is recognised from the transfer.");
assert(reversalAlreadyRecorded({ requestedPence: 250, transferAmountPence: 400, amountReversedPence: 300, sameRequestFound: false }) === "exceeds", "A request larger than the remainder is not sent again.");
assert(reversalAlreadyRecorded({ requestedPence: 100, transferAmountPence: 400, amountReversedPence: 300, sameRequestFound: false }) === "create", "A new amount that still fits is not treated as already done.");
assert(transferAlreadyRecorded("tr_existing") === "reuse" && transferAlreadyRecorded(null) === "create", "A stored transfer is reused and a missing one can be created once.");
const untouched = `unrecovered:${shipment}:2600`;
assert(ledgerTag(untouched, "recovered", shipment) == null && withLedgerTag(untouched, "recovered", shipment, 0) === untouched, "An unrecovered amount is not read or removed as recovered.");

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
assert(sandboxLedger.reservedFundsPence === null && sandboxLedger.stripeKnown === false && sandboxLedger.recoveredPence === null, "A report with no Stripe reading does not treat reserves as zero.");
const knownZero = shopFinance([], { reservedPence: 0, negativeBalancePence: 0 });
assert(knownZero.reservedFundsPence === 0 && knownZero.reserveAdditionPence === 0 && knownZero.stripeKnown, "A confirmed zero reserve stays zero.");
const overlap = shopFinance([
  {
    id: shipment,
    refunded_at: null,
    transfer_id: "tr_sandbox",
    proceeds_pence: 400,
    payout_error: `ledger:${shipment}:1 recovered:${shipment}:250 reserved:${shipment}:150 owed:${shipment}:2000`,
    hold_kind: "chargeback"
  }
], { reservedPence: 150, negativeBalancePence: 150 });
assert(overlap.outstandingDebtPence === 2000 && overlap.reservedFundsPence === 150 && overlap.reserveAdditionPence === 0 && overlap.recoveredPence === 250, "Seller debt, a reserve, and a negative balance of the same money are not added together, and recovered money is separate.");
assert(connectedShortfall(150, 150) === 150, "A reserve and the same negative balance count once.");
assert(additionalConnectedExposure(null, 150) === null, "An unknown Stripe balance is not zero.");
assert(additionalConnectedExposure(150, 150) === 0 && additionalConnectedExposure(150, 0) === 150, "Reserved funds already inside a parcel are not added again.");
const fullRecovery = reversalBooks({ requestedPence: 400, amountReversedPence: 400, transferStatus: "available", refunds: [{ amountPence: 400, status: "available", reservedPence: 0 }] });
assert(fullRecovery.known && fullRecovery.complete && fullRecovery.recoveredPence === 400, "An available reversal with no reserve is recovered.");
const reservedRecovery = reversalBooks({ requestedPence: 150, amountReversedPence: 150, transferStatus: "available", refunds: [{ amountPence: 150, status: "available", reservedPence: 150 }] });
assert(reservedRecovery.known && !reservedRecovery.complete && reservedRecovery.recoveredPence === 0 && reservedRecovery.reservedPence === 150, "A reversal Stripe reserves is not recovered.");
const partialReversal = reversalBooks({ requestedPence: 400, amountReversedPence: 300, transferStatus: "available", refunds: [{ amountPence: 300, status: "available", reservedPence: 0 }] });
assert(partialReversal.known && !partialReversal.complete && partialReversal.unrecoveredPence === 100, "A partial reversal leaves the remainder unrecovered.");
const unread = reversalBooks({ requestedPence: 400, amountReversedPence: null, transferStatus: "available", refunds: [] });
assert(!unread.known && unread.recoveredPence === null, "A missing reversed amount stays unknown.");
const pendingPair = reversalBooks({ requestedPence: 400, amountReversedPence: 400, transferStatus: "pending", refunds: [{ amountPence: 400, status: "pending", reservedPence: 0 }] });
assert(pendingPair.complete && pendingPair.recoveredPence === 400, "A pending reversal of a pending transfer cancels out.");
const pendingAfterAvailable = reversalBooks({ requestedPence: 100, amountReversedPence: 100, transferStatus: "available", refunds: [{ amountPence: 100, status: "pending", reservedPence: 0 }] });
assert(!pendingAfterAvailable.complete && pendingAfterAvailable.pendingPence === 100 && pendingAfterAvailable.recoveredPence === 0, "A pending reversal of available funds stays pending.");
assert(chargebackNote(`fee:${shipment}:2000`).includes("charged back") && chargebackNote(`fee:${shipment}:2000`).includes(`fee:${shipment}:2000`), "A chargeback note keeps the fee identifier.");
assert(liveTransferId("tr_original", `reinstated:${shipment}:tr_later`, shipment) === "tr_later", "A reinstated transfer is used without deleting the original identifier.");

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
assert(!fulfillment.includes("transfer_id: next.id"), "Winning a chargeback does not replace the original transfer identifier.");
assert(fulfillment.includes("Stripe's reversal balance transactions could not be read."), "A reversal is not finished when its balance transactions cannot be read.");
const stripeClientSource = readFileSync(new URL("../lib/stripe.ts", import.meta.url), "utf8");
assert(!stripeClientSource.includes("child_process") && !stripeClientSource.includes("spawn") && !stripeClientSource.includes("STRIPE_CLI_TRANSPORT"), "The payment client does not run the Stripe CLI.");
assert(stripeClientSource.includes("productionSandboxBlocked") && stripeClientSource.includes("Stripe-Livemode") && !stripeClientSource.includes("sk_live") && !stripeClientSource.includes("rk_live"), "Production refuses a sandbox key and account context, and a local sandbox stays in test mode.");

console.log("payment simulations passed");
console.log("These are isolated simulated responses, not completed end-to-end Stripe tests.");
console.log("Unverified with Stripe: a dispute on a shop charge before transfer, a dispute after transfer, a reversal Stripe refuses for insufficient balance, seller debt deducted from a later live transfer, and a bank payout moving through pending, in_transit, paid, or failed.");
