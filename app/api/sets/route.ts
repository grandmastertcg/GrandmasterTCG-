import { NextRequest, NextResponse } from "next/server";
import { SALE_GAMES } from "@/lib/catalog";
import { enforceRateLimit } from "@/lib/rate-limit";
import { setsFor } from "@/lib/sets";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "market-read");
  if (limited) return limited;
  const game = request.nextUrl.searchParams.get("game") ?? "";
  const sets = (SALE_GAMES as readonly string[]).includes(game) ? setsFor(game) : [];
  return NextResponse.json(
    { sets },
    { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" } }
  );
}
