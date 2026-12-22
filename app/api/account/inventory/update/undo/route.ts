import { NextRequest } from "next/server";
import { inventoryFailure, inventoryJson } from "@/lib/inventory-http";
import { undoUpdateJob } from "@/lib/inventory-store";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return inventoryJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "inventory-update", user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const jobId = String(body?.jobId ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return inventoryJson({ error: "Choose an inventory update." }, 400);
  const saved = await undoUpdateJob(jobId, user.id);
  if (saved.error) {
    if (saved.status === 500) return inventoryFailure(saved.error);
    return inventoryJson({ error: saved.error }, saved.status);
  }
  return inventoryJson(saved.result);
}
