import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { loadModerationQueue, loadReportedConversation, moderate } from "@/lib/trust-store";
import { trustStorageMissing } from "@/lib/trust";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return null;
  const { data, error } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !data) return null;
  return user;
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) return json({ error: "Administrator access required." }, 403);
  const limited = await enforceRateLimit(request, "moderation-read", admin.id);
  if (limited) return limited;
  const conversationId = request.nextUrl.searchParams.get("conversation") ?? "";
  try {
    if (conversationId) {
      if (!UUID.test(conversationId)) return json({ error: "That conversation could not be found." }, 400);
      const messages = await loadReportedConversation(admin.id, conversationId);
      if (!messages) return json({ error: "That conversation has no report." }, 404);
      return json({ ready: true, messages });
    }
    return json({ ready: true, ...(await loadModerationQueue()) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (trustStorageMissing(message)) return json({ ready: false, error: "Moderation is not ready on this shop yet." }, 503);
    return json({ error: "Moderation could not be loaded." }, 400);
  }
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) return json({ error: "Administrator access required." }, 403);
  const limited = await enforceRateLimit(request, "moderation-write", admin.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const targetId = String(body?.targetId ?? "");
  if (!UUID.test(targetId)) return json({ error: "That report could not be found." }, 400);
  try {
    const saved = await moderate(admin.id, String(body?.action ?? ""), targetId, String(body?.note ?? ""), Number(body?.days ?? 30));
    if ("error" in saved) return json({ error: saved.error }, 400);
    return json({ ready: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (trustStorageMissing(message)) return json({ ready: false, error: "Moderation is not ready on this shop yet." }, 503);
    return json({ error: "That moderation decision could not be saved." }, 400);
  }
}
