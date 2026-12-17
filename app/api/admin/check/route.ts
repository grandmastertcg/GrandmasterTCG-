import { NextRequest, NextResponse } from "next/server";
import { requireShopAdmin } from "@/lib/admin-guard";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return NextResponse.json({ admin: false }, { status: 401 });
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ admin: false }, { status: 401 });
  const membership = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (membership.error) return NextResponse.json({ error: "Admin verification failed" }, { status: 500 });
  if (!membership.data) return NextResponse.json({ admin: false });
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  return NextResponse.json({ admin: true, enforced: admin.enforced, fresh: admin.fresh, assurance: admin.aal, mfaRequired: false });
}
