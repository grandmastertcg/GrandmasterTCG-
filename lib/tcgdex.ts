// Pokémon card text from TCGdex, MIT Licence, Copyright (c) 2021 TCGdex.
// The MIT grant covers the database text. It does not grant rights to Pokémon artwork.
// Pictures stay at the addresses TCGdex publishes. Pricing fields are never read.
// The notice is in licenses/TCGdex-MIT.txt.
// TCGdex needs no API key. Future provider keys stay in server environment variables.

import { tcgdexLanguage, type TcgdexCode } from "./tcgdex-languages";

const ENDPOINT = "https://api.tcgdex.net/v2";

export type TcgdexSetBrief = {
  id: string;
  name: string;
  cardCount?: { total?: number; official?: number };
};

export type TcgdexSetCard = {
  id: string;
  localId?: string | number;
  name: string;
  image?: string;
};

export type TcgdexSet = TcgdexSetBrief & {
  releaseDate?: string;
  serie?: { id?: string; name?: string };
  cards?: TcgdexSetCard[];
};

export type TcgdexVariants = {
  normal?: boolean;
  reverse?: boolean;
  holo?: boolean;
  firstEdition?: boolean;
  wPromo?: boolean;
};

export type TcgdexCard = {
  id: string;
  localId?: string | number;
  name: string;
  image?: string;
  rarity?: string;
  variants?: TcgdexVariants;
};

const PRINTINGS = [
  { key: "normal", finish: "", edition: "" },
  { key: "reverse", finish: "Reverse Holofoil", edition: "" },
  { key: "holo", finish: "Holofoil", edition: "" },
  { key: "firstEdition", finish: "", edition: "1st Edition" },
  { key: "wPromo", finish: "W Promo", edition: "" }
] as const;

export function tcgdexImage(base: string | null | undefined, quality: "low" | "high") {
  if (!base) return null;
  const root = base.replace(/\/(low|high)\.(webp|png|jpg)$/i, "");
  return `${root}/${quality}.webp`;
}

/** Artwork permission is not confirmed. A TCGdex image address is stored as a reference and is not shown. */
export const TCGDEX_ARTWORK_DISPLAY_PERMITTED = false;

export function displayableImage(url: string | null | undefined) {
  if (!url) return null;
  if (!TCGDEX_ARTWORK_DISPLAY_PERMITTED && url.includes("assets.tcgdex.net")) return null;
  if (/scryfall\.(com|io)/i.test(url)) return null;
  return url;
}

export function isPocketSet(set: { id: string; serie?: { id?: string } }) {
  return set.serie?.id === "tcgp" || set.id === "P-A" || /^[AB]\d/.test(set.id);
}

/** A blank finish is not Normal. Normal, Reverse Holo and Holofoil are named only when the printing is known. */
export function confirmedPrintingLabel(finish: string | null | undefined, sourceId?: string | null) {
  const value = (finish ?? "").trim();
  const source = sourceId ?? "";
  if (/reverse/i.test(value) || source.endsWith(":reverse")) return "Reverse Holo";
  if (source.endsWith(":holo") || /^holo(foil)?$/i.test(value)) return "Holofoil";
  if (/^normal$/i.test(value) || source.endsWith(":normal")) return "Normal";
  if (value) return value;
  return "Not selected";
}

export function cardPrintings(card: TcgdexCard, code: TcgdexCode = "en") {
  const flags = card.variants ?? {};
  const present = PRINTINGS.filter((printing) => flags[printing.key] === true);
  const chosen = present.length ? present : [{ key: "base" as const, finish: "", edition: "" }];
  return chosen.map((printing) => ({
    variant: printing.key,
    finish: printing.finish,
    edition: printing.edition,
    sourceId: `tcgdex:${code}:${card.id}:${printing.key}`
  }));
}

export function sourceCardId(sourceId: string | null | undefined) {
  if (!sourceId?.startsWith("tcgdex:")) return "";
  const parts = sourceId.split(":");
  if (parts.length < 4) return "";
  return parts.slice(2, -1).join(":");
}

export function releaseDay(value: string | null | undefined) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** Fields the catalogue is allowed to store. Price, marketplace ids, and attacks are left out. */
export function catalogueCardFields(card: TcgdexCard, set: { id: string; name: string; releaseDate?: string | null }, code: TcgdexCode) {
  const language = tcgdexLanguage(code);
  const name = card.name?.trim() ?? "";
  const cardNumber = String(card.localId ?? "").trim();
  return cardPrintings(card, code).map((printing) => ({
    game: "Pokémon" as const,
    name,
    set_name: set.name,
    set_code: set.id,
    card_number: cardNumber,
    rarity: card.rarity?.trim() || null,
    finish: printing.finish,
    edition: printing.edition,
    product_type: "single" as const,
    language,
    image_url: tcgdexImage(card.image, "low"),
    release_date: releaseDay(set.releaseDate),
    source: "tcgdex" as const,
    source_id: printing.sourceId,
    variant: printing.variant
  })).filter((fields) => fields.name && fields.card_number && fields.language);
}

/** Columns that exist on catalogue_cards. The printing key stays in the source id and is not a table column. */
export function catalogueInsertFields<T extends { variant?: string }>(printing: T) {
  const { variant: _variant, ...stored } = printing;
  if ("price" in stored || "pricing" in stored) throw new Error("A catalogue row must not store a price.");
  return stored;
}

/** A public response may show a seller photograph. A provider picture address stays in the database and is not sent. */
export function presentCatalogueCard<T extends { image_url?: string | null }>(card: T) {
  const image = displayableImage(card.image_url);
  return { ...card, image_url: image, pictureWithheld: Boolean(card.image_url) && image == null };
}

export async function tcgdexJson<T>(path: string, code: TcgdexCode = "en"): Promise<T> {
  const { providerFetch } = await import("@/lib/catalogue-providers/http");
  return providerFetch<T>("tcgdex", `${ENDPOINT}/${code}${path}`);
}
