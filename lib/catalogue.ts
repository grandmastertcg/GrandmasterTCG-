import { normaliseLanguage, providerLanguage } from "./language-normalise";

export { normaliseLanguage, providerLanguage };

export const PRODUCT_TYPES = ["single", "sealed", "bundle"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export function fold(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function isSealedText(name: string, description?: string | null) {
  const text = `${name} ${description ?? ""}`.toLowerCase();
  return /\b(booster box|booster pack|elite trainer box|\betb\b|sealed box|sealed product|blister pack|display box|booster bundle)\b/.test(text);
}

export function listingProductType(input: { name: string; description?: string | null; bundle_size?: number | null }): ProductType {
  if ((input.bundle_size ?? 1) > 1) return "bundle";
  if (isSealedText(input.name, input.description)) return "sealed";
  return "single";
}

/** A language counts only when the shared normaliser recognises it. The game argument does not invent one. */
export function explicitLanguage(_game: string, value: string | null | undefined) {
  return normaliseLanguage(value);
}

export function identityParts(card: {
  game: string;
  name: string;
  set_name: string;
  set_code?: string | null;
  card_number: string;
  finish?: string | null;
  edition?: string | null;
  product_type: ProductType;
}) {
  return [
    fold(card.game),
    fold(card.name),
    fold(card.set_name),
    fold(card.set_code),
    fold(card.card_number),
    fold(card.finish),
    fold(card.edition),
    card.product_type
  ];
}

export function identityKey(card: {
  game: string;
  name: string;
  set_name: string;
  set_code?: string | null;
  card_number: string;
  finish?: string | null;
  edition?: string | null;
  product_type: ProductType;
  language?: string | null;
}) {
  return [...identityParts(card), fold(explicitLanguage(card.game, card.language))].join("|");
}

export function listingIdentity(product: {
  game: string;
  name: string;
  set_name?: string | null;
  card_number?: string | null;
  bundle_size?: number | null;
  description?: string | null;
  finish?: string | null;
  edition?: string | null;
  language?: string | null;
}) {
  const setName = product.set_name?.trim() ?? "";
  const number = product.card_number?.trim() ?? "";
  const name = product.name.trim();
  const language = explicitLanguage(product.game, product.language);
  if (!setName || !number || !name || !language) return null;
  return identityKey({
    game: product.game,
    name,
    set_name: setName,
    set_code: "",
    card_number: number,
    finish: product.finish,
    edition: product.edition,
    product_type: listingProductType(product),
    language
  });
}

export function slugPart(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export function catalogueSlug(card: {
  game: string;
  set_name: string;
  name: string;
  card_number: string;
  finish?: string | null;
  edition?: string | null;
  product_type: string;
  language?: string | null;
}) {
  return [card.game, card.set_name, card.name, card.card_number, explicitLanguage(card.game, card.language) || "", card.finish || "", card.edition || "", card.product_type === "single" ? "" : card.product_type]
    .map(slugPart)
    .filter(Boolean)
    .join("-")
    .slice(0, 140);
}

export function sameCatalogueText(left: string | null | undefined, right: string | null | undefined) {
  return fold(left) === fold(right);
}
