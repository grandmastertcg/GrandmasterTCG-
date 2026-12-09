import { NextRequest, NextResponse } from "next/server";
import { PRODUCT_TYPES, fold } from "@/lib/catalogue";
import { providersFor, searchProviders } from "@/lib/catalogue-providers";
import { presentCatalogueCard, sourceCardId } from "@/lib/tcgdex";
import { tcgdexCode } from "@/lib/tcgdex-languages";
import { enforceRateLimit } from "@/lib/rate-limit";
import { marketplaceQuery } from "@/lib/search-text";
import { supabaseAdmin } from "@/lib/supabase";

const columns = "id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,slug,source,source_id,language";

function cardKey(sourceId: string | null) {
  return sourceCardId(sourceId);
}

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "catalogue-search");
  if (limited) return limited;
  const query = marketplaceQuery(request.nextUrl.searchParams.get("q") ?? "");
  const name = marketplaceQuery(request.nextUrl.searchParams.get("name") ?? "");
  const setName = marketplaceQuery(request.nextUrl.searchParams.get("set") ?? "");
  const number = marketplaceQuery(request.nextUrl.searchParams.get("number") ?? "");
  const game = request.nextUrl.searchParams.get("game")?.trim() ?? "";
  const language = request.nextUrl.searchParams.get("language")?.trim() ?? "";
  if (query.length < 2 && name.length < 2 && setName.length < 2 && number.length < 1) return NextResponse.json({ cards: [] });

  const db = supabaseAdmin();
  const pattern = `%${(query || name || setName || number).replace(/[%_]/g, "")}%`;
  let lookup = db.from("catalogue_cards").select(columns).is("retired_at", null).order("name").limit(80);
  if (game) lookup = lookup.eq("game", game);
  if (language) lookup = lookup.eq("language", language);
  if (name) lookup = lookup.ilike("name", `%${name.replace(/[%_]/g, "")}%`);
  if (setName) lookup = lookup.ilike("set_name", `%${setName.replace(/[%_]/g, "")}%`);
  if (number) lookup = lookup.ilike("card_number", `%${number.replace(/[%_]/g, "")}%`);
  let broad = db.from("catalogue_cards").select(columns).is("retired_at", null).order("name").limit(80);
  if (game) broad = broad.eq("game", game);
  if (language) broad = broad.eq("language", language);
  const first = query && !name && !setName && !number
    ? await broad.or(`name.ilike.${pattern},set_name.ilike.${pattern},set_code.ilike.${pattern},card_number.ilike.${pattern}`)
    : await lookup;
  const loaded = first.error && /language/.test(first.error.message)
    ? { data: [], error: null }
    : first.error && /retired_at|source_id|source/.test(first.error.message)
    ? await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,slug").order("name").limit(80).or(`name.ilike.${pattern},set_name.ilike.${pattern},set_code.ilike.${pattern},card_number.ilike.${pattern}`)
    : first;
  if (loaded.error) {
    if (/catalogue_cards|relation/.test(loaded.error.message)) return NextResponse.json({ cards: [], ready: false });
    return NextResponse.json({ error: "The catalogue could not be searched." }, { status: 500 });
  }

  const local = (loaded.data ?? [])
    .filter((card) => PRODUCT_TYPES.includes(card.product_type))
    .filter((card) => !game || card.game === game);
  const known = new Set(local.flatMap((card) => {
    const sourceId = "source_id" in card && typeof card.source_id === "string" ? card.source_id : "";
    return [cardKey(sourceId), sourceId].filter(Boolean);
  }));
  let remoteError = "";
  let remote: Awaited<ReturnType<typeof searchProviders>>["cards"] = [];
  const remoteGame = game || "Pokémon";
  const catalogueCode = tcgdexCode(language, true);
  const manual = Boolean(game) && providersFor(game).length === 0;
  if (providersFor(remoteGame).length && (remoteGame !== "Pokémon" || catalogueCode)) {
    const provider = await searchProviders({ game: remoteGame, name: name || query, setName, number, language: remoteGame === "Pokémon" && catalogueCode === "en" && !language ? "English" : language });
    remote = provider.cards.filter((card) => (!card.cardId || !known.has(card.cardId)) && (!card.sourceId || !known.has(card.sourceId)));
    remoteError = provider.error;
  }

  const needle = fold(name || query);
  const cards = [...local, ...remote]
    .sort((a, b) => {
      const aName = fold(a.name) === needle ? 0 : 1;
      const bName = fold(b.name) === needle ? 0 : 1;
      return aName - bName || a.name.localeCompare(b.name, "en");
    })
    .slice(0, 12)
    .map((card) => presentCatalogueCard(card));
  return NextResponse.json({ cards, providerError: remoteError, manual });
}
