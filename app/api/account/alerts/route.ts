import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { userFromRequest } from "@/lib/require-user";
import { loadSellerAlerts } from "@/lib/low-stock";

export async function GET(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    return NextResponse.json({ alerts: await loadSellerAlerts(user.id) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Seller alerts could not be loaded.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const body = await request.json();
    const id = String(body.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown alert." }, { status: 400 });
    const saved = await supabaseAdmin()
      .from("trust_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("owner_id", user.id)
      .eq("kind", "low_stock")
      .select("id")
      .maybeSingle();
    if (saved.error) throw saved.error;
    if (!saved.data) return NextResponse.json({ error: "That alert is not yours." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The alert could not be updated.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
