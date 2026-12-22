import { NextRequest, NextResponse } from "next/server";
import { bulkFailure, bulkJson } from "@/lib/bulk-http";
import { loadAllJobRows, loadJob } from "@/lib/bulk-store";
import { errorReportCsv } from "@/lib/bulk-upload";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return bulkJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "bulk-read", user.id);
  if (limited) return limited;
  const jobId = request.nextUrl.searchParams.get("job") ?? "";
  const job = await loadJob(jobId, user.id);
  if (job.error) return bulkFailure(job.error.message);
  if (!job.data) return bulkJson({ error: "That bulk upload is not on this account." }, 404);
  const loaded = await loadAllJobRows(jobId, user.id);
  if (loaded.error) return bulkFailure(loaded.error);
  const rows = loaded.rows.filter((row) => row.status === "invalid" || row.status === "unmatched" || row.status === "warning" || row.status === "duplicate").map((row) => {
    const card = row.card && typeof row.card === "object" ? row.card as { name?: string } : {};
    return { line: Number(row.line), status: String(row.status), message: String(row.message ?? ""), name: String(card.name ?? "") };
  });
  return new NextResponse(errorReportCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"grandmastertcg-bulk-errors.csv\"",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex"
    }
  });
}
