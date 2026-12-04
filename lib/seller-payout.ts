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
