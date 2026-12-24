/** The same strings the live payout, refund, and reversal calls already send to Stripe. */
export function transferIdempotencyKey(shipmentId: string, payoutPence: number) {
  return `shipment_${shipmentId}_${payoutPence}`;
}

export function reversalIdempotencyKey(shipmentId: string, amount: number) {
  return `reversal_${shipmentId}_${amount}`;
}

export function refundIdempotencyKey(shipmentId: string, failedRefundId?: string | null) {
  return failedRefundId ? `refund_${shipmentId}_${failedRefundId}` : `refund_${shipmentId}`;
}

export function reinstateIdempotencyKey(shipmentId: string, disputeId: string) {
  return `reinstate_${shipmentId}_${disputeId}`;
}

export function payoutAlreadyRecorded(shipment: { transfer_id?: string | null; released_at?: string | null; refunded_at?: string | null }) {
  return Boolean(shipment.refunded_at || shipment.transfer_id || shipment.released_at);
}

/**
 * Stripe forgets an idempotency key after about 24 hours.
 * A repeated reversal must be recognised from the transfer itself.
 * A request larger than the amount still reversible stays an error.
 */
export function reversalAlreadyRecorded(input: {
  requestedPence: number;
  transferAmountPence: number;
  amountReversedPence: number;
  sameRequestFound: boolean;
}) {
  const remaining = input.transferAmountPence - input.amountReversedPence;
  if (remaining < 0 || input.requestedPence <= 0 || input.transferAmountPence < 0) return "unknown" as const;
  if (input.sameRequestFound) return "reuse" as const;
  if (input.amountReversedPence >= input.requestedPence && input.amountReversedPence === input.transferAmountPence) return "reuse" as const;
  if (remaining < input.requestedPence) return "exceeds" as const;
  return "create" as const;
}

/** A transfer already stored for this parcel must be kept. A second one is not created. */
export function transferAlreadyRecorded(existingTransferId: string | null) {
  return existingTransferId ? "reuse" as const : "create" as const;
}

/** The same reading of a Stripe reversal error the refund and dispute paths already use. A remainder refusal stays an error. */
export function reversalResult(errorMessage: string) {
  if (/already (been )?fully reversed|already been reversed/i.test(errorMessage)) return "reversed" as const;
  if (/insufficient|balance_insufficient/i.test(errorMessage)) return "short" as const;
  return "error" as const;
}

const LEDGER_TOKEN = /(?:unrecovered|recovered|pending|reserved|ledger|fee|owed):[0-9a-f-]+:\d+|reinstated:[0-9a-f-]+:tr_[A-Za-z0-9]+/gi;

/** Keep payment, transfer, reversal, and debt identifiers when a human sentence is replaced. */
export function preservedLedger(note: string | null | undefined) {
  const tags = note?.match(LEDGER_TOKEN);
  return tags && tags.length > 0 ? tags.join(" ") : null;
}

export function liveTransferId(transferId: string | null | undefined, note: string | null | undefined, shipmentId: string) {
  const reinstated = note?.match(new RegExp(`reinstated:${shipmentId}:(tr_[A-Za-z0-9]+)`));
  if (reinstated) return reinstated[1];
  return transferId?.startsWith("tr_") ? transferId : null;
}

export function chargebackNote(existing: string | null | undefined) {
  const sentence = "The card payment was charged back. The seller is not paid for this parcel.";
  const text = (existing ?? "").trim();
  if (text.includes(sentence)) return text;
  return text ? `${text} ${sentence}` : sentence;
}

export function ledgerTag(note: string | null | undefined, tag: string, shipmentId: string) {
  const match = note?.match(new RegExp(`(?<![a-z])${tag}:${shipmentId}:(\\d+)`));
  if (!match) return null;
  const amount = Number(match[1]);
  return Number.isInteger(amount) && amount >= 0 ? amount : null;
}

export function withLedgerTag(note: string | null | undefined, tag: string, shipmentId: string, amount: number | null) {
  const stripped = (note ?? "").replace(new RegExp(`\\s*(?<![a-z])${tag}:${shipmentId}:\\d+`, "g"), "").trim();
  if (amount == null || amount <= 0) return stripped || null;
  const token = `${tag}:${shipmentId}:${amount}`;
  return stripped ? `${stripped} ${token}` : token;
}

