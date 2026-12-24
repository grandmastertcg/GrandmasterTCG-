import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { formatRate } from "@/lib/commission";
import { sellerCommissionSentence } from "@/lib/commission-copy";
import { readDiscountApprovals, sellerCommissionRate } from "@/lib/commission-store";
import { loadSellerClassification } from "@/lib/seller-classification-store";
import { sellerKindLabel } from "@/lib/seller-classification";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Sign in to see the seller commission." }, { status: 401 });
  const classification = await loadSellerClassification(user.id);
  const charged = await sellerCommissionRate(user.id, classification.business);
  const approved = await readDiscountApprovals([user.id]);
  const discountApproved = approved.has(user.id);
  return NextResponse.json({
    sellerBusiness: classification.business,
    sellerKind: classification.kind,
    sellerLabel: sellerKindLabel(classification.kind, "seller"),
    classificationConflict: classification.conflict,
    discountApproved,
    rateBps: charged.rateBps,
    rateLabel: formatRate(charged.rateBps),
    published: charged.schedule.published,
    sentence: `${sellerCommissionSentence(charged.schedule, charged.rateBps)} This shop is classified as ${sellerKindLabel(classification.kind, "seller").toLowerCase()}. A discounted business rate needs a separate approval and does not change that classification.`
  }, { headers: { "Cache-Control": "private, no-store" } });
}
