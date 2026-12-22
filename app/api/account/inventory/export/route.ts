import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { enforceRateLimit } from "@/lib/rate-limit";
import { inventoryManageCsv } from "@/lib/inventory-manage";
import { loadSellerSnapshots } from "@/lib/inventory-store";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function csvResponse(csv: string) {
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"inventory.csv\"",
      "Cache-Control": "no-store"
    }
  });
}

async function exportFor(userId: string, ids: string[], filter: URLSearchParams) {
  const loaded = await loadSellerSnapshots(userId, ids.length ? { ids } : { filter });
  if (loaded.error && /paused/.test(loaded.error)) {
    return NextResponse.json({ error: "Apply the seller tools migration before exporting inventory." }, { status: 503 });
  }
  if (loaded.error) return NextResponse.json({ error: "The inventory could not be exported." }, { status: 500 });
  return csvResponse(inventoryManageCsv(loaded.rows, new Date().toISOString()));
}

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "inventory-export", user.id);
  if (limited) return limited;
  const ids = (request.nextUrl.searchParams.get("ids") ?? "").split(",").filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 500);
  return exportFor(user.id, ids, request.nextUrl.searchParams);
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "inventory-export", user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => ({})) as { ids?: unknown; filter?: Record<string, unknown> };
  const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 10_000) : [];
  const filter = new URLSearchParams();
  if (body.filter && typeof body.filter === "object") {
    for (const [key, value] of Object.entries(body.filter)) {
      if (typeof value === "string" && value) filter.set(key, value);
    }
  }
  return exportFor(user.id, ids, filter);
}
