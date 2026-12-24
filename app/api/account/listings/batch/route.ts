import { NextRequest, NextResponse } from "next/server";
import { applyTypedSku, parseBatchCsv } from "@/lib/batch-csv";
import { saveBatchListings } from "@/lib/batch-import";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sellerName, userFromRequest } from "@/lib/require-user";
import { sellingBlockedResult } from "@/lib/seller-controls";
import { SELLER_READY_MESSAGE, sellerPayoutsReady, sellerStillOwes } from "@/lib/seller-payout";
import { listingTypeAllowed } from "@/lib/seller-classification-store";

export async function POST(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const limited = await enforceRateLimit(request, "csv-import", user.id);
    if (limited) return limited;
    if (!(await sellerPayoutsReady(user.id))) return NextResponse.json({ error: SELLER_READY_MESSAGE }, { status: 400 });
    if (await sellerStillOwes(user.id)) return NextResponse.json({ error: "A refund or chargeback is still unpaid. New listings stay off until that amount is taken from a payout." }, { status: 400 });
    const sellingGate = await sellingBlockedResult(user.id);
    if (sellingGate.error) return NextResponse.json({ error: "This listing could not be checked, so it was not saved." }, { status: 503 });
    if (sellingGate.blocked) return NextResponse.json({ error: sellingGate.blocked }, { status: 403 });

    const form = await request.formData();
    const file = form.get("file");
    const selling = form.get("seller_business") === "business" ? "business" : form.get("seller_business") === "private" ? "private" : "";
    if (!selling) return NextResponse.json({ error: "Say whether you are a private seller or a business." }, { status: 400 });
    const classificationGate = await listingTypeAllowed(user.id, selling === "business");
    if (!classificationGate.ok) return NextResponse.json({ error: classificationGate.error }, { status: 400 });
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose the CSV file from Card Uploader or the other shop." }, { status: 400 });
    if (file.size > 2_000_000) return NextResponse.json({ error: "That file is too large. Split it into smaller CSV files." }, { status: 400 });
    if (!/\.csv$|\.txt$/i.test(file.name)) return NextResponse.json({ error: "Save the batch as a CSV file." }, { status: 400 });

    const parsed = parseBatchCsv(await file.text(), String(form.get("game") ?? "Pokémon"), String(form.get("language") ?? "English"));
    const skuMode = form.get("sku_mode") === "same" ? "same" : form.get("sku_mode") === "none" ? "none" : "each";
    const withSku = applyTypedSku(parsed.cards, String(form.get("sku") ?? ""), skuMode);
    if (withSku.error) return NextResponse.json({ error: withSku.error }, { status: 400 });
    if (!withSku.cards.length) {
      const first = parsed.issues[0]?.message || "No cards in that file could be listed.";
      return NextResponse.json({ error: first, skipped: parsed.issues.slice(0, 20) }, { status: 400 });
    }
    const saved = await saveBatchListings(withSku.cards, {
      userId: user.id,
      sellerName: sellerName(user),
      business: selling === "business",
      legalName: String(form.get("business_legal_name") ?? ""),
      address: String(form.get("business_address") ?? ""),
      contact: String(form.get("business_contact") ?? ""),
      postageSize: "large-letter"
    }, { shareSku: withSku.shared });
    if (!saved.saved) return NextResponse.json({ error: saved.error, skipped: parsed.issues.slice(0, 20) }, { status: 400 });
    return NextResponse.json({ saved: saved.saved, updated: saved.updated, skipped: parsed.issues.slice(0, 20), error: saved.error || undefined });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The batch could not be listed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
