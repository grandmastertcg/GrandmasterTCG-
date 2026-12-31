import { NextRequest, NextResponse } from "next/server";
import { requireFreshAuth, requireShopAdmin } from "@/lib/admin-guard";
import { loadAdminOverview } from "@/lib/admin-overview";
import { recordAdminAudit } from "@/lib/admin-audit";

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const confirmed = await requireFreshAuth(request, admin, "sensitive-export");
  if (!confirmed.ok) return confirmed.response;
  try {
    const overview = await loadAdminOverview();
    await recordAdminAudit({ adminId: admin.id, action: "overview-read", detail: "Administrator overview loaded." });
    return NextResponse.json(overview);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The overview could not be loaded." }, { status: 500 });
  }
}
