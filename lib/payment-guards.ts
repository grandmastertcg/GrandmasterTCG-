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

/** One parcel refund. Postage included in the proceeds stays in that parcel. A second seller is a separate refund. */
export function parcelRefundPence(shipment: { proceeds_pence: number; commission_pence: number; stripe_fee_pence?: number | null }) {
  return shipment.proceeds_pence + shipment.commission_pence + (shipment.stripe_fee_pence ?? 0);
}

export function payoutCronAuthorised(authorization: string | null, secret: string | undefined) {
  return Boolean(secret) && authorization === `Bearer ${secret}`;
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
