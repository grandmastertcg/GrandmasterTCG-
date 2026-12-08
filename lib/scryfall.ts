import { normaliseLanguage } from "@/lib/language-normalise";

/**
 * Magic card facts from Scryfall. Prices and image addresses are never stored.
 * Scryfall has not endorsed this shop.
 *
 * Read on 8 December 2026, https://scryfall.com/docs/api says its card data is offered
 * as part of the Wizards of the Coast Fan Content Policy. That page does not give a
 * separate permission for a marketplace that takes a commission. The Fan Content Policy
 * is not treated as that permission. Searches and imports stay off.
 */

export const SCRYFALL_ARTWORK_DISPLAY_PERMITTED = false;

/** Off until Scryfall permits this shop to store card facts. Do not turn it on from the Fan Content Policy alone. */
export const SCRYFALL_CATALOGUE_USE_PERMITTED = false;

export const SCRYFALL_USE_REFUSED = "Magic catalogue downloads are switched off until permission for this shop is confirmed.";

const LANGUAGE_CODES: Record<string, string> = {
  English: "en",
  Japanese: "ja",
  French: "fr",
  German: "de",
  Spanish: "es",
  Italian: "it",
  Portuguese: "pt",
  Korean: "ko",
  "Simplified Chinese": "zhs",
  "Traditional Chinese": "zht"
};

const CODE_LANGUAGES: Record<string, string> = Object.fromEntries(Object.entries(LANGUAGE_CODES).map(([language, code]) => [code, language]));

const FINISHES = [
  { key: "nonfoil", finish: "Non-foil" },
  { key: "foil", finish: "Foil" },
  { key: "etched", finish: "Etched" }
] as const;

export type ScryfallCard = {
  id?: string;
  name?: string;
  lang?: string;
  layout?: string;
  set?: string;
  set_name?: string;
  collector_number?: string;
  rarity?: string;
  finishes?: string[];
  promo?: boolean;
  released_at?: string;
  digital?: boolean;
  games?: string[];
  card_faces?: { name?: string }[];
  prices?: { usd?: string | null };
  image_uris?: { normal?: string | null };
};

export function scryfallCode(language: string | null | undefined, blankMeansEnglish = false) {
  const text = (language ?? "").trim();
  if (!text) return blankMeansEnglish ? "en" : null;
  const label = normaliseLanguage(text);
  if (!label) return null;
  return LANGUAGE_CODES[label] ?? null;
}

export function scryfallLanguage(code: string | null | undefined) {
  const text = (code ?? "").trim().toLowerCase();
  return CODE_LANGUAGES[text] ?? null;
}

export function scryfallSourceLanguage(source: string | null | undefined, sourceId: string | null | undefined) {
  if (source !== "scryfall" || !sourceId?.startsWith("scryfall:")) return null;
  return scryfallLanguage(sourceId.slice("scryfall:".length).split(":")[0]);
}

/** Paper cards only. Arena-only and other digital printings are left out. */
export function isPaperCard(card: ScryfallCard) {
  if (Array.isArray(card.games)) return card.games.includes("paper");
  return card.digital !== true;
}

export function scryfallSearchText(query: { name: string; setName: string; number: string; language: string | null }) {
  const name = query.name.trim();
  const setName = query.setName.trim();
  const number = query.number.trim();
  if (name.length < 2 && setName.length < 2) return "";
  const parts = ["game:paper"];
  if (query.language) parts.push(`lang:${query.language}`);
  if (name) parts.push(`"${name.replace(/"/g, "").slice(0, 80)}"`);
  if (setName) {
    parts.push(/^[a-z0-9]{2,8}$/i.test(setName) ? `set:${setName.toLowerCase()}` : `set:"${setName.replace(/"/g, "").slice(0, 80)}"`);
  }
  if (number) parts.push(`number:"${number.replace(/"/g, "").slice(0, 20)}"`);
  return parts.join(" ");
}

/** A page is complete only when Scryfall states a total and this worker received every card. */
export function scryfallPageIsComplete(total: unknown, received: number, failed: boolean) {
  return !failed && typeof total === "number" && Number.isFinite(total) && received >= total;
}

export function scryfallFields(card: ScryfallCard) {
  if (!card.id || !isPaperCard(card)) return [];
  const language = scryfallLanguage(card.lang);
  const code = scryfallCode(language);
  if (!language || !code) return [];
  const faced = (card.card_faces ?? []).map((face) => face.name?.trim() ?? "").filter(Boolean);
  const name = (card.name?.trim() || faced.join(" // ")).trim();
  const setCode = card.set?.trim() ?? "";
  const setName = card.set_name?.trim() || setCode;
  const cardNumber = card.collector_number?.trim() ?? "";
  if (!name || !setCode || !cardNumber) return [];
  const present = new Set(card.finishes ?? []);
  const chosen = FINISHES.filter((finish) => present.has(finish.key));
  const printings = chosen.length ? chosen : [{ key: "nonfoil" as const, finish: "Non-foil" }];
  return printings.map((printing) => ({
    game: "Magic: The Gathering" as const,
    name,
    set_name: setName,
    set_code: setCode,
    card_number: cardNumber,
    rarity: card.rarity?.trim() || null,
    finish: printing.finish,
    edition: card.promo === true ? "Promo" : "",
    product_type: "single" as const,
    language,
    image_url: null,
    release_date: card.released_at && /^\d{4}-\d{2}-\d{2}$/.test(card.released_at) ? card.released_at : null,
    source: "scryfall" as const,
    source_id: `scryfall:${code}:${card.id}:${printing.key}`,
    variant: printing.key,
    providerCardId: card.id
  }));
}
