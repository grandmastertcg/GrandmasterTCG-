import { NextRequest } from "next/server";
import { bulkFailure, bulkJson } from "@/lib/bulk-http";
import { confirmJob, loadJob } from "@/lib/bulk-store";
import { type BulkDestination } from "@/lib/bulk-upload";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return bulkJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "bulk-upload", user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const jobId = String(body?.jobId ?? "");
  const confirmKey = String(body?.confirmKey ?? "").slice(0, 80);
  if (!confirmKey) return bulkJson({ error: "Confirm the import again." }, 400);
  const job = await loadJob(jobId, user.id);
  if (job.error) return bulkFailure(job.error.message);
  if (!job.data) return bulkJson({ error: "That bulk upload is not on this account." }, 404);
  if (job.data.status === "imported" && job.data.result) return bulkJson({ ...(job.data.result as object), repeated: true });
  if (job.data.status === "importing") return bulkJson({ error: "This import is already being saved." }, 409);
  if (job.data.status !== "matched") return bulkJson({ error: "Review the cards before confirming the import." }, 400);
  const locked = await supabaseAdmin().from("bulk_import_jobs").update({ status: "importing", confirm_key: confirmKey, updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", user.id).eq("status", "matched").select("id");
  if (locked.error) return bulkFailure(locked.error.message);
  if (!locked.data?.length) return bulkJson({ error: "This import is already being saved." }, 409);
  const result = await confirmJob(jobId, user.id, job.data.destination as BulkDestination);
  if (result.error) {
    await supabaseAdmin().from("bulk_import_jobs").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", user.id);
    return bulkFailure(result.error);
  }
  const summary = { added: result.added, merged: result.merged, updated: result.updated, skipped: result.skipped, drafts: result.drafts };
  const saved = await supabaseAdmin().from("bulk_import_jobs").update({ status: "imported", result: summary, updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", user.id);
  if (saved.error) return bulkFailure(saved.error.message);
  return bulkJson(summary);
}
