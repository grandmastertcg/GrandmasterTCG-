import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID.test(id)) return json({ enabled: false }, 404);
  const limited = await enforceRateLimit(request, "market-read", null);
  if (limited) return limited;
  try {
    const user = await userFromRequest(request);
    const db = supabaseAdmin();
    const settings = await db.from("listing_offer_settings").select("enabled,seller_id").eq("listing_id", id).maybeSingle();
    if (settings.error || !settings.data) return json({ enabled: false, own: false });
    return json({ enabled: settings.data.enabled === true, own: Boolean(user && settings.data.seller_id === user.id) });
  } catch {
    return json({ enabled: false, own: false });
  }
}
