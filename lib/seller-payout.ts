import { recordedSellerDebt } from "@/lib/shop-settings";
import { stripeAuthHeaders, stripeClient } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";

export const SELLER_READY_MESSAGE = "Set up Stripe payouts before a buyer can pay. Stripe has to confirm your identity and bank account first.";

export async function sellerPayoutsReady(userId: string) {
  const { data } = await supabaseAdmin().from("seller_payout_accounts").select("stripe_account_id").eq("user_id", userId).maybeSingle();
  if (!data?.stripe_account_id) return false;
  try {
    const account = await stripeClient().accounts.retrieve(data.stripe_account_id);
    return account.payouts_enabled === true;
  } catch {
    return false;
  }
}

async function debitThroughBalanceSettings(accountId: string) {
  if (!process.env.STRIPE_SECRET_KEY) return false;
  const response = await fetch("https://api.stripe.com/v1/balance_settings", {
    method: "POST",
    headers: stripeAuthHeaders({
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Account": accountId
    }),
    body: "payments[debit_negative_balances]=true",
    signal: AbortSignal.timeout(20000)
  });
  const payload = await response.json().catch(() => null) as { payments?: { debit_negative_balances?: boolean } } | null;
  return response.ok && payload?.payments?.debit_negative_balances === true;
}

/** Stripe debits the seller's bank when a reversal leaves their payout balance negative. The payout schedule is left as Stripe set it. */
export async function ensureSellerBankDebit(accountId: string) {
  try {
    const account = await stripeClient().accounts.update(accountId, {
      settings: { payouts: { debit_negative_balances: true } }
    });
    if (account.settings?.payouts?.debit_negative_balances === true) return true;
  } catch {
    // An Accounts v2 recipient may reject this v1 settings write.
  }
  return debitThroughBalanceSettings(accountId);
}

export async function sellerOwedPence(accountId: string) {
  const account = await stripeClient().accounts.retrieve(accountId);
  const owed = Number(account.metadata?.owed_pence ?? "0");
  return Number.isFinite(owed) && owed > 0 ? Math.round(owed) : 0;
}

export async function setSellerOwedPence(accountId: string, owed: number) {
  await stripeClient().accounts.update(accountId, {
    metadata: { owed_pence: String(Math.max(0, Math.round(owed))) }
  });
}

export async function sellerStillOwes(userId: string) {
  if ((await recordedSellerDebt(userId)) > 0) return true;
  const { data } = await supabaseAdmin().from("seller_payout_accounts").select("stripe_account_id").eq("user_id", userId).maybeSingle();
  if (!data?.stripe_account_id) return false;
  return (await sellerOwedPence(data.stripe_account_id)) > 0;
}
