import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { formatRate } from "@/lib/commission";
import { sellerCommissionSentence } from "@/lib/commission-copy";
import { sellerCommissionRate } from "@/lib/commission-store";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Sign in to see the seller commission." }, { status: 401 });
  const shop = await supabaseAdmin().from("seller_profiles").select("seller_business").eq("seller_id", user.id).maybeSingle();
  const sellerBusiness = shop.data?.seller_business === true;
  const charged = await sellerCommissionRate(user.id, sellerBusiness);
  return NextResponse.json({
    sellerBusiness,
    rateBps: charged.rateBps,
    rateLabel: formatRate(charged.rateBps),
    published: charged.schedule.published,
    sentence: sellerCommissionSentence(charged.schedule, charged.rateBps)
  }, { headers: { "Cache-Control": "private, no-store" } });
}
