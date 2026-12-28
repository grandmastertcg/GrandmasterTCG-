import { fold } from "@/lib/catalogue";
import { SALE_CONDITIONS, SALE_GAMES, languagesFor } from "@/lib/catalog";

export const SCAN_BATCH_CAP = 12;
export const OCR_TEXT_FLOOR = 70;
export const OCR_LANGUAGE = "eng";
export const OCR_LANGUAGE_LABEL = "English";
export const LISTING_DRAFT_KEY = "gmtcg-scan-listing";

export const CAMERA_CONSTRAINTS = { video: { facingMode: { ideal: "environment" } }, audio: false } as const;
export const CAMERA_FALLBACK = { video: true, audio: false } as const;

const NUMBER = /\b([A-Za-z]{0,5}\d{1,4})\s*\/\s*([A-Za-z]{0,5}\d{1,4})\b/;
const PROMO = /\b((?:SWSH|SVP|SV|TG|GG)\d{1,4})\b/i;
const SKIP_LINE = /^(hp|weakness|resistance|retreat|illus|illustrator|\d+\s*hp)\b/i;

export type CardReading = {
  name: string;
  cardNumber: string;
  setName: string;
  game: string;
  language: string;
  edition: string;
  finish: string;
  warnings: string[];
};

export type ScanMatch = {
  catalogueId: string | null;
  source: "catalogue" | "tcgdex";
  game: string;
  name: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  rarity?: string;
  imageUrl?: string | null;
};

export type FinishChoice = { value: string; label: string };

const POKEMON_FINISHES: FinishChoice[] = [
  { value: "Normal", label: "Normal" },
  { value: "Holofoil", label: "Holo" },
  { value: "Reverse Holofoil", label: "Reverse Holo" }
];

const MAGIC_FINISHES: FinishChoice[] = [
  { value: "Non-foil", label: "Non-foil" },
  { value: "Foil", label: "Foil" },
  { value: "Etched", label: "Etched" }
];

export function finishOptions(game: string): FinishChoice[] {
  return game === "Magic: The Gathering" ? MAGIC_FINISHES : POKEMON_FINISHES;
}

/** A blank finish stays blank. A known printing name is kept, and it is never replaced with a guess. */
export function knownFinish(game: string, value: string | null | undefined) {
  const text = (value ?? "").trim();
  if (!text) return "";
  const options = finishOptions(game);
  const named = options.find((option) => option.value.toLowerCase() === text.toLowerCase() || option.label.toLowerCase() === text.toLowerCase());
  if (named) return named.value;
  if (/reverse/i.test(text)) return options.find((option) => /reverse/i.test(option.value))?.value ?? text;
  if (/^holo(foil)?$/i.test(text) || /^holo$/i.test(text)) return options.find((option) => option.value === "Holofoil")?.value ?? text;
  return text;
}

export function penceFromPounds(value: string): { error: string } | { pence: number | null } {
  const text = value.replace(/£/g, "").replace(/,/g, "").trim();
  if (!text) return { pence: null };
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { error: "Enter the purchase price in pounds and pence, such as £2.50, or leave it blank." };
  const [pounds, fraction = ""] = text.split(".");
  const pence = Number(pounds) * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isInteger(pence) || pence < 0) return { error: "Enter the purchase price in pounds and pence, such as £2.50, or leave it blank." };
  return { pence };
}

export function poundsFromPence(pence: number | null) {
  if (pence == null) return "";
  return (pence / 100).toFixed(2);
}

export function authorisedScanImage(url: string | null | undefined) {
  if (!url) return null;
  if (url.includes("assets.tcgdex.net") || /scryfall\.(com|io)/i.test(url)) return null;
  const localPhoto = /^http:\/\/(127\.0\.0\.1|localhost):54321\/storage\/v1\/object\/public\/card-photos\//.test(url);
  if (!url.startsWith("/") && !url.startsWith("https://") && !localPhoto) return null;
  return url;
}

export type ConfirmedScan = {
  catalogueId: string | null;
  game: string;
  name: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  rarity: string;
  quantity: number;
  condition: string;
  purchasePence: number | null;
  notes: string;
  confirmed: boolean;
};

