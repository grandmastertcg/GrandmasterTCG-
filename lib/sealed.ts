import { SALE_GAMES, marketLanguages, saleCondition } from "@/lib/catalog";
import { parcelQuote, postageForPackage, type PackedItem } from "@/lib/shipping";

/** Sealed catalogue kinds. These are packages, not individual card printings. */
export const SEALED_KINDS = [
  { id: "booster-pack", label: "Booster pack" },
  { id: "booster-box", label: "Booster box" },
  { id: "elite-trainer-box", label: "Elite Trainer Box" },
  { id: "booster-bundle", label: "Booster bundle" },
  { id: "collection-box", label: "Collection box" },
  { id: "tin", label: "Tin" },
  { id: "blister", label: "Blister" },
  { id: "deck", label: "Deck" },
  { id: "display", label: "Display" },
  { id: "sealed-case", label: "Sealed case" }
] as const;

export type SealedKind = (typeof SEALED_KINDS)[number]["id"];

/** Separate from card conditions. A sealed listing is not a graded slab. */
export const SEALED_CONDITIONS = ["Factory sealed", "Packaging damaged"] as const;
export type SealedCondition = (typeof SEALED_CONDITIONS)[number];

/**
 * Public sealed selling and purchasing stay closed until a separate commercial launch approval.
 * This is a code constant, so a dashboard setting cannot open trading on its own.
 */
export const SEALED_TRADING_OPEN = false;
export const SEALED_TRADING_CLOSED_MESSAGE = "Sealed products are not for sale yet. The catalogue can be browsed. Selling and buying stay closed until a separate approval.";

export function sealedPurchaseBlocked(product: { condition?: string | null; sealed_product_id?: string | null; product_type?: string | null }) {
  if (SEALED_TRADING_OPEN) return false;
  if (isSealedCondition(product.condition)) return true;
  if (product.sealed_product_id) return true;
  return product.product_type === "sealed";
}

export type SealedDraft = {
  name: string;
  game: string;
  setName: string;
  language: string;
  edition: string;
  kind: string;
  releaseDate: string;
  barcode: string;
  manufacturer: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  grams: number;
};

export type SealedIdentity = {
  name: string;
  game: string;
  setName: string;
  language: string;
  edition: string;
  kind: SealedKind;
  releaseDate: string | null;
  barcode: string | null;
  manufacturer: string;
  stackable: boolean;
  pack: PackedItem;
};

const KIND_IDS = new Set<string>(SEALED_KINDS.map((kind) => kind.id));

export function sealedKindLabel(kind: string) {
  return SEALED_KINDS.find((item) => item.id === kind)?.label ?? "Sealed product";
}

export function isSealedKind(value: string): value is SealedKind {
  return KIND_IDS.has(value);
}

export function isSealedCondition(value: string | null | undefined): value is SealedCondition {
  return (SEALED_CONDITIONS as readonly string[]).includes((value ?? "").trim());
}

export function sealedCondition(value: string | null | undefined): SealedCondition | null {
  const text = (value ?? "").trim();
  return isSealedCondition(text) ? text : null;
}

/** A factory-sealed or packaging-damaged listing is never posted as a graded card. */
export function sealedListingIsGraded(condition: string | null | undefined) {
  if (isSealedCondition(condition)) return false;
  return saleCondition(condition) == null;
}

