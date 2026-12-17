import { NextRequest } from "next/server";
import { requireShopAdmin, mintStepUp } from "@/lib/admin-guard";
import { enforceRateLimit } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const limited = await enforceRateLimit(request, "mfa-step", admin.id);
  if (limited) return limited;
  if (!admin.fresh) {
    return Response.json({ error: "An authenticator code is not required yet." }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }
  const body = await request.json().catch(() => null) as { action?: unknown } | null;
  const minted = await mintStepUp(admin.id, admin.token, String(body?.action ?? ""));
  if ("error" in minted) {
    return Response.json({ error: minted.error }, { status: minted.status, headers: { "Cache-Control": "private, no-store" } });
  }
  return Response.json({ grantId: minted.grantId }, { headers: { "Cache-Control": "private, no-store" } });
}
