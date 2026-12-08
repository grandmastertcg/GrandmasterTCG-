import { SCRYFALL_CATALOGUE_USE_PERMITTED } from "@/lib/scryfall";
import { scryfallProvider } from "./scryfall";
import { tcgdexProvider } from "./tcgdex";
import type { CatalogueProvider, CatalogueQuery } from "./types";

const providers: CatalogueProvider[] = SCRYFALL_CATALOGUE_USE_PERMITTED ? [tcgdexProvider, scryfallProvider] : [tcgdexProvider];

export function providersFor(game: string) {
  if (!game) return providers;
  return providers.filter((provider) => provider.games.includes(game));
}

export async function searchProviders(query: CatalogueQuery) {
  const found = await Promise.all(providersFor(query.game).map(async (provider) => {
    try {
      return { cards: await provider.search(query), error: "" };
    } catch (error) {
      return { cards: [], error: error instanceof Error ? error.message : "The card provider could not be searched." };
    }
  }));
  return {
    cards: found.flatMap((result) => result.cards),
    error: found.map((result) => result.error).find(Boolean) ?? ""
  };
}
