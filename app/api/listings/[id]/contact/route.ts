import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { trustStorageMissing } from "@/lib/trust";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const limited = await enforceRateLimit(request, "market-read");
  if (limited) return limited;
  const { id } = await context.params;
  if (!UUID.test(id)) return json({ ready: false, own: false });
  try {
    const db = supabaseAdmin();
    const probe = await db.from("conversations").select("id").limit(1);
    if (probe.error) return json({ ready: false, own: false });
    const user = await userFromRequest(request);
    const product = await db.from("products").select("seller_id,active").eq("id", id).maybeSingle();
    if (product.error || !product.data || product.data.active === false || !product.data.seller_id) return json({ ready: false, own: false });
    return json({ ready: true, own: user?.id === product.data.seller_id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (trustStorageMissing(message) || /not configured/i.test(message)) return json({ ready: false, own: false });
    return json({ ready: false, own: false });
  }
}
