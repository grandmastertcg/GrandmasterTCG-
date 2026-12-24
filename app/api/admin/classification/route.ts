import { NextRequest, NextResponse } from "next/server";
import { requireShopAdmin } from "@/lib/admin-guard";
import { listClassificationConflicts } from "@/lib/seller-classification-store";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  try {
    const conflicts = await listClassificationConflicts();
    return privateJson({
      conflicts,
      note: "These records disagree with the shop classification. They are flagged for review and are not changed automatically."
    });
  } catch {
    return privateJson({ error: "The classification review list could not be loaded." }, 500);
  }
}
