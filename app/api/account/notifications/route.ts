import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { loadAccountNotices, loadNoticePreferences, markAllNoticesRead, markNoticeRead, saveNoticePreferences } from "@/lib/account-notifications";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const url = new URL(request.url);
  try {
    if (url.searchParams.get("prefs") === "1") return NextResponse.json(await loadNoticePreferences(user.id));
    return NextResponse.json(await loadAccountNotices(user.id, url.searchParams.get("category") ?? ""));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Notifications could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  try {
    if (body.action === "read-all") {
      const count = await markAllNoticesRead(user.id);
      return NextResponse.json({ ok: true, count });
    }
    if (body.action === "read" && /^[0-9a-f-]{36}$/i.test(String(body.id ?? ""))) {
      await markNoticeRead(user.id, String(body.id));
      return NextResponse.json({ ok: true });
    }
    if (body.action === "prefs") {
      const muted = Array.isArray(body.muted) ? body.muted.map((value: unknown) => String(value)) : [];
      return NextResponse.json({ ok: true, muted: await saveNoticePreferences(user.id, muted) });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Notifications could not be updated." }, { status: 400 });
  }
}
