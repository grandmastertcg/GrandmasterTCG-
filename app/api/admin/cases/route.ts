import { NextRequest, NextResponse } from "next/server";
import { requireFreshAuth, requireShopAdmin } from "@/lib/admin-guard";
import { decideCase } from "@/lib/protection-cases";
import { supabaseAdmin } from "@/lib/supabase";
import type { CaseStatus } from "@/lib/round2-status";

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const confirmed = await requireFreshAuth(request, admin, "sensitive-export");
  if (!confirmed.ok) return confirmed.response;
  const loaded = await supabaseAdmin().from("protection_cases").select("id,shipment_id,order_id,kind,status,reason,seller_response,decision,refund_pence,created_at").order("created_at", { ascending: false }).limit(200);
  if (loaded.error) return NextResponse.json({ error: loaded.error.message }, { status: 500 });
  return NextResponse.json({ cases: loaded.data ?? [] });
}

export async function POST(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const confirmed = await requireFreshAuth(request, admin, "refund-approve");
  if (!confirmed.ok) return confirmed.response;
  const body = await request.json().catch(() => ({}));
  try {
    await decideCase({
      adminId: admin.id,
      caseId: String(body.caseId ?? ""),
      status: String(body.status ?? "") as CaseStatus,
      decision: String(body.decision ?? ""),
      refundPence: body.refundPence == null ? null : Number(body.refundPence)
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The decision could not be saved." }, { status: 400 });
  }
}
