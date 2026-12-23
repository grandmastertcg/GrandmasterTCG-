import { commissionAtRate, MAX_CARD_PENCE } from "@/lib/commission";
import { spreadsheetFormula } from "@/lib/search-text";
import { slugify } from "@/lib/seo";

export const INVENTORY_PAGE_SIZE = 24;
export const BULK_LIMIT = 500;
export const SHOP_NAME_LIMIT = 40;
export const SHOP_DESCRIPTION_LIMIT = 500;

export type PriceMode = "percent" | "amount" | "set";
export type PriceDirection = "increase" | "decrease";
export type StockMode = "set" | "increase" | "decrease";
export type ListingAvailability = "active" | "paused" | "out" | "removed";

export type PriceChange = {
  mode: PriceMode;
  direction?: PriceDirection;
  /** Hundredths of a percent. 10% is 1000. */
  basisPoints?: number;
  amountPence?: number;
  setPence?: number;
  minimumPence?: number;
};

export type StockChange = {
  mode: StockMode;
  quantity: number;
};

export function parseBasisPoints(value: string) {
  const text = value.trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const points = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isInteger(points) || points <= 0 || points > 10000) return null;
  return points;
}

export function parsePounds(value: string) {
  const text = value.trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return null;
  const [pounds, pennies = ""] = text.split(".");
  const pence = Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
  if (!Number.isInteger(pence) || pence <= 0 || pence > MAX_CARD_PENCE) return null;
  return pence;
}

/** Half-up integer pence. A 10% rise on 99p is 109p. */
export function percentPrice(pence: number, basisPoints: number, direction: PriceDirection) {
  if (!Number.isInteger(pence) || pence <= 0 || !Number.isInteger(basisPoints) || basisPoints <= 0 || basisPoints > 10000) return null;
  const factor = direction === "increase" ? 10000 + basisPoints : 10000 - basisPoints;
  if (factor <= 0) return 0;
  return Math.floor((pence * factor + 5000) / 10000);
}

export function proposedPrice(currentPence: number, change: PriceChange, rateBps = 350) {
  const minimum = change.minimumPence ?? 1;
  if (!Number.isInteger(minimum) || minimum < 1 || minimum > MAX_CARD_PENCE) {
    return { pence: null, error: "Enter a minimum price between 1p and £2,500." };
  }
  let next: number | null = null;
  if (change.mode === "percent") {
    if (!change.basisPoints || (change.direction !== "increase" && change.direction !== "decrease")) {
      return { pence: null, error: "Enter the percentage to add or take off." };
    }
    next = percentPrice(currentPence, change.basisPoints, change.direction);
  } else if (change.mode === "amount") {
    if (!change.amountPence || (change.direction !== "increase" && change.direction !== "decrease")) {
      return { pence: null, error: "Enter the amount to add or take off." };
    }
    next = change.direction === "increase" ? currentPence + change.amountPence : currentPence - change.amountPence;
  } else if (change.mode === "set") {
    next = change.setPence ?? null;
    if (!next) return { pence: null, error: "Enter the price to use." };
  } else {
    return { pence: null, error: "Choose how the price should change." };
  }
  if (next == null || !Number.isInteger(next) || next <= 0) return { pence: null, error: "The new price would not be a positive amount." };
  if (next > MAX_CARD_PENCE) return { pence: null, error: "A card cannot be more than £2,500." };
  if (next < minimum) return { pence: null, error: "The new price is below the minimum you entered." };
  return { pence: next, error: "", feePence: commissionAtRate(next, rateBps) };
}

export function proposedStock(current: number, change: StockChange, graded: boolean) {
  if (graded && !(change.mode === "set" && change.quantity === 1)) {
    return { stock: null, error: "A graded listing stays at one copy." };
  }
  if (!Number.isInteger(change.quantity) || change.quantity < 0 || change.quantity > 99) {
    return { stock: null, error: "Enter a quantity from 0 to 99." };
  }
  if (change.mode === "set") {
    if (change.quantity < 1) return { stock: null, error: "Use pause or remove to take a listing off sale. Stock has to stay at least 1." };
    return { stock: change.quantity, error: "" };
  }
  if (change.quantity < 1) return { stock: null, error: "Enter how many to add or take off." };
  const next = change.mode === "increase" ? current + change.quantity : current - change.quantity;
  if (!Number.isInteger(next) || next < 0) return { stock: null, error: "That would make the stock negative." };
  if (next > 99) return { stock: null, error: "A listing holds at most 99 copies." };
  if (next < 1) return { stock: null, error: "Use pause or remove to take a listing off sale. Stock has to stay at least 1." };
  return { stock: next, error: "" };
}

