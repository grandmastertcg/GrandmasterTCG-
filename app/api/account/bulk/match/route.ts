import { NextRequest } from "next/server";
import { bulkFailure, bulkJson } from "@/lib/bulk-http";
import { jobSummary, loadJob, matchJob } from "@/lib/bulk-store";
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
  const job = await loadJob(jobId, user.id);
  if (job.error) return bulkFailure(job.error.message);
  if (!job.data) return bulkJson({ error: "That bulk upload is not on this account." }, 404);
  if (job.data.status !== "mapped" && job.data.status !== "matched") return bulkJson({ error: "Match the columns before matching the catalogue." }, 400);
  const matched = await matchJob(jobId, user.id, job.data.destination as BulkDestination);
  if (matched) return bulkFailure(matched);
  const saved = await supabaseAdmin().from("bulk_import_jobs").update({ status: "matched", updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", user.id);
  if (saved.error) return bulkFailure(saved.error.message);
  const summary = await jobSummary(jobId, user.id);
  return bulkJson({ matched: true, counts: summary.counts });
}
