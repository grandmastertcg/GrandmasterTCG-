import { additionalConnectedExposure, connectedShortfall } from "@/lib/exposure";

/** A planning figure only. It is not collected from sellers and it is not a Stripe balance. */
export const PLANNING_RESERVE_PENCE = 20000;

export type FinanceShipment = {
  id?: string | null;
  refunded_at?: string | null;
  stripe_fee_pence?: number | null;
  payout_error?: string | null;
  hold_kind?: string | null;
  transfer_id?: string | null;
  proceeds_pence?: number | null;
};

/** Null means Stripe was not read. It is not a balance of zero. */
export type StripeShortfall = {
  reservedPence: number;
  negativeBalancePence: number;
} | null;

export type ShopFinance = {
  refundedParcels: number;
  unrecoveredFeePence: number;
  openDisputes: number;
  outstandingDebtPence: number;
  planningReservePence: number;
  /** Confirmed on a parcel ledger. Null when no parcel has a confirmed reading. */
  recoveredPence: number | null;
  pendingRecoveryPence: number | null;
  /** The greater of Stripe reserves and negative balances. Null when that reading is missing. */
  reservedFundsPence: number | null;
  /** Reserved funds that are not already inside a parcel balance. Null when the reserve itself is unknown. */
  reserveAdditionPence: number | null;
  stripeKnown: boolean;
};

function taggedSum(rows: FinanceShipment[], tag: string) {
  let seenLedger = false;
  let total = 0;
  const seen = new Set<string>();
  for (const row of rows) {
    const id = row.id;
    if (!id || !row.payout_error?.includes(`ledger:${id}:`)) continue;
    seenLedger = true;
    const match = row.payout_error.match(new RegExp(`(?<![a-z])${tag}:${id}:(\\d+)`));
    if (!match || seen.has(`${tag}:${id}`)) continue;
    seen.add(`${tag}:${id}`);
    total += Number(match[1]);
  }
  return seenLedger ? total : null;
}

export function shopFinance(rows: FinanceShipment[], stripe: StripeShortfall = null): ShopFinance {
  let refundedParcels = 0;
  let unrecoveredFeePence = 0;
  let openDisputes = 0;
  let outstandingDebtPence = 0;
  const seen = new Set<string>();
  let parcelHeld = 0;
  for (const row of rows) {
    if (row.refunded_at) {
      refundedParcels += 1;
      unrecoveredFeePence += row.stripe_fee_pence ?? 0;
    }
    if (row.hold_kind === "chargeback") openDisputes += 1;
    const owed = row.payout_error?.match(/owed:[0-9a-f-]+:(\d+)/i);
    if (owed && !seen.has(owed[0])) {
      seen.add(owed[0]);
      outstandingDebtPence += Number(owed[1]);
    }
    if (!row.id || !row.payout_error?.includes(`ledger:${row.id}:`)) continue;
    const reserved = Number(row.payout_error.match(new RegExp(`(?<![a-z])reserved:${row.id}:(\\d+)`))?.[1] ?? 0);
    const pending = Number(row.payout_error.match(new RegExp(`(?<![a-z])pending:${row.id}:(\\d+)`))?.[1] ?? 0);
    const unrecovered = Number(row.payout_error.match(new RegExp(`(?<![a-z])unrecovered:${row.id}:(\\d+)`))?.[1] ?? 0);
    parcelHeld += reserved + pending + unrecovered;
  }
  const recoveredPence = taggedSum(rows, "recovered");
  const pendingRecoveryPence = taggedSum(rows, "pending");
  const awaitingLedger = rows.some((row) => Boolean(row.transfer_id) || row.payout_error?.includes("ledger:"));
  const reversals = !awaitingLedger && recoveredPence == null && pendingRecoveryPence == null
    ? { recoveredPence: 0, pendingRecoveryPence: 0 }
    : { recoveredPence, pendingRecoveryPence };
  const parcelReserved = taggedSum(rows, "reserved");
  const account = stripe ? connectedShortfall(stripe.reservedPence, stripe.negativeBalancePence) : null;
  const reservedFundsPence = account == null ? null : Math.max(account, parcelReserved ?? 0);
  return {
    refundedParcels,
    unrecoveredFeePence,
    openDisputes,
    outstandingDebtPence,
    planningReservePence: PLANNING_RESERVE_PENCE,
    recoveredPence: reversals.recoveredPence,
    pendingRecoveryPence: reversals.pendingRecoveryPence,
    reservedFundsPence,
    reserveAdditionPence: additionalConnectedExposure(reservedFundsPence, parcelHeld),
    stripeKnown: stripe != null
  };
}
