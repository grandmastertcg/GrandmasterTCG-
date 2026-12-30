import { NextRequest, NextResponse } from "next/server";
import { requireFreshAuth, requireShopAdmin } from "@/lib/admin-guard";
import { loadAdminOrders } from "@/lib/order-desk";

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const confirmed = await requireFreshAuth(request, admin, "sensitive-export");
  if (!confirmed.ok) return confirmed.response;
  const url = new URL(request.url);
  try {
    const parcels = await loadAdminOrders({
      q: url.searchParams.get("q") ?? "",
      delivery: url.searchParams.get("delivery") ?? "",
      payout: url.searchParams.get("payout") ?? ""
    });
    return NextResponse.json({ parcels });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Orders could not be loaded." }, { status: 500 });
  }
}
