import { NextRequest } from "next/server";
import { inspectInventoryFile } from "@/lib/inventory-manage";
import { inventoryFailure, inventoryJson } from "@/lib/inventory-http";
import { createSpreadsheetPreview, loadUpdateJob, loadUpdateRows } from "@/lib/inventory-store";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return inventoryJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "inventory-history", user.id);
  if (limited) return limited;
  const jobId = request.nextUrl.searchParams.get("job") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return inventoryJson({ error: "Choose an inventory update." }, 400);
  const job = await loadUpdateJob(jobId, user.id);
  if (job.error) return inventoryFailure(job.error.message);
  if (!job.data) return inventoryJson({ error: "That inventory update is not on this account." }, 404);
  const page = Number(request.nextUrl.searchParams.get("page") ?? "1");
  const rows = await loadUpdateRows(jobId, user.id, Number.isInteger(page) ? page : 1);
  if (rows.error) return inventoryFailure(rows.error.message);
  return inventoryJson({ job: job.data, rows: rows.data ?? [], total: rows.count ?? 0, page: Number.isInteger(page) ? page : 1 });
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return inventoryJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "inventory-update", user.id);
  if (limited) return limited;
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return inventoryJson({ error: "Choose a CSV file." }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const fileError = inspectInventoryFile(file.name, file.size, text);
  if (fileError) return inventoryJson({ error: fileError }, 400);
  const preview = await createSpreadsheetPreview(user.id, file.name, text);
  if (preview.error) {
    if (/Listing ID|10,000|header row/.test(preview.error)) return inventoryJson({ error: preview.error }, 400);
    return inventoryFailure(preview.error);
  }
  const counts = preview.rows.reduce<Record<string, number>>((all, row) => {
    all[row.status] = (all[row.status] ?? 0) + 1;
    return all;
  }, {});
  return inventoryJson({ jobId: preview.jobId, rowCount: preview.rows.length, counts });
}