const READING_WARNING = "This reading does not authenticate the card, detect a counterfeit, or decide a professional grade.";

export function readCardText(text: string): CardReading {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const joined = lines.join(" ");
  const fraction = joined.match(NUMBER);
  const promo = joined.match(PROMO);
  const cardNumber = fraction ? `${fraction[1]}/${fraction[2]}`.toUpperCase() : promo ? promo[1].toUpperCase() : "";
  const name = lines.find((line) => readableName(line)) ?? "";
  let game = "";
  if (/\bpok[eé]mon\b/i.test(joined)) game = "Pokémon";
  let language = "";
  if (/[\u3040-\u30ff]/.test(joined)) language = "Japanese";
  else if (/[\uac00-\ud7af]/.test(joined)) language = "Korean";
  else if (/[\u0e00-\u0e7f]/.test(joined)) language = "Thai";
  return { name, cardNumber, setName: "", game, language, edition: "", finish: "", warnings: [READING_WARNING] };
}

function sharesNameAndNumber(reading: Pick<CardReading, "name" | "cardNumber">, match: ScanMatch) {
  const wanted = collectorParts(reading.cardNumber);
  const printed = collectorParts(match.cardNumber);
  const sameName = Boolean(reading.name) && fold(match.name) === fold(reading.name);
  const sameNumber = Boolean(wanted.full && printed.full && (wanted.full === printed.full || (wanted.left && wanted.left === printed.left)));
  return sameName && sameNumber;
}

function collectorParts(value: string) {
  const full = fold(value);
  const left = full.split("/")[0]?.replace(/^0+/, "") ?? "";
  return { full, left };
}

function readableName(line: string) {
  if (line.length < 2 || line.length > 40) return false;
  if (NUMBER.test(line) || PROMO.test(line) || SKIP_LINE.test(line) || /^pok[eé]mon$/i.test(line)) return false;
  if (line === line.toLowerCase()) return false;
  const compact = line.replace(/\s/g, "");
  const letters = compact.replace(/[^A-Za-z]/g, "");
  return letters.length >= 2 && letters.length >= compact.length * 0.6;
}

export function rankMatches(reading: Pick<CardReading, "name" | "cardNumber">, matches: ScanMatch[]) {
  const ranked = matches.map((match) => {
    let score = 0;
    const reasons: string[] = [];
    const wanted = collectorParts(reading.cardNumber);
    const printed = collectorParts(match.cardNumber);
    if (wanted.full && printed.full && wanted.full === printed.full) {
      score += 5;
      reasons.push("the collector number matches");
    } else if (wanted.left && printed.left && wanted.left === printed.left) {
      score += 3;
      reasons.push("the collector number is similar");
    }
    if (reading.name && fold(match.name) === fold(reading.name)) {
      score += 5;
      reasons.push("the name matches");
    } else if (reading.name && (fold(match.name).includes(fold(reading.name)) || fold(reading.name).includes(fold(match.name)))) {
      score += 2;
      reasons.push("the name is similar");
    }
    return { match, score, reasons };
  }).filter((item) => item.score > 0).sort((left, right) => right.score - left.score || left.match.name.localeCompare(right.match.name, "en"));
  const samePrinting = ranked.filter((item) => sharesNameAndNumber(reading, item.match));
  const uncertain = samePrinting.length !== 1;
  const reason = ranked.length === 0
    ? "No printing matched the recognised text. Correct the fields or search yourself."
    : samePrinting.length > 1
      ? "Several sets or printings share this name and collector number. Choose the correct one."
      : samePrinting.length === 1
        ? "One printing matches the recognised text. Confirm it before saving."
        : "The match is not certain. Choose the correct printing, or keep what you typed.";
  return { ranked, uncertain, reason };
}

export function scanKey(card: Pick<ConfirmedScan, "game" | "name" | "setName" | "cardNumber" | "language" | "edition" | "finish">) {
  if (!card.name.trim() || !card.cardNumber.trim()) return "";
  return [card.game, card.name, card.setName, card.cardNumber, card.language, card.edition, card.finish].map((part) => fold(part)).join("|");
}

