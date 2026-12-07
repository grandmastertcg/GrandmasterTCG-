import { fold } from "@/lib/catalogue";
import { isPocketSet, tcgdexImage, type TcgdexSet, type TcgdexSetBrief, type TcgdexSetCard } from "@/lib/tcgdex";
import { providerFetch } from "./http";
import type { CatalogueProvider, CatalogueQuery, ProviderCard } from "./types";

const ENDPOINT = "https://api.tcgdex.net/v2/en";
const memory = new Map<string, { at: number; value: unknown }>();

function remember<T>(key: string, ttl: number, value: T) {
  memory.set(key, { at: Date.now() + ttl, value });
  return value;
}

function recall<T>(key: string) {
  const hit = memory.get(key);
  if (!hit || hit.at < Date.now()) return null;
  return hit.value as T;
}

async function loadSets() {
  const cached = recall<TcgdexSetBrief[]>("tcgdex:sets");
  if (cached) return cached;
  const sets = await providerFetch<TcgdexSetBrief[]>("tcgdex", `${ENDPOINT}/sets`);
  return remember("tcgdex:sets", 60 * 60 * 1000, sets);
}

async function loadSet(id: string) {
  const key = `tcgdex:set:${id}`;
  const cached = recall<TcgdexSet>(key);
  if (cached) return cached;
  const set = await providerFetch<TcgdexSet>("tcgdex", `${ENDPOINT}/sets/${encodeURIComponent(id)}`);
  return remember(key, 60 * 60 * 1000, set);
}

function setIdOf(card: TcgdexSetCard) {
  const suffix = `-${card.localId}`;
  return card.id.endsWith(suffix) ? card.id.slice(0, -suffix.length) : card.id.split("-")[0];
}

function hit(card: TcgdexSetCard, setName: string, setCode: string): ProviderCard {
  return {
    id: null,
    provider: "tcgdex",
    cardId: card.id,
    sourceId: null,
    game: "Pokémon",
    name: card.name,
    set_name: setName,
    set_code: setCode,
    card_number: String(card.localId ?? ""),
    rarity: null,
    finish: "",
    edition: "",
    language: "English",
    image_url: tcgdexImage(card.image, "low")
  };
}

export const tcgdexProvider: CatalogueProvider = {
  id: "tcgdex",
  games: ["Pokémon"],
  async search(query: CatalogueQuery) {
    const name = query.name.trim();
    const setName = query.setName.trim();
    const number = query.number.trim();
    if (name.length < 2 && setName.length < 2) return [];
    if (number && name.length < 2 && setName.length < 2) return [];
    const cacheKey = `tcgdex:search:${fold(name)}|${fold(setName)}|${fold(number)}`;
    const cached = recall<ProviderCard[]>(cacheKey);
    if (cached) return cached;

    const sets = await loadSets();
    const byId = new Map(sets.map((set) => [set.id, set]));
    let cards: ProviderCard[] = [];
    if (setName.length >= 2) {
      const matches = sets.filter((set) => !isPocketSet(set) && fold(set.name).includes(fold(setName))).slice(0, 2);
      for (const set of matches) {
        const detail = await loadSet(set.id);
        for (const card of detail.cards ?? []) {
          if (name && !fold(card.name).includes(fold(name))) continue;
          if (number && !fold(String(card.localId ?? "")).includes(fold(number))) continue;
          cards.push(hit(card, detail.name, detail.id));
        }
      }
    } else {
      const params = ["pagination:itemsPerPage=20"];
      if (name) params.push(`name=${encodeURIComponent(name)}`);
      if (number) params.push(`localId=${encodeURIComponent(number)}`);
      const found = await providerFetch<TcgdexSetCard[]>("tcgdex", `${ENDPOINT}/cards?${params.join("&")}`);
      cards = found.flatMap((card) => {
        const setCode = setIdOf(card);
        const set = byId.get(setCode);
        if (set && isPocketSet(set)) return [];
        return [hit(card, set?.name ?? setCode, setCode)];
      });
    }
    return remember(cacheKey, 10 * 60 * 1000, cards.slice(0, 20));
  }
};
