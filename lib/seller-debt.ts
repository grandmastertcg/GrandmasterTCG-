/** Existing seller shortfalls. A new Stripe account does not create a second balance, and the same event is not applied twice. */

export function owedPence(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}

/** The seller account and the Stripe account can both store the same shortfall. They are not added together. */
export function sellerDebtBalance(stripeOwedPence: number, recordedPence: number) {
  return Math.max(owedPence(stripeOwedPence), owedPence(recordedPence));
}

/**
 * Once the seller has a balance row, that row is the only balance.
 * A higher or lower figure on Stripe does not change it.
 * Before the first row, a shortfall already stored on Stripe is adopted once.
 */
export function authoritativeDebt(hasLedgerRow: boolean, recordedPence: number, stripeOwedPence: number) {
  if (hasLedgerRow) return owedPence(recordedPence);
  return sellerDebtBalance(stripeOwedPence, recordedPence);
}

/** A replacement payout account starts at zero. The amount already owed stays with the seller. */
export function debtAfterAccountReplacement(recordedPence: number, replacementAccountOwedPence: number) {
  return sellerDebtBalance(replacementAccountOwedPence, recordedPence);
}

export type DebtChange = { key: string; amountPence: number };

export function applyDebtChanges(openingPence: number, changes: DebtChange[], alreadyApplied: string[] = []) {
  const seen = new Set(alreadyApplied);
  let balance = owedPence(openingPence);
  const applied: string[] = [];
  const skipped: string[] = [];
  for (const change of changes) {
    if (!change.key || seen.has(change.key)) {
      skipped.push(change.key);
      continue;
    }
    seen.add(change.key);
    balance = Math.max(0, balance + Math.trunc(change.amountPence));
    applied.push(change.key);
  }
  return { balancePence: balance, applied, skipped };
}

export function reversalDebtKey(shipmentId: string, amountPence: number) {
  return `reversal_failed:${shipmentId}:${amountPence}`;
}

export function disputeFeeDebtKey(shipmentId: string, feePence: number) {
  return `dispute_fee:${shipmentId}:${feePence}`;
}

export function payoutDeductionKey(shipmentId: string, takenPence: number) {
  return `payout_deduction:${shipmentId}:${takenPence}`;
}

export function chargebackRepaidKey(shipmentId: string, amountPence: number) {
  return `chargeback_repaid:${shipmentId}:${amountPence}`;
}

export function balanceSyncKey(userId: string, targetPence: number) {
  return `balance_sync:${userId}:${targetPence}`;
}

export function debtKindLabel(kind: string) {
  if (kind === "reversal_failed") return "Transfer reversal failed";
  if (kind === "dispute_fee") return "Dispute fee";
  if (kind === "payout_deduction") return "Deducted from a payout";
  if (kind === "chargeback_repaid") return "Chargeback repaid";
  if (kind === "balance_sync") return "Kept when the payout account changed";
  return "Seller debt";
}
