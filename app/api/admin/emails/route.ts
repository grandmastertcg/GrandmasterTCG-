import { NextRequest, NextResponse } from "next/server";
import { retryAllowed } from "@/lib/email-delivery";
import { retryFailedEmail } from "@/lib/mail";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return null;
  const { data: admin } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return admin ? user : null;
}

export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const { data, error } = await supabaseAdmin()
    .from("email_deliveries")
    .select("id,kind,ref_id,status,http_status,provider_id,created_at,updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error && /email_deliveries/.test(error.message)) return NextResponse.json({ deliveries: [], tracking: false });
  if (error) return NextResponse.json({ error: "Email deliveries could not be loaded." }, { status: 500 });
  return NextResponse.json({
    tracking: true,
    deliveries: (data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      refId: row.ref_id,
      status: row.status,
      httpStatus: row.http_status,
      retryable: retryAllowed(row.status, row.provider_id, row.created_at),
      updatedAt: row.updated_at
    }))
  });
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const id = body && typeof body.id === "string" ? body.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "That email record was not found." }, { status: 400 });
  const result = await retryFailedEmail(id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
  return NextResponse.json({ ok: true, message: "The email was accepted. The payment was not repeated." });
}
