import { NextRequest } from "next/server";
import { bulkFailure, bulkJson } from "@/lib/bulk-http";
import { applyMapping, loadJob } from "@/lib/bulk-store";
import { BULK_FIELDS, mappingReady, type BulkDestination, type BulkMapping } from "@/lib/bulk-upload";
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
  if (job.data.status === "imported" || job.data.status === "importing") return bulkJson({ error: "This upload has already been confirmed." }, 409);
  const headers = Array.isArray(job.data.headers) ? job.data.headers.map((value: unknown) => String(value)) : [];
  const mapping: BulkMapping = {};
  const incoming = body?.mapping && typeof body.mapping === "object" ? body.mapping as Record<string, unknown> : {};
  for (const field of BULK_FIELDS) {
    const index = Number(incoming[field.id]);
    if (Number.isInteger(index) && index >= 0 && index < headers.length) mapping[field.id] = index;
  }
  if (!mappingReady(mapping)) return bulkJson({ error: "Match the card name, game, set, language, condition and quantity columns." }, 400);
  const applied = await applyMapping(jobId, user.id, mapping, job.data.destination as BulkDestination);
  if (applied) return bulkFailure(applied);
  const saved = await supabaseAdmin().from("bulk_import_jobs").update({ mapping, status: "mapped", updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", user.id);
  if (saved.error) return bulkFailure(saved.error.message);
  return bulkJson({ mapped: true });
}
