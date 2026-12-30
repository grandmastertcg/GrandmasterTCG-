import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { attachEvidence, loadEvidencePath, respondToCase, sendCaseToAdmin } from "@/lib/protection-cases";
import { supabaseAdmin } from "@/lib/supabase";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown case." }, { status: 400 });
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("photo");
      if (!(file instanceof File)) return NextResponse.json({ error: "Choose a photo." }, { status: 400 });
      await attachEvidence({ userId: user.id, caseId: id, bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type });
      return NextResponse.json({ ok: true });
    }
    const body = await request.json().catch(() => ({}));
    if (body.action === "respond") {
      await respondToCase({ userId: user.id, caseId: id, response: String(body.response ?? "") });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "review") {
      const { data: admin } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
      await sendCaseToAdmin({ userId: user.id, caseId: id, isAdmin: Boolean(admin) });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The case could not be updated." }, { status: 400 });
  }
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await context.params;
  const evidenceId = new URL(request.url).searchParams.get("evidence") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(evidenceId)) return NextResponse.json({ error: "Unknown evidence." }, { status: 400 });
  const db = supabaseAdmin();
  const { data: admin } = await db.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  try {
    const path = await loadEvidencePath(user.id, id, evidenceId, Boolean(admin));
    const downloaded = await db.storage.from("card-photos").download(path);
    if (downloaded.error || !downloaded.data) return NextResponse.json({ error: "The evidence could not be opened." }, { status: 404 });
    return new NextResponse(await downloaded.data.arrayBuffer(), { headers: { "content-type": downloaded.data.type || "application/octet-stream", "cache-control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The evidence could not be opened." }, { status: 400 });
  }
}
