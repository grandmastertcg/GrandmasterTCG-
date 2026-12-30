import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { userFromRequest } from "@/lib/require-user";
import { loadOrderDesk } from "@/lib/order-desk";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const db = supabaseAdmin();
  const { data: admin } = await db.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  const url = new URL(request.url);
  try {
    const desk = await loadOrderDesk(user.id, Boolean(admin), {
      q: url.searchParams.get("q") ?? "",
      role: (url.searchParams.get("role") as "buyer" | "seller" | "all") || "all",
      delivery: url.searchParams.get("delivery") ?? "",
      payout: url.searchParams.get("payout") ?? ""
    });
    return NextResponse.json(desk);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Orders could not be loaded." }, { status: 500 });
  }
}
