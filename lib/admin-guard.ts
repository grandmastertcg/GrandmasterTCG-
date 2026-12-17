import { NextRequest, NextResponse } from "next/server";
import { freshAuthRequired, isSensitiveAction, latestTotpAt, readTokenClaims, stepUpUses, type SensitiveAction } from "@/lib/admin-mfa";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

const GRANT = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NONCE = /^[A-Za-z0-9]{16,80}$/;

function privateJson(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

function missing(message: string) {
  return /admin_mfa_policy|admin_step_up|schema cache/i.test(message);
}

export async function readMfaPolicy() {
  const row = await supabaseAdmin().from("admin_mfa_policy").select("enforced").eq("id", 1).maybeSingle();
  if (row.error) {
    if (missing(row.error.message)) return { enforced: false, ready: false };
    throw new Error("The administrator sign-in policy could not be read.");
  }
  return { enforced: row.data?.enforced === true, ready: true };
}

async function verifiedFactor(userId: string) {
  const listed = await supabaseAdmin().auth.admin.mfa.listFactors({ userId });
  if (listed.error) return { verified: false, unavailable: true };
  const factors = listed.data?.factors ?? [];
  return { verified: factors.some((factor) => factor.factor_type === "totp" && factor.status === "verified"), unavailable: false };
}

export async function requireShopAdmin(request: NextRequest) {
  const header = request.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
  const user = token ? await userFromRequest(request) : null;
  if (!user) return { ok: false as const, response: privateJson({ error: "Administrator access required." }, 401) };
  const admin = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (admin.error) return { ok: false as const, response: privateJson({ error: "Administrator access required." }, 403) };
  if (!admin.data) return { ok: false as const, response: privateJson({ error: "Administrator access required." }, 403) };
  let policy: { enforced: boolean; ready: boolean };
  try {
    policy = await readMfaPolicy();
  } catch {
    return { ok: false as const, response: privateJson({ error: "Administrator access required." }, 403) };
  }
  const claims = readTokenClaims(token);
  if (policy.enforced && claims.aal !== "aal2") {
    return { ok: false as const, response: privateJson({ error: "Administrator sign-in needs an authenticator code.", code: "mfa_required", admin: true, enforced: true }, 403) };
  }
  const factor = await verifiedFactor(user.id);
  if (policy.enforced && factor.unavailable) {
    return { ok: false as const, response: privateJson({ error: "Administrator sign-in needs an authenticator code.", code: "mfa_required", admin: true, enforced: true }, 403) };
  }
  const fresh = freshAuthRequired({ enforced: policy.enforced, verifiedFactor: factor.verified, storageReady: policy.ready });
  return { ok: true as const, id: user.id, userId: user.id, token, aal: claims.aal, enforced: policy.enforced, fresh };
}

export async function requireFreshAuth(request: NextRequest, admin: { id: string; fresh: boolean }, action: SensitiveAction) {
  if (!admin.fresh) return { ok: true as const };
  if (!isSensitiveAction(action)) return { ok: false as const, response: privateJson({ error: "This action needs a new authenticator code.", code: "step_up_required" }, 403) };
  const grantId = request.headers.get("x-step-up") ?? "";
  const nonce = request.headers.get("x-step-nonce") ?? "";
  if (!GRANT.test(grantId) || !NONCE.test(nonce)) {
    return { ok: false as const, response: privateJson({ error: "This action needs a new authenticator code.", code: "step_up_required" }, 403) };
  }
  const used = await supabaseAdmin().rpc("consume_admin_step_up", { grant_id: grantId, actor: admin.id, requested: action, nonce });
  if (used.error || used.data !== true) {
    return { ok: false as const, response: privateJson({ error: "This action needs a new authenticator code.", code: "step_up_required" }, 403) };
  }
  return { ok: true as const };
}

export async function mintStepUp(adminId: string, token: string, action: string) {
  if (!isSensitiveAction(action)) return { error: "That confirmation is not available.", status: 400 as const };
  const claims = readTokenClaims(token);
  const at = latestTotpAt(claims.amr, Date.now());
  if (claims.aal !== "aal2" || at == null) return { error: "Enter a new authenticator code.", status: 403 as const };
  const saved = await supabaseAdmin().from("admin_step_up").insert({
    admin_id: adminId,
    action,
    auth_at: new Date(at).toISOString(),
    expires_at: new Date(at + 5 * 60 * 1000).toISOString(),
    max_uses: stepUpUses(action)
  }).select("id").single();
  if (saved.error) {
    if (missing(saved.error.message)) return { error: "Authenticator confirmation is not installed on this database yet.", status: 503 as const };
    if (/duplicate|unique/i.test(saved.error.message)) return { error: "That authenticator code has already been used.", status: 409 as const };
    return { error: "That authenticator code was not accepted.", status: 400 as const };
  }
  return { grantId: saved.data.id };
}