/** How much of a later payout repays a shortfall Stripe could not reverse. */
export function debtDeduction(proceedsPence: number, owedPence: number) {
  const taken = Math.min(owedPence, proceedsPence);
  return { taken, payout: proceedsPence - taken, remaining: owedPence - taken };
}

export function sellerDebtMarker(shipmentId: string, amount: number) {
  return `owed:${shipmentId}:${amount}`;
}

/** Stripe's payout status is not written onto a parcel. A failed bank payout stays on Stripe's record. */
export function simulatedPayoutOutcome(status: "pending" | "in_transit" | "paid" | "failed" | "canceled") {
  return {
    recordedOnParcel: false,
    bankPaid: status === "paid",
    failed: status === "failed" || status === "canceled"
  };
}

/** One parcel refund. Postage included in the proceeds stays in that parcel. A second seller is a separate refund. */
export function parcelRefundPence(shipment: { proceeds_pence: number; commission_pence: number; stripe_fee_pence?: number | null }) {
  return shipment.proceeds_pence + shipment.commission_pence + (shipment.stripe_fee_pence ?? 0);
}

export function payoutCronAuthorised(authorization: string | null, secret: string | undefined) {
  return Boolean(secret) && authorization === `Bearer ${secret}`;
}

const POST_DEADLINE_MS = 5 * 24 * 60 * 60 * 1000;

/** Unix seconds from a verified Stripe charge or payment event. The local clock is not a payment time. */
export function stripePaidAt(unixSeconds: number | null | undefined) {
  if (typeof unixSeconds !== "number" || !Number.isFinite(unixSeconds)) return null;
  const seconds = Math.trunc(unixSeconds);
  if (seconds < 1_000_000_000 || seconds > 10_000_000_000) return null;
  return new Date(seconds * 1000).toISOString();
}

/** Keep the first stored payment time. A later event, confirm, or refund must not replace it. */
export function firstPaidAt(existing: string | null | undefined, incoming: string | null) {
  if (typeof existing === "string" && existing.trim()) return existing;
  return incoming;
}

/**
 * The five-day posting clock starts when Stripe recorded the successful payment.
 * When the column exists, checkout creation time is not a substitute.
 * Seller payout timers do not use this clock.
 */
export function postingStart(order: { paid_at?: string | null; created_at?: string | null } | null, paidAtColumn: boolean) {
  if (!order) return null;
  if (paidAtColumn) return order.paid_at || null;
  return order.created_at || null;
}

export function postingDeadlineDue(started: string | null, now: number) {
  if (!started) return false;
  const at = new Date(started).getTime();
  return Number.isFinite(at) && at <= now - POST_DEADLINE_MS;
}

export type DisputeFact = { type: string; detail: string | null };

function disputeWon(detail: string | null) {
  return detail === "won" || detail === "warning_closed";
}

/** A newer processed dispute event makes an older one a no-op. A late withdrawal is still applied after a lost dispute. */
export function skipStaleDispute(eventType: string, later: DisputeFact[]) {
  if (eventType === "charge.dispute.created") {
    return later.some((event) => event.type === "charge.dispute.closed" || event.type === "charge.dispute.funds_reinstated");
  }
  if (eventType === "charge.dispute.funds_withdrawn") {
    return later.some((event) => event.type === "charge.dispute.funds_reinstated" || (event.type === "charge.dispute.closed" && disputeWon(event.detail)));
  }
  return false;
}

export type ClaimedEvent = { status: "processing" | "processed" | "failed"; updatedAt: number };

export function decideStripeClaim(existing: ClaimedEvent | null, now: number, leaseMs: number) {
  if (!existing) return "process" as const;
  if (existing.status === "processed") return "skip" as const;
  if (existing.status === "processing" && now - existing.updatedAt < leaseMs) return "busy" as const;
  return "process" as const;
}

/** A missing secret is a configuration failure. A missing signature is a rejected request and changes nothing. */
export function webhookRequestRejection(secret: string | undefined, signature: string | null) {
  if (typeof secret !== "string" || !secret.trim()) return { status: 500 as const, error: "Webhook is not configured." };
  if (typeof signature !== "string" || !signature.trim()) return { status: 400 as const, error: "Invalid webhook signature." };
  return null;
}
