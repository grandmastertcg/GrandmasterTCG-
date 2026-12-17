import { NextRequest, NextResponse } from "next/server";
import { requireFreshAuth, requireShopAdmin } from "@/lib/admin-guard";
import { canActivateEnforcement } from "@/lib/admin-mfa";
import { enforceRateLimit } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  return json({ enforced: admin.enforced, fresh: admin.fresh, assurance: admin.aal });
}

export async function POST(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const limited = await enforceRateLimit(request, "mfa-step", admin.id);
  if (limited) return limited;
  if (admin.enforced) return json({ enforced: true });
  if (!admin.fresh) return json({ error: "Enrol an authenticator app and confirm a new code before making it mandatory." }, 403);
  const stepped = await requireFreshAuth(request, admin, "admin-mfa-enforce");
  if (!stepped.ok) return stepped.response;
  const listed = await supabaseAdmin().auth.admin.mfa.listFactors({ userId: admin.id });
  const verified = !listed.error && (listed.data?.factors ?? []).some((factor) => factor.factor_type === "totp" && factor.status === "verified");
  const decision = canActivateEnforcement({ verifiedFactor: verified, grantAccepted: true, alreadyEnforced: false });
  if (!decision.ok) return json({ error: decision.error }, 403);
  const saved = await supabaseAdmin().from("admin_mfa_policy").update({
    enforced: true,
    enforced_at: new Date().toISOString(),
    enforced_by: admin.id
  }).eq("id", 1).eq("enforced", false).select("enforced").maybeSingle();
  if (saved.error) return json({ error: "Authenticator confirmation is not installed on this database yet." }, 503);
  if (!saved.data?.enforced) return json({ error: "Mandatory authenticator sign-in was not switched on." }, 409);
  await supabaseAdmin().from("admin_mfa_audit").insert({ admin_id: admin.id, action: "enforce" });
  return json({ enforced: true });
}
