import { NextRequest, NextResponse } from "next/server";
import { importTcgdexCard } from "@/lib/catalogue-save";
import { tcgdexCode } from "@/lib/tcgdex-languages";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "catalogue-import", user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const provider = body && typeof body === "object" ? String(body.provider ?? "") : "";
  const cardId = body && typeof body === "object" ? String(body.cardId ?? "").trim() : "";
  const language = body && typeof body === "object" ? String(body.language ?? "") : "";
  if (provider !== "tcgdex") return NextResponse.json({ error: "That card provider is not available." }, { status: 400 });
  if (language.trim() && !tcgdexCode(language)) return NextResponse.json({ error: "That language is not in the catalogue." }, { status: 400 });
  try {
    const cards = await importTcgdexCard(cardId, language);
    return NextResponse.json({ cards });
  } catch (error) {
    const message = error instanceof Error ? error.message : "That card could not be imported.";
    const status = /not found|could not be imported|Pocket/.test(message) ? 400 : 503;
    return NextResponse.json({ error: message }, { status });
  }
}