function fold(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

export function sealedIdentityKey(input: Pick<SealedIdentity, "game" | "setName" | "kind" | "language" | "edition" | "name">) {
  return [input.game, input.setName, input.kind, input.language, input.edition, input.name].map(fold).join("|");
}

export function sealedSlug(input: Pick<SealedIdentity, "game" | "setName" | "kind" | "language" | "edition" | "name">) {
  const text = [input.name, input.game, input.setName, sealedKindLabel(input.kind), input.language, input.edition]
    .map(fold)
    .filter(Boolean)
    .join(" ");
  const slug = text.replace(/ /g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
  return slug || "sealed-product";
}

function cleanText(value: unknown, max: number) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function whole(value: unknown) {
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

export type SealedProposalIssue = { field: string; message: string };

/** Field-level review of a seller proposal. Blank optional facts stay blank. */
export function sealedProposalIssues(body: Record<string, unknown>): SealedProposalIssue[] {
  const issues: SealedProposalIssue[] = [];
  const name = cleanText(body.name, 120);
  const game = cleanText(body.game, 80);
  const setName = cleanText(body.setName ?? body.set_name, 120);
  const language = cleanText(body.language, 40);
  const edition = cleanText(body.edition, 40);
  const kind = cleanText(body.kind ?? body.product_kind, 40);
  const releaseDate = cleanText(body.releaseDate ?? body.release_date, 10);
  const barcodeRaw = cleanText(body.barcode, 20).replace(/[\s-]/g, "");
  const manufacturer = cleanText(body.manufacturer, 80);
  const lengthMm = whole(body.lengthMm ?? body.length_mm);
  const widthMm = whole(body.widthMm ?? body.width_mm);
  const heightMm = whole(body.heightMm ?? body.height_mm);
  const grams = whole(body.grams ?? body.weight_g);
  const imageUrl = String(body.imageUrl ?? body.image_url ?? "").trim();
  const imageRight = body.imageRight === true || body.image_right === true;

  if (name.length < 2) issues.push({ field: "name", message: "Enter the product name as printed on the package." });
  if (!SALE_GAMES.includes(game as (typeof SALE_GAMES)[number])) issues.push({ field: "game", message: "Choose one of the shop's games." });
  if (setName.length < 2) issues.push({ field: "setName", message: "Enter the set name as printed on the package." });
  if (!marketLanguages(game).includes(language)) issues.push({ field: "language", message: "Choose a language used by this game." });
  if (!isSealedKind(kind)) issues.push({ field: "kind", message: "Choose a sealed product type." });
  if (edition.length > 40) issues.push({ field: "edition", message: "Edition is too long." });
  if (releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) issues.push({ field: "releaseDate", message: "Enter the release date as YYYY-MM-DD, or leave it blank." });
  if (barcodeRaw && !/^\d{8}(\d{4,6})?$/.test(barcodeRaw)) issues.push({ field: "barcode", message: "Enter the barcode digits, or leave the barcode blank." });
  if (manufacturer.length < 2) issues.push({ field: "manufacturer", message: "Enter the manufacturer printed on the package." });
  if (lengthMm == null || lengthMm < 1 || lengthMm > 2000) issues.push({ field: "lengthMm", message: "Enter the package length in millimetres." });
  if (widthMm == null || widthMm < 1 || widthMm > 2000) issues.push({ field: "widthMm", message: "Enter the package width in millimetres." });
  if (heightMm == null || heightMm < 1 || heightMm > 2000) issues.push({ field: "heightMm", message: "Enter the package height in millimetres." });
  if (grams == null || grams < 1 || grams > 30000) issues.push({ field: "grams", message: "Enter the packed weight in grams." });
  if (imageUrl && !imageRight) issues.push({ field: "imageRight", message: "Confirm that you have the right to use this image." });

  const read = readSealedDraft(body);
  if ("error" in read && issues.length === 0) issues.push({ field: "form", message: read.error });
  return issues;
}

export function readSealedDraft(body: Record<string, unknown>): { draft: SealedIdentity } | { error: string } {
  const name = cleanText(body.name, 120);
  const game = cleanText(body.game, 80);
  const setName = cleanText(body.setName ?? body.set_name, 120);
  const language = cleanText(body.language, 40);
  const edition = cleanText(body.edition, 40);
  const kind = cleanText(body.kind ?? body.product_kind, 40);
  const releaseDate = cleanText(body.releaseDate ?? body.release_date, 10);
  const barcodeRaw = cleanText(body.barcode, 20).replace(/[\s-]/g, "");
  const manufacturer = cleanText(body.manufacturer, 80);
  const lengthMm = whole(body.lengthMm ?? body.length_mm);
  const widthMm = whole(body.widthMm ?? body.width_mm);
  const heightMm = whole(body.heightMm ?? body.height_mm);
  const grams = whole(body.grams ?? body.weight_g);
  const stackableText = cleanText(body.stackable, 8).toLowerCase();
  const stackable = stackableText !== "no" && stackableText !== "false" && body.stackable !== false;

  if (name.length < 2) return { error: "Enter the product name as printed on the package." };
  if (!SALE_GAMES.includes(game as (typeof SALE_GAMES)[number])) return { error: "Choose one of the shop's games." };
  if (setName.length < 2) return { error: "Enter the set name as printed on the package." };
  if (!marketLanguages(game).includes(language)) return { error: "Choose a language used by this game." };
  if (!isSealedKind(kind)) return { error: "Choose a sealed product type." };
  if (edition.length > 40) return { error: "Edition is too long." };
  if (releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) return { error: "Enter the release date as YYYY-MM-DD, or leave it blank." };
  if (barcodeRaw && !/^\d{8}(\d{4,6})?$/.test(barcodeRaw)) return { error: "Enter the barcode digits, or leave the barcode blank." };
  if (manufacturer.length < 2) return { error: "Enter the manufacturer printed on the package." };
  if (lengthMm == null || widthMm == null || heightMm == null || lengthMm < 1 || widthMm < 1 || heightMm < 1 || lengthMm > 2000 || widthMm > 2000 || heightMm > 2000) {
    return { error: "Enter the package length, width and height in millimetres." };
  }
  if (grams == null || grams < 1 || grams > 30000) return { error: "Enter the packed weight in grams." };
  const pack = { lengthMm, widthMm, heightMm, grams, stackable };
  if (!postageForPackage(pack)) return { error: "This package is larger or heavier than the postage the shop prices. It cannot be listed." };
  const posted = parcelQuote([{ quantity: 1, unitPricePence: 100, pack }]);
  if (posted.outside) return { error: "With a mailer and void fill, this package is larger or heavier than the postage the shop prices. It cannot be listed." };
  return {
    draft: {
      name,
      game,
      setName,
      language,
      edition,
      kind,
      releaseDate: releaseDate || null,
      barcode: barcodeRaw || null,
      manufacturer,
      stackable,
      pack
    }
  };
}
