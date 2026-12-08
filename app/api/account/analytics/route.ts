import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { enforceRateLimit } from "@/lib/rate-limit";
import { summariseSeller, type AnalyticsItem, type AnalyticsShipment } from "@/lib/seller-analytics";
import { csvLine } from "@/lib/seller-tools";

function day(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

async function loadAnalytics(sellerId: string, from: string | null, to: string | null) {
  const db = supabaseAdmin();
  const items = await db.from("order_items").select("product_name,quantity,unit_price_pence,order_id,orders!inner(status,created_at,paid_at)").eq("seller_id", sellerId).limit(5000);
  const parcels = await db.from("shipments").select("order_id,proceeds_pence,commission_pence,stripe_fee_pence,refunded_at,transfer_id,released_at,created_at").eq("seller_id", sellerId).limit(5000);
  if (items.error || parcels.error) return null;
  const sales: AnalyticsItem[] = [];
  for (const row of items.data ?? []) {
    const order = Array.isArray(row.orders) ? row.orders[0] : row.orders;
    if (!order || order.status !== "paid") continue;
    const createdAt = order.paid_at || order.created_at;
    if (!createdAt) continue;
    sales.push({
      name: row.product_name,
      quantity: row.quantity,
      unitPricePence: row.unit_price_pence,
      orderId: row.order_id,
      createdAt
    });
  }
  const shipments: AnalyticsShipment[] = (parcels.data ?? []).map((row) => ({
    orderId: row.order_id,
    proceedsPence: row.proceeds_pence,
    commissionPence: row.commission_pence,
    stripeFeePence: row.stripe_fee_pence,
    refundedAt: row.refunded_at,
    transferId: row.transfer_id,
    releasedAt: row.released_at,
    createdAt: row.created_at
  }));
  return summariseSeller(sales, shipments, from, to);
}

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "analytics", user.id);
  if (limited) return limited;
  const from = day(request.nextUrl.searchParams.get("from"));
  const to = day(request.nextUrl.searchParams.get("to"));
  const summary = await loadAnalytics(user.id, from, to);
  if (!summary) return NextResponse.json({ error: "The sales report could not be loaded." }, { status: 500 });
  if (request.nextUrl.searchParams.get("format") === "csv") {
    const lines = [
      csvLine(["Date", "Orders", "Gross card sales (pence)", "Completed payouts (pence)"]),
      ...summary.history.map((row) => csvLine([row.date, String(row.orders), String(row.grossCardPence), String(row.completedPence)])),
      csvLine([]),
      csvLine(["Gross card sales", String(summary.grossCardPence)]),
      csvLine(["Postage charged", String(summary.postagePence)]),
      csvLine(["Marketplace commission", String(summary.commissionPence)]),
      csvLine(["Stripe processing fees recorded", String(summary.stripeFeePence)]),
      csvLine(["Refunds", String(summary.refundedPence)]),
      csvLine(["Pending payouts", String(summary.pendingPence)]),
      csvLine(["Completed payouts", String(summary.completedPence)]),
      csvLine(["Orders", String(summary.orders)])
    ];
    return new NextResponse(lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=\"sales.csv\"",
        "Cache-Control": "no-store"
      }
    });
  }
  return NextResponse.json({ summary });
}
