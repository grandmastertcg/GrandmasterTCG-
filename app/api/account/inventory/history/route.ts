import { NextRequest } from "next/server";
import { futureInventorySync } from "@/lib/inventory-manage";
import { inventoryFailure, inventoryJson } from "@/lib/inventory-http";
import { listUpdateHistory } from "@/lib/inventory-store";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return inventoryJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "inventory-history", user.id);
  if (limited) return limited;
  const loaded = await listUpdateHistory(user.id);
  if (loaded.error) return inventoryFailure(loaded.error.message);
  return inventoryJson({ jobs: loaded.data ?? [], sync: futureInventorySync() });
}
