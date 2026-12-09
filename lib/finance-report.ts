/** A planning figure only. It is not collected from sellers and it is not a Stripe balance. */
export const PLANNING_RESERVE_PENCE = 20000;

export type FinanceShipment = {
  refunded_at?: string | null;
  stripe_fee_pence?: number | null;
  payout_error?: string | null;
  hold_kind?: string | null;
};

export type ShopFinance = {
  refundedParcels: number;
  unrecoveredFeePence: number;
  openDisputes: number;
  outstandingDebtPence: number;
  planningReservePence: number;
};

export function shopFinance(rows: FinanceShipment[]): ShopFinance {
  let refundedParcels = 0;
  let unrecoveredFeePence = 0;
  let openDisputes = 0;
  let outstandingDebtPence = 0;
  const seen = new Set<string>();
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
  }
  return { refundedParcels, unrecoveredFeePence, openDisputes, outstandingDebtPence, planningReservePence: PLANNING_RESERVE_PENCE };
}
