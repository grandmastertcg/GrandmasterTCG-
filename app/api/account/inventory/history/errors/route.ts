import { NextRequest, NextResponse } from "next/server";
import { inventoryUpdateErrorCsv } from "@/lib/inventory-manage";
import { inventoryFailure, inventoryJson } from "@/lib/inventory-http";
import { loadAllUpdateRows, loadUpdateJob } from "@/lib/inventory-store";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return inventoryJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "inventory-history", user.id);
  if (limited) return limited;
  const jobId = request.nextUrl.searchParams.get("job") ?? "";
  const job = await loadUpdateJob(jobId, user.id);
  if (job.error) return inventoryFailure(job.error.message);
  if (!job.data) return inventoryJson({ error: "That inventory update is not on this account." }, 404);
  const loaded = await loadAllUpdateRows(jobId, user.id);
  if (loaded.error) return inventoryFailure(loaded.error);
  const rows = loaded.rows.filter((row) => ["invalid", "conflict", "failed", "skipped", "excluded"].includes(String(row.status))).map((row) => ({
    line: Number(row.line),
    listingId: String(row.listing_id ?? ""),
    status: String(row.status),
    message: String(row.message ?? "")
  }));
  return new NextResponse(inventoryUpdateErrorCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"grandmastertcg-inventory-errors.csv\"",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex"
    }
  });
}
