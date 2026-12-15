import { authoritativeDebt, balanceSyncKey } from "@/lib/seller-debt";
import { sellerOwedPence, setSellerOwedPence } from "@/lib/seller-payout";
import { recordSellerDebtChange, sellerDebtState, writeSellerDebt } from "@/lib/shop-settings";

type DebtKind = "reversal_failed" | "dispute_fee" | "payout_deduction" | "chargeback_repaid";

async function stripeOwed(accountId: string | null) {
  if (!accountId) return 0;
  try {
    return await sellerOwedPence(accountId);
  } catch {
    return null;
  }
}

async function copyBalanceToStripe(accountId: string | null, balancePence: number) {
  if (!accountId) return;
  const stripe = await stripeOwed(accountId);
  if (stripe !== balancePence) await setSellerOwedPence(accountId, balancePence);
}

/**
 * The seller's database balance is authoritative once it exists.
 * Stripe is updated to that balance. A repeated event key does not add or deduct again.
 * A missing table leaves the existing Stripe record on its old path.
 */
export async function commitSellerDebt(input: {
  userId: string;
  stripeAccountId: string | null;
  shipmentId: string | null;
  kind: DebtKind;
  amountPence: number;
  eventKey: string;
  note: string;
}) {
  const state = await sellerDebtState(input.userId);
  const stripe = await stripeOwed(input.stripeAccountId);
  if (stripe == null && state.hasRow) {
    const applied = await recordSellerDebtChange(input);
    if (!applied.stored) throw new Error("The seller balance could not be read, so it was not recorded as zero.");
    return applied.balancePence;
  }
  if (stripe == null) throw new Error("The seller balance could not be read, so it was not recorded as zero.");
  if (!state.stored) {
    const base = authoritativeDebt(false, 0, stripe);
    return rememberWithoutLedger(input, base);
  }
  if (!state.hasRow && stripe > 0) {
    const adopted = await recordSellerDebtChange({
      userId: input.userId,
      stripeAccountId: input.stripeAccountId,
      shipmentId: null,
      kind: "balance_sync",
      amountPence: stripe,
      eventKey: balanceSyncKey(input.userId, stripe),
      note: "Adopted the shortfall already stored on the payout account."
    });
    if (!adopted.stored) return rememberWithoutLedger(input, stripe);
  }
  const applied = await recordSellerDebtChange(input);
  if (!applied.stored) return rememberWithoutLedger(input, authoritativeDebt(state.hasRow, state.owedPence, stripe));
  await copyBalanceToStripe(input.stripeAccountId, applied.balancePence);
  return applied.balancePence;
}

async function rememberWithoutLedger(input: { userId: string; stripeAccountId: string | null; amountPence: number }, base: number) {
  const next = Math.max(0, base + Math.trunc(input.amountPence));
  if (input.stripeAccountId) await setSellerOwedPence(input.stripeAccountId, next);
  await writeSellerDebt(input.userId, next);
  return next;
}

/** Reconnecting or replacing Stripe copies the seller balance onto that account. It does not clear it or create a new debt. */
export async function carrySellerDebtToAccount(userId: string, stripeAccountId: string) {
  const state = await sellerDebtState(userId);
  const stripe = await stripeOwed(stripeAccountId);
  if (stripe == null && !state.hasRow) throw new Error("The seller balance could not be read, so it was not recorded as zero.");
  const knownStripe = stripe ?? 0;
  if (!state.stored) return authoritativeDebt(false, 0, knownStripe);
  if (!state.hasRow && knownStripe > 0) {
    const adopted = await recordSellerDebtChange({
      userId,
      stripeAccountId,
      shipmentId: null,
      kind: "balance_sync",
      amountPence: knownStripe,
      eventKey: balanceSyncKey(userId, knownStripe),
      note: "Adopted the shortfall already stored on the payout account."
    });
    if (adopted.stored) {
      await copyBalanceToStripe(stripeAccountId, adopted.balancePence);
      return adopted.balancePence;
    }
  }
  const balance = authoritativeDebt(state.hasRow, state.owedPence, knownStripe);
  await copyBalanceToStripe(stripeAccountId, balance);
  return balance;
}