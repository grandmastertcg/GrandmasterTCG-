import { stripeClient } from "@/lib/stripe";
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

/** Stripe debits the seller's bank when a reversal leaves their payout balance negative. */
export async function ensureSellerBankDebit(accountId: string) {
  const account = await stripeClient().accounts.update(accountId, {
    settings: { payouts: { debit_negative_balances: true } }
  });
  return account.settings?.payouts?.debit_negative_balances === true;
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
  const { data } = await supabaseAdmin().from("seller_payout_accounts").select("stripe_account_id").eq("user_id", userId).maybeSingle();
  if (!data?.stripe_account_id) return false;
  return (await sellerOwedPence(data.stripe_account_id)) > 0;
}