export function duplicateOf(card: ConfirmedScan, others: ConfirmedScan[]) {
  const key = scanKey(card);
  if (!key) return false;
  return others.some((other) => scanKey(other) === key);
}

export function normaliseScanQuery(body: Record<string, unknown>) {
  const game = text(body.game, 80);
  const name = text(body.name, 120);
  const setName = text(body.setName ?? body.set_name, 120);
  const cardNumber = text(body.cardNumber ?? body.card_number, 40);
  const language = text(body.language, 40);
  if (body.provider != null && String(body.provider).trim() && String(body.provider) !== "tcgdex") return { error: "That card provider is not used." };
  if (!SALE_GAMES.includes(game as (typeof SALE_GAMES)[number])) return { error: "Choose the trading card game." };
  if (name.length < 2 && cardNumber.length < 1) return { error: "Enter a card name or a collector number." };
  const options = languagesFor(game);
  if (language && options.length > 0 && !options.includes(language)) return { error: `Choose a language for ${game}.` };
  return { query: { game, name, setName, cardNumber, language } };
}

export function collectionPayload(card: ConfirmedScan): { error: string } | { body: Record<string, unknown> } {
  const checked = checkConfirmed(card);
  if (!checked.ok) return { error: checked.error };
  const ready = checked.card;
  return {
    body: {
      action: "create",
      catalogueId: ready.catalogueId,
      game: ready.game,
      name: ready.name,
      setName: ready.setName,
      cardNumber: ready.cardNumber,
      language: ready.language,
      edition: ready.edition,
      finish: ready.finish,
      rarity: ready.rarity,
      quantity: ready.quantity,
      condition: ready.condition,
      purchasePence: ready.purchasePence,
      notes: ready.notes
    }
  };
}

export function listingDraft(card: ConfirmedScan): { error: string } | { draft: Record<string, unknown> } {
  const checked = checkConfirmed(card);
  if (!checked.ok) return { error: checked.error };
  const ready = checked.card;
  return {
    draft: {
      purpose: "listing",
      catalogueId: ready.catalogueId,
      game: ready.game,
      name: ready.name,
      setName: ready.setName,
      cardNumber: ready.cardNumber,
      language: ready.language,
      edition: ready.edition,
      finish: ready.finish,
      rarity: ready.rarity,
      quantity: ready.quantity
    }
  };
}

function checkConfirmed(card: ConfirmedScan): { ok: false; error: string } | { ok: true; card: ConfirmedScan } {
  if (!card.confirmed) return { ok: false, error: "Confirm the printing before saving it." };
  if (!SALE_GAMES.includes(card.game as (typeof SALE_GAMES)[number]) || !card.name.trim() || !card.setName.trim()) return { ok: false, error: "Enter the game, card name and set." };
  const options = languagesFor(card.game);
  if (options.length > 1 && !options.includes(card.language)) return { ok: false, error: `Choose a language for ${card.game}.` };
  if (!card.condition.trim() || !(SALE_CONDITIONS as readonly string[]).includes(card.condition)) return { ok: false, error: "Choose a condition. The scan does not decide one." };
  if (!Number.isInteger(card.quantity) || card.quantity < 1 || card.quantity > 9999) return { ok: false, error: "Quantity must be a whole number from 1 to 9999." };
  if (card.purchasePence != null && (!Number.isInteger(card.purchasePence) || card.purchasePence < 0)) return { ok: false, error: "Enter the purchase price in pounds and pence, such as £2.50, or leave it blank." };
  const catalogueId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(card.catalogueId ?? "") ? card.catalogueId : "";
  return { ok: true, card: { ...card, catalogueId } };
}

function text(value: unknown, maximum: number) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, maximum);
}

export function cameraFailure(name: string) {
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return "The camera stayed off. You can upload a photograph or type the card.";
  if (name === "NotFoundError") return "No camera was found. You can upload a photograph or type the card.";
  return "The camera could not be started. You can upload a photograph or type the card.";
}
