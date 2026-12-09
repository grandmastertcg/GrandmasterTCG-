/** The same strings the live payout, refund, and reversal calls already send to Stripe. */
export function transferIdempotencyKey(shipmentId: string, payoutPence: number) {
  return `shipment_${shipmentId}_${payoutPence}`;
}

export function reversalIdempotencyKey(shipmentId: string, amount: number) {
  return `reversal_${shipmentId}_${amount}`;
}

export function refundIdempotencyKey(shipmentId: string) {
  return `refund_${shipmentId}`;
}

export function reinstateIdempotencyKey(shipmentId: string, disputeId: string) {
  return `reinstate_${shipmentId}_${disputeId}`;
}

export function payoutAlreadyRecorded(shipment: { transfer_id?: string | null; released_at?: string | null; refunded_at?: string | null }) {
  return Boolean(shipment.refunded_at || shipment.transfer_id || shipment.released_at);
}

/** The same reading of a Stripe reversal error the refund and dispute paths already use. */
export function reversalResult(errorMessage: string) {
  if (/already (been )?fully reversed|already been reversed/i.test(errorMessage)) return "reversed" as const;
  if (/insufficient|balance_insufficient/i.test(errorMessage)) return "short" as const;
  return "error" as const;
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
