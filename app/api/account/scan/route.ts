import { NextRequest, NextResponse } from "next/server";
import { fold } from "@/lib/catalogue";
import { authorisedScanImage, normaliseScanQuery, type ScanMatch } from "@/lib/card-scan";
import { searchProviders } from "@/lib/catalogue-providers";
import { displayableImage } from "@/lib/tcgdex";
import { tcgdexCode } from "@/lib/tcgdex-languages";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const columns = "id,game,name,set_name,card_number,language,edition,finish,rarity,image_url";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "scan-search", user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "The card search could not be read." }, 400);
  const parsed = normaliseScanQuery(body as Record<string, unknown>);
  if ("error" in parsed) return json({ error: parsed.error }, 400);
  const { query } = parsed;
  const local = await localMatches(query);
  if (local.error) return json({ error: local.error }, local.status);
  const remote = query.game === "Pokémon" && tcgdexCode(query.language, false) ? await providerMatches(query) : [];
  const seen = new Set(local.matches.map((match) => `${fold(match.name)}|${fold(match.setName)}|${fold(match.cardNumber)}|${fold(match.language)}|${fold(match.edition)}|${fold(match.finish)}`));
  const matches = [...local.matches, ...remote.filter((match) => !seen.has(`${fold(match.name)}|${fold(match.setName)}|${fold(match.cardNumber)}|${fold(match.language)}|${fold(match.edition)}|${fold(match.finish)}`))].slice(0, 8);
  return json({ matches, manual: query.game !== "Pokémon" });
}

async function localMatches(query: { game: string; name: string; setName: string; cardNumber: string; language: string }) {
  let lookup = supabaseAdmin().from("catalogue_cards").select(columns).eq("game", query.game).is("retired_at", null).limit(8);
  if (query.language) lookup = lookup.eq("language", query.language);
  if (query.name) lookup = lookup.ilike("name", `%${query.name.replace(/[%_]/g, "")}%`);
  if (query.setName) lookup = lookup.ilike("set_name", `%${query.setName.replace(/[%_]/g, "")}%`);
  if (query.cardNumber) lookup = lookup.ilike("card_number", `%${query.cardNumber.replace(/[%_]/g, "")}%`);
  const loaded = await lookup;
  if (loaded.error) {
    if (/catalogue_cards|relation|retired_at/.test(loaded.error.message)) return { matches: [] as ScanMatch[], error: "", status: 200 };
    return { matches: [] as ScanMatch[], error: "The catalogue could not be searched.", status: 500 };
  }
  const matches = (loaded.data ?? []).map((row): ScanMatch => ({
    catalogueId: String(row.id),
    source: "catalogue",
    game: String(row.game ?? ""),
    name: String(row.name ?? ""),
    setName: String(row.set_name ?? ""),
    cardNumber: String(row.card_number ?? ""),
    language: String(row.language ?? ""),
    edition: String(row.edition ?? ""),
    finish: String(row.finish ?? ""),
    rarity: String(row.rarity ?? ""),
    imageUrl: authorisedScanImage(displayableImage(typeof row.image_url === "string" ? row.image_url : null))
  }));
  return { matches, error: "", status: 200 };
}

async function providerMatches(query: { game: string; name: string; setName: string; cardNumber: string; language: string }) {
  try {
    const found = await searchProviders({ game: query.game, name: query.name, setName: query.setName, number: query.cardNumber, language: query.language });
    return found.cards.filter((card) => card.provider === "tcgdex").map((card): ScanMatch => ({
      catalogueId: null,
      source: "tcgdex",
      game: card.game,
      name: card.name,
      setName: card.set_name,
      cardNumber: card.card_number,
      language: card.language ?? "",
      edition: card.edition ?? "",
      finish: card.finish ?? "",
      rarity: card.rarity ?? "",
      imageUrl: null
    }));
  } catch {
    return [];
  }
}
