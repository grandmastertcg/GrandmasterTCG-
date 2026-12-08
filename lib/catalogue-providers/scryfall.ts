import { providerFetch } from "./http";
import { SCRYFALL_CATALOGUE_USE_PERMITTED, scryfallCode, scryfallFields, scryfallSearchText, type ScryfallCard } from "@/lib/scryfall";
import type { CatalogueProvider, CatalogueQuery, ProviderCard } from "./types";

const ENDPOINT = "https://api.scryfall.com";
const headers = {
  "User-Agent": "GrandmasterTCG/1.0 (https://grandmastertcg.co.uk)",
  Accept: "application/json"
};

function hit(card: ReturnType<typeof scryfallFields>[number]): ProviderCard {
  return {
    id: null,
    provider: "scryfall",
    cardId: card.providerCardId ?? null,
    sourceId: card.source_id,
    game: card.game,
    name: card.name,
    set_name: card.set_name,
    set_code: card.set_code,
    card_number: card.card_number,
    rarity: card.rarity,
    finish: card.finish,
    edition: card.edition,
    language: card.language,
    image_url: null
  };
}

export const scryfallProvider: CatalogueProvider = {
  id: "scryfall",
  games: ["Magic: The Gathering"],
  async search(query: CatalogueQuery) {
    if (!SCRYFALL_CATALOGUE_USE_PERMITTED) return [];
    const code = scryfallCode(query.language, true);
    if (!code) return [];
    const text = scryfallSearchText({
      name: query.name,
      setName: query.setName,
      number: query.number,
      language: code
    });
    if (!text) return [];
    const url = `${ENDPOINT}/cards/search?q=${encodeURIComponent(text)}&unique=prints`;
    try {
      const body = await providerFetch<{ data?: ScryfallCard[] }>("scryfall", url, headers);
      return (body.data ?? []).flatMap((card) => scryfallFields(card).map(hit)).slice(0, 20);
    } catch (error) {
      if (error instanceof Error && error.message === "That card was not found.") return [];
      throw error;
    }
  }
};

export async function scryfallJson<T>(path: string): Promise<T> {
  if (!SCRYFALL_CATALOGUE_USE_PERMITTED) throw new Error("Magic catalogue downloads are switched off until permission for this shop is confirmed.");
  return providerFetch<T>("scryfall", `${ENDPOINT}${path}`, headers);
}
