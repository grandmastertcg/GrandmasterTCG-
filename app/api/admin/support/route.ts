import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { containsSensitive, supportHttpStatus } from "@/lib/support-centre";
import { applySupportAction, loadSupportRecord, searchSupportAccounts, supportStorageMissing } from "@/lib/support-store";
import { supabaseAdmin } from "@/lib/supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  if (status < 400 && containsSensitive(body)) {
    return NextResponse.json({ error: "That record could not be shown." }, { status: 500, headers: privateHeaders() });
  }
  return NextResponse.json(body, { status, headers: privateHeaders() });
}

function privateHeaders() {
  return { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" };
}

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  const admin = user
    ? await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle()
    : { data: null, error: null };
  const status = supportHttpStatus(user, Boolean(user && admin.data && !admin.error));
  if (status !== 200 || !user) return { response: json({ error: "Administrator access required." }, status) };
  return { user };
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if ("response" in admin) return admin.response;
  const limited = await enforceRateLimit(request, "support-read", admin.user.id);
  if (limited) return limited;
  const userId = request.nextUrl.searchParams.get("user") ?? "";
  const query = request.nextUrl.searchParams.get("q") ?? "";
  try {
    if (userId) {
      if (!UUID.test(userId)) return json({ error: "That account could not be found." }, 400);
      const loaded = await loadSupportRecord(admin.user.id, userId);
      if ("error" in loaded) return json({ error: loaded.error }, loaded.status);
      return json({ record: loaded.record });
    }
    if (!query.trim()) return json({ matches: [] });
    const found = await searchSupportAccounts(admin.user.id, query);
    if ("error" in found) return json({ error: found.error }, found.status);
    return json({ matches: found.matches });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (supportStorageMissing(message)) return json({ error: "Seller support is not installed on this database yet." }, 503);
    return json({ error: "The support record could not be loaded." }, 400);
  }
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if ("response" in admin) return admin.response;
  const limited = await enforceRateLimit(request, "support-write", admin.user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return json({ error: "That account change could not be read." }, 400);
  try {
    const saved = await applySupportAction(admin.user.id, request, body);
    if ("response" in saved) return saved.response;
    if ("error" in saved) return json({ error: saved.error }, saved.status);
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (supportStorageMissing(message)) return json({ error: "Seller support is not installed on this database yet." }, 503);
    return json({ error: "That account change could not be saved." }, 400);
  }
}