export function listingAvailability(row: { active: boolean; paused?: boolean | null; stock: number }): ListingAvailability {
  if (!row.active) return "removed";
  if (row.paused) return "paused";
  if (row.stock <= 0) return "out";
  return "active";
}

export function listingStatusLabel(status: ListingAvailability) {
  if (status === "paused") return "Paused";
  if (status === "removed") return "Removed";
  if (status === "out") return "Out of stock";
  return "Active";
}

export function csvCell(value: string) {
  const safe = spreadsheetFormula(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

export function csvLine(cells: string[]) {
  return cells.map(csvCell).join(",");
}

export const INVENTORY_CSV_HEADER = [
  "Name",
  "Game",
  "Set",
  "Card Number",
  "Language",
  "Condition",
  "Edition",
  "Finish",
  "Rarity",
  "Grader",
  "Grade",
  "Price",
  "Quantity",
  "SKU",
  "Listing Status",
  "Listing ID",
  "Front Image",
  "Back Image"
];

export function poundsText(pence: number) {
  return (pence / 100).toFixed(2);
}

export function inventoryCsvRow(row: {
  name: string;
  game: string;
  set_name: string | null;
  card_number: string | null;
  language: string | null;
  condition: string;
  edition: string | null;
  finish: string | null;
  rarity?: string | null;
  grader: string | null;
  grade: string | null;
  price_pence: number;
  stock: number;
  sku: string | null;
  active: boolean;
  paused?: boolean | null;
  id: string;
  image_url: string | null;
  back_image_url: string | null;
}) {
  return csvLine([
    row.name,
    row.game,
    row.set_name ?? "",
    row.card_number ?? "",
    row.language ?? "",
    row.condition,
    row.edition ?? "",
    row.finish ?? "",
    row.rarity ?? "",
    row.grader ?? "",
    row.grade ?? "",
    poundsText(row.price_pence),
    String(row.stock),
    row.sku ?? "",
    listingStatusLabel(listingAvailability(row)),
    row.id,
    row.image_url ?? "",
    row.back_image_url ?? ""
  ]);
}

export function sellerSlug(name: string) {
  const slug = slugify(name).slice(0, 60);
  return slug || null;
}

export type InventoryFilter = {
  q: string;
  game: string;
  set: string;
  language: string;
  condition: string;
  rarity: string;
  minPence: number | null;
  maxPence: number | null;
  status: "any" | ListingAvailability;
  page: number;
};

export function parseInventoryFilter(params: URLSearchParams): InventoryFilter {
  const status = params.get("status") ?? "any";
  const page = Number(params.get("page") ?? "1");
  const min = params.get("min") ?? "";
  const max = params.get("max") ?? "";
  return {
    q: (params.get("q") ?? "").trim().slice(0, 80),
    game: (params.get("game") ?? "").trim().slice(0, 80),
    set: (params.get("set") ?? "").trim().slice(0, 80),
    language: (params.get("language") ?? "").trim().slice(0, 40),
    condition: (params.get("condition") ?? "").trim().slice(0, 40),
    rarity: (params.get("rarity") ?? "").trim().slice(0, 80),
    minPence: min ? parsePounds(min) : null,
    maxPence: max ? parsePounds(max) : null,
    status: status === "active" || status === "paused" || status === "out" || status === "removed" ? status : "any",
    page: Number.isInteger(page) && page > 0 && page < 10000 ? page : 1
  };
}

export function shopImageOwned(url: string, sellerId: string) {
  try {
    const parsed = new URL(url);
    return parsed.pathname.includes(`/card-photos/${sellerId}/`);
  } catch {
    return false;
  }
}
