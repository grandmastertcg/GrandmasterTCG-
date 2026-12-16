/**
 * Stripe's own balance transactions decide what has been recovered.
 * A missing or stale reading stays unknown. It is not stored as zero.
 */

export type TransferStatus = "available" | "pending";

export type ReversalRefund = {
  amountPence: number;
  status: TransferStatus;
  /** Part of this refund that Stripe reserved again. It is not recovered. */
  reservedPence: number;
};

export type ReversalLedger = {
  requestedPence: number;
  /** Null when Stripe did not return amount_reversed. */
  amountReversedPence: number | null;
  /** Null when the transfer's own balance transaction could not be read. */
  transferStatus: TransferStatus | null;
  /** Null when the reversal balance transactions could not be read. */
  refunds: ReversalRefund[] | null;
};

export type ReversalBooks = {
  known: boolean;
  /** True only when Stripe's reversed amount covers the request and none of it is pending or reserved. */
  complete: boolean;
  recoveredPence: number | null;
  pendingPence: number | null;
  reservedPence: number | null;
  unrecoveredPence: number | null;
};

function whole(value: number) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}

/** A reversal larger than the remainder is not a recovered amount. Unknown readings stay null. */
export function reversalBooks(ledger: ReversalLedger): ReversalBooks {
  const unknown = { known: false, complete: false, recoveredPence: null, pendingPence: null, reservedPence: null, unrecoveredPence: null };
  const requested = whole(ledger.requestedPence);
  const reversed = ledger.amountReversedPence == null ? null : whole(ledger.amountReversedPence);
  if (requested == null || reversed == null || ledger.transferStatus == null || ledger.refunds == null) return unknown;
  let recovered = 0;
  let pending = 0;
  let reserved = 0;
  for (const refund of ledger.refunds) {
    const amount = whole(refund.amountPence);
    const held = whole(refund.reservedPence);
    if (amount == null || held == null || held > amount) return unknown;
    reserved += held;
    const free = amount - held;
    if (refund.status === "pending" && ledger.transferStatus === "pending") recovered += free;
    else if (refund.status === "pending") pending += free;
    else recovered += free;
  }
  if (recovered + pending + reserved !== reversed) return unknown;
  const unrecovered = requested - reversed;
  if (unrecovered < 0) return unknown;
  return {
    known: true,
    complete: unrecovered === 0 && pending === 0 && reserved === 0,
    recoveredPence: recovered,
    pendingPence: pending,
    reservedPence: reserved,
    unrecoveredPence: unrecovered
  };
}

/** Available and pending are separate Stripe buckets. A negative amount in each is a separate liability. */
export function accountNegativePence(availablePence: number, pendingPence: number) {
  if (!Number.isInteger(availablePence) || !Number.isInteger(pendingPence)) return null;
  return Math.abs(Math.min(0, availablePence)) + Math.abs(Math.min(0, pendingPence));
}

/** The same shortfall can appear as a reserve and as a negative balance. Count the larger one. */
export function connectedShortfall(reservedPence: number, negativeBalancePence: number) {
  const reserved = whole(reservedPence);
  const negative = whole(negativeBalancePence);
  if (reserved == null || negative == null) return null;
  return Math.max(reserved, negative);
}

/**
 * Reserved funds already sitting inside parcel proceeds are not added again.
 * A null Stripe reading does not become zero.
 */
export function additionalConnectedExposure(connectedPence: number | null, proceedsStillExposedPence: number) {
  if (connectedPence == null) return null;
  const connected = whole(connectedPence);
  const proceeds = whole(proceedsStillExposedPence);
  if (connected == null || proceeds == null) return null;
  return Math.max(0, connected - Math.min(connected, proceeds));
}

export function exposureWithReserves(basePence: number, additionalPence: number | null) {
  const base = whole(basePence);
  if (base == null || additionalPence == null) return null;
  const additional = whole(additionalPence);
  if (additional == null) return null;
  return base + additional;
}
