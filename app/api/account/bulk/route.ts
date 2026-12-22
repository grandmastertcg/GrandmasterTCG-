import { NextRequest } from "next/server";
import { bulkFailure, bulkJson } from "@/lib/bulk-http";
import { jobSummary, loadJob, loadJobRows, saveJobRows } from "@/lib/bulk-store";
import { BULK_DESTINATIONS, detectMapping, inspectBulkFile, readBulkTable, type BulkDestination } from "@/lib/bulk-upload";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return bulkJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "bulk-read", user.id);
  if (limited) return limited;
  const jobId = request.nextUrl.searchParams.get("job") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return bulkJson({ error: "Choose a bulk upload." }, 400);
  const job = await loadJob(jobId, user.id);
  if (job.error) return bulkFailure(job.error.message);
  if (!job.data) return bulkJson({ error: "That bulk upload is not on this account." }, 404);
  const page = Number(request.nextUrl.searchParams.get("page") ?? "1");
  const rows = await loadJobRows(jobId, user.id, Number.isInteger(page) ? page : 1);
  if (rows.error) return bulkFailure(rows.error.message);
  const summary = await jobSummary(jobId, user.id);
  if (summary.error) return bulkFailure(summary.error);
  return bulkJson({
    job: job.data,
    rows: rows.data ?? [],
    total: rows.count ?? 0,
    page: Number.isInteger(page) ? page : 1,
    counts: summary.counts
  });
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return bulkJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "bulk-upload", user.id);
  if (limited) return limited;
  const form = await request.formData();
  const file = form.get("file");
  const destination = String(form.get("destination") ?? "");
  if (!BULK_DESTINATIONS.includes(destination as BulkDestination)) return bulkJson({ error: "Choose a personal collection, inventory, or listing drafts." }, 400);
  if (!(file instanceof File)) return bulkJson({ error: "Choose a CSV file." }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const fileError = inspectBulkFile(file.name, file.size, bytes);
  if (fileError) return bulkJson({ error: fileError }, 400);
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const table = readBulkTable(text);
  if (table.error) return bulkJson({ error: table.error }, 400);
  const mapping = detectMapping(table.headers);
  const created = await supabaseAdmin().from("bulk_import_jobs").insert({
    owner_id: user.id,
    destination,
    status: "uploaded",
    filename: file.name.slice(0, 180),
    headers: table.headers,
    mapping,
    row_count: table.rows.length
  }).select("id").single();
  if (created.error || !created.data) return bulkFailure(created.error?.message ?? "missing");
  const saved = await saveJobRows(created.data.id, user.id, table.rows);
  if (saved) {
    await supabaseAdmin().from("bulk_import_jobs").delete().eq("id", created.data.id).eq("owner_id", user.id);
    return bulkFailure(saved);
  }
  return bulkJson({ jobId: created.data.id, headers: table.headers, mapping, rowCount: table.rows.length, destination });
}
