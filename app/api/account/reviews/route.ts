import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sellerName, userFromRequest } from "@/lib/require-user";
import { loadReviews, reportReview, respondToReview, submitReview } from "@/lib/trust-store";
import { trustStorageMissing } from "@/lib/trust";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "message-read", user.id);
  if (limited) return limited;
  try {
    return json({ ready: true, ...(await loadReviews(user.id)) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (trustStorageMissing(message)) return json({ ready: false, error: "Reviews are not ready on this shop yet." }, 503);
    return json({ error: "Reviews could not be loaded." }, 400);
  }
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const action = String(body?.action ?? "");
  const limited = await enforceRateLimit(request, action === "report" ? "report-write" : "review-write", user.id);
  if (limited) return limited;
  try {
    if (action === "submit") {
      const shipmentId = String(body?.shipmentId ?? "");
      if (!UUID.test(shipmentId)) return json({ error: "That parcel could not be found." }, 400);
      const saved = await submitReview(user.id, shipmentId, body ?? {}, sellerName(user));
      if ("error" in saved) return json({ error: saved.error }, 400);
      return json({ ready: true, id: saved.id });
    }
    if (action === "respond") {
      const reviewId = String(body?.reviewId ?? "");
      if (!UUID.test(reviewId)) return json({ error: "That review could not be found." }, 400);
      const saved = await respondToReview(user.id, reviewId, String(body?.response ?? ""));
      if ("error" in saved) return json({ error: saved.error }, 400);
      return json({ ready: true });
    }
    if (action === "report") {
      const reviewId = String(body?.reviewId ?? "");
      if (!UUID.test(reviewId)) return json({ error: "That review could not be found." }, 400);
      const saved = await reportReview(user.id, reviewId, body?.reason, String(body?.note ?? ""));
      if ("error" in saved) return json({ error: saved.error }, 400);
      return json({ ready: true });
    }
    return json({ error: "That review action is not available." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (trustStorageMissing(message)) return json({ ready: false, error: "Reviews are not ready on this shop yet." }, 503);
    return json({ error: "That review could not be saved." }, 400);
  }
}
