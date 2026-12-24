import { NextRequest, NextResponse } from "next/server";
import { publishedRates, commissionHeadline, commissionSummary } from "@/lib/commission-copy";
import { applyOrderCommission, readCommissionSchedule } from "@/lib/commission-store";
import { formatRate } from "@/lib/commission";
import { supabaseAdmin } from "@/lib/supabase";
import { overlayCheckoutClassification } from "@/lib/seller-classification-store";

export async function GET() {
  const schedule = await readCommissionSchedule();
  const rates = publishedRates(schedule);
  return NextResponse.json({
    published: schedule.published,
    privateBps: rates.privateBps,
    businessBps: rates.businessBps,
    privateLabel: formatRate(rates.privateBps),
    businessLabel: formatRate(rates.businessBps),
    capPence: rates.capPence,
    headline: commissionHeadline(schedule),
    summary: commissionSummary(schedule)
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { items?: { product_id?: unknown; quantity?: unknown }[] } | null;
  if (!body || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) {
    return NextResponse.json({ error: "The basket commission could not be read." }, { status: 400 });
  }
  const quantities = new Map<string, number>();
  for (const item of body.items) {
    const productId = String(item?.product_id ?? "");
    const quantity = Number(item?.quantity);
    if (!/^[0-9a-f-]{36}$/i.test(productId) || !Number.isInteger(quantity) || quantity < 1) {
      return NextResponse.json({ error: "The basket commission could not be read." }, { status: 400 });
    }
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  const ids = [...quantities.keys()];
  const loaded = await supabaseAdmin().from("products").select("id,price_pence,seller_id,seller_business,active").in("id", ids);
  if (loaded.error || !loaded.data) return NextResponse.json({ error: "The basket commission could not be read." }, { status: 400 });
  const classified = await overlayCheckoutClassification(loaded.data);
  const lines = classified.map((product) => ({
    seller_id: product.seller_id,
    seller_business: product.seller_business === true,
    lineTotal: product.price_pence * (quantities.get(product.id) ?? 0),
    commission_pence: 0
  }));
  const charged = await applyOrderCommission(lines);
  return NextResponse.json({ commissionPence: charged.commissionPence }, { headers: { "Cache-Control": "no-store" } });
}
