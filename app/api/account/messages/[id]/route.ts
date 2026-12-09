import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { loadConversation } from "@/lib/trust-store";
import { trustStorageMissing } from "@/lib/trust";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "message-read", user.id);
  if (limited) return limited;
  const { id } = await context.params;
  if (!UUID.test(id)) return json({ error: "That conversation could not be found." }, 400);
  try {
    const conversation = await loadConversation(user.id, id);
    if (!conversation) return json({ error: "That conversation is not yours." }, 404);
    return json({ ready: true, conversation });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (trustStorageMissing(message)) return json({ ready: false, error: "Messaging is not ready on this shop yet." }, 503);
    return json({ error: "That conversation could not be loaded." }, 400);
  }
}
