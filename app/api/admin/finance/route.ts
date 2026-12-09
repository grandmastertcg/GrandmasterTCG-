import { NextRequest, NextResponse } from "next/server";
import { shopFinance } from "@/lib/finance-report";
import { userFromRequest } from "@/lib/require-user";
import { stripeClient } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return null;
  const { data: admin } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return admin ? user : null;
}

function gbpBalance(rows: { amount: number; currency: string }[] | null | undefined) {
  return rows?.find((row) => row.currency === "gbp")?.amount ?? null;
}

export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const { data, error } = await supabaseAdmin().from("shipments").select("refunded_at,stripe_fee_pence,payout_error,hold_kind");
  if (error) return NextResponse.json({ error: "The financial report could not be loaded." }, { status: 500 });
  const shop = shopFinance(data ?? []);
  let stripe: { livemode: boolean; availablePence: number | null; pendingPence: number | null } | null = null;
  if (process.env.STRIPE_SECRET_KEY) {
    try {
      const balance = await stripeClient().balance.retrieve();
      stripe = {
        livemode: balance.livemode,
        availablePence: gbpBalance(balance.available),
        pendingPence: gbpBalance(balance.pending)
      };
    } catch {
      stripe = null;
    }
  }
  return NextResponse.json({ shop, stripe });
}
