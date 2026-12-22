import { NextRequest } from "next/server";
import { bulkFailure, bulkJson } from "@/lib/bulk-http";
import { loadJob } from "@/lib/bulk-store";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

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
  if (job.data.status === "importing" || job.data.status === "imported") {
    return bulkJson({ error: "This import has already started, so it cannot be cancelled." }, 409);
  }
  const removed = await supabaseAdmin().from("bulk_import_jobs").delete().eq("id", jobId).eq("owner_id", user.id).select("id");
  if (removed.error) return bulkFailure(removed.error.message);
  return bulkJson({ cancelled: true });
}
