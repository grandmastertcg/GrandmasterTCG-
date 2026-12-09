import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sellerName, userFromRequest } from "@/lib/require-user";
import {
  archiveConversation,
  blockUser,
  exportTrust,
  loadInbox,
  markTrustRead,
  openListingConversation,
  openSellerConversation,
  openShipmentConversation,
  reportMessage,
  sendMessage
} from "@/lib/trust-store";
import { trustStorageMissing } from "@/lib/trust";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

function notReady() {
  return json({ ready: false, error: "Messaging is not ready on this shop yet." }, 503);
}

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "message-read", user.id);
  if (limited) return limited;
  try {
    if (request.nextUrl.searchParams.get("export") === "1") return json({ ready: true, export: await exportTrust(user.id) });
    return json({ ready: true, ...(await loadInbox(user.id)) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (trustStorageMissing(message)) return notReady();
    return json({ error: "Messages could not be loaded." }, 400);
  }
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const action = String(body?.action ?? "");
  const writing = action === "send" || action === "open-listing" || action === "open-seller" || action === "open-order" || action === "report" || action === "block";
  const limited = await enforceRateLimit(request, writing ? action === "report" ? "report-write" : "message-write" : "message-read", user.id);
  if (limited) return limited;
  try {
    const name = sellerName(user);
    if (action === "open-listing") {
      const listingId = String(body?.listingId ?? "");
      if (!UUID.test(listingId)) return json({ error: "That listing could not be found." }, 400);
      const opened = await openListingConversation(user.id, listingId, name);
      if ("error" in opened) return json({ error: opened.error }, 400);
      return json({ ready: true, id: opened.id });
    }
    if (action === "open-seller") {
      const slug = String(body?.slug ?? "").slice(0, 80);
      if (!/^[a-z0-9-]{2,80}$/.test(slug)) return json({ error: "That seller could not be found." }, 400);
      const opened = await openSellerConversation(user.id, slug, name);
      if ("error" in opened) return json({ error: opened.error }, 400);
      return json({ ready: true, id: opened.id });
    }
    if (action === "open-order") {
      const shipmentId = String(body?.shipmentId ?? "");
      if (!UUID.test(shipmentId)) return json({ error: "That order could not be found." }, 400);
      const opened = await openShipmentConversation(user.id, shipmentId, name);
      if ("error" in opened) return json({ error: opened.error }, 400);
      return json({ ready: true, id: opened.id });
    }
    const conversationId = String(body?.conversationId ?? "");
    if (action === "send") {
      if (!UUID.test(conversationId)) return json({ error: "That conversation could not be found." }, 400);
      const sent = await sendMessage(user.id, conversationId, String(body?.body ?? ""), name);
      if ("error" in sent) return json({ error: sent.error }, 400);
      return json({ ready: true, ...sent });
    }
    if (action === "archive") {
      if (!UUID.test(conversationId)) return json({ error: "That conversation could not be found." }, 400);
      const saved = await archiveConversation(user.id, conversationId);
      if ("error" in saved) return json({ error: saved.error }, 400);
      return json({ ready: true });
    }
    if (action === "block") {
      if (!UUID.test(conversationId)) return json({ error: "That conversation could not be found." }, 400);
      const saved = await blockUser(user.id, conversationId);
      if ("error" in saved) return json({ error: saved.error }, 400);
      return json({ ready: true });
    }
    if (action === "report") {
      const messageId = String(body?.messageId ?? "");
      if (!UUID.test(messageId)) return json({ error: "That message could not be found." }, 400);
      const saved = await reportMessage(user.id, messageId, body?.reason, String(body?.note ?? ""));
      if ("error" in saved) return json({ error: saved.error }, 400);
      return json({ ready: true });
    }
    if (action === "read") {
      const notificationId = String(body?.notificationId ?? "");
      if (!UUID.test(notificationId)) return json({ error: "That update could not be found." }, 400);
      await markTrustRead(user.id, notificationId);
      return json({ ready: true });
    }
    return json({ error: "That message action is not available." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (trustStorageMissing(message)) return notReady();
    return json({ error: "That message could not be saved." }, 400);
  }
}
