import { NextRequest } from "next/server";
import { bulkFailure, bulkJson } from "@/lib/bulk-http";
import { editJobRows, loadJob } from "@/lib/bulk-store";
import { penceFromPounds } from "@/lib/card-scan";
import { saleCondition } from "@/lib/catalog";
import { type BulkDestination } from "@/lib/bulk-upload";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return bulkJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "bulk-upload", user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const jobId = String(body?.jobId ?? "");
  const job = await loadJob(jobId, user.id);
  if (job.error) return bulkFailure(job.error.message);
  if (!job.data) return bulkJson({ error: "That bulk upload is not on this account." }, 404);
  if (job.data.status !== "matched") return bulkJson({ error: "Review the matched cards before editing them." }, 400);
  const lines = Array.isArray(body?.lines) ? body.lines.map(Number).filter((line: number) => Number.isInteger(line)) : [];
  if (!lines.length) return bulkJson({ error: "Choose the rows to edit." }, 400);
  const patch: { quantity?: number; condition?: string; askingPence?: number | null; purchasePence?: number | null; decision?: string } = {};
  if (body?.quantity != null && body.quantity !== "") patch.quantity = Number(body.quantity);
  if (typeof body?.condition === "string" && body.condition) {
    const condition = saleCondition(body.condition);
    if (!condition) return bulkJson({ error: "Choose a condition." }, 400);
    patch.condition = condition;
  }
  if (typeof body?.askingPrice === "string") {
    const parsed = penceFromPounds(body.askingPrice);
    if ("error" in parsed) return bulkJson({ error: parsed.error }, 400);
    patch.askingPence = parsed.pence;
  }
  if (typeof body?.purchasePrice === "string") {
    const parsed = penceFromPounds(body.purchasePrice);
    if ("error" in parsed) return bulkJson({ error: parsed.error }, 400);
    patch.purchasePence = parsed.pence;
  }
  if (typeof body?.decision === "string") patch.decision = body.decision;
  const edited = await editJobRows(jobId, user.id, job.data.destination as BulkDestination, lines, patch);
  if (edited) return bulkJson({ error: edited }, 400);
  return bulkJson({ edited: lines.length });
}
