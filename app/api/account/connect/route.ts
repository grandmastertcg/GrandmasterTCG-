import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { stripeClient } from "@/lib/stripe";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { hostedStripeUrl, sellerAccountBody, sellerOnboardingBody, stripeV2 } from "@/lib/connect-account";
import { releaseSellerPayouts } from "@/lib/fulfillment";
import { carrySellerDebtToAccount } from "@/lib/seller-debt-store";
import { ensureSellerBankDebit } from "@/lib/seller-payout";

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user?.email) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "payout-connect", user.id);
  if (limited) return limited;

  const db = supabaseAdmin();
  const base = process.env.NEXT_PUBLIC_SITE_URL;
  if (!base) return NextResponse.json({ error: "Site URL is not configured." }, { status: 500 });

  const { data: existing } = await db.from("seller_payout_accounts").select("stripe_account_id").eq("user_id", user.id).maybeSingle();
  const stripe = stripeClient();
  let accountId = existing?.stripe_account_id;

  try {
    if (!accountId) {
      const account = await stripeV2<{ id?: string }>("/v2/core/accounts", sellerAccountBody(user.email, user.id));
      if (!account.id?.startsWith("acct_")) throw new Error("Stripe did not return a seller account.");
      accountId = account.id;
      const { error } = await db.from("seller_payout_accounts").insert({ user_id: user.id, stripe_account_id: accountId });
      if (error) throw new Error(error.message);
    }

    await ensureSellerBankDebit(accountId);
    await carrySellerDebtToAccount(user.id, accountId);

    const returnUrl = `${base}/account?stripe=return`;
    const refreshUrl = `${base}/account?stripe=refresh`;
    let url: string | null = null;
    if (existing) {
      try {
        url = hostedStripeUrl((await stripe.accounts.createLoginLink(accountId)).url);
      } catch {
        url = null;
      }
    }
    if (!url) {
      const link = await stripeV2<{ url?: string }>("/v2/core/account_links", sellerOnboardingBody(accountId, returnUrl, refreshUrl));
      url = hostedStripeUrl(link.url);
    }
    if (!url) throw new Error("Stripe did not return an onboarding link.");

    try {
      await releaseSellerPayouts(user.id);
    } catch {
      // Stripe can still be finishing the seller account. The next visit retries the payout.
    }

    return NextResponse.json({ url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Stripe payouts could not be started.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
