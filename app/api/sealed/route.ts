import { NextRequest, NextResponse } from "next/server";
import { isSealedKind } from "@/lib/sealed";
import { searchSealedProducts } from "@/lib/sealed-store";
import { enforceRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "market-read");
  if (limited) return limited;
  const params = request.nextUrl.searchParams;
  const kind = params.get("kind") ?? "";
  const result = await searchSealedProducts({
    q: params.get("q") ?? "",
    game: params.get("game") ?? "",
    kind: kind && isSealedKind(kind) ? kind : "",
    language: params.get("language") ?? "",
    sort: params.get("sort") ?? "name"
  });
  return NextResponse.json(result);
}
