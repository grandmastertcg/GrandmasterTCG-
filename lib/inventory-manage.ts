import { languagesFor, saleCondition } from "@/lib/catalog";
import { penceFromPounds } from "@/lib/card-scan";
import { MAX_CARD_PENCE } from "@/lib/commission";
import { normaliseLanguage } from "@/lib/language-normalise";
import { parseBulkCsv } from "@/lib/bulk-upload";
import { ownCardPhoto } from "@/lib/photos";
import { csvLine, listingAvailability, listingStatusLabel, percentPrice, poundsText } from "@/lib/seller-tools";

export const INVENTORY_MANAGE_CAP = 10_000;
export const INVENTORY_MANAGE_BYTES = 8_000_000;
export const INVENTORY_SYNC_READY = false;

export type InventorySnapshot = {
  id: string;
  name: string;
  game: string;
  setName: string;
  cardNumber: string;
  language: string;
  condition: string;
  edition: string;
  finish: string;
  rarity: string;
  grader: string;
  grade: string;
  pricePence: number;
  stock: number;
  sku: string;
  reserved: number;
  paused: boolean;
  active: boolean;
  imageUrl: string;
  backImageUrl: string;
  catalogueId: string;
  exportedStock: number;
};

export type InventoryProposal = {
  pricePence: number;
  stock: number;
  condition: string;
  language: string;
  paused: boolean;
  imageUrl: string;
  backImageUrl: string;
  catalogueId: string;
};

export type InventoryPreviewRow = {
  line: number;
  listingId: string;
  previous: InventorySnapshot | null;
  proposed: InventoryProposal | null;
  status: "ready" | "unchanged" | "invalid" | "conflict";
  message: string;
};

const HEADER_ALIASES: Record<string, string[]> = {
  listingId: ["listingid", "id", "listing"],
  price: ["price", "askingprice", "asking"],
  priceChange: ["pricechange", "adjustment", "priceadjustment"],
  quantity: ["quantity", "qty", "stock"],
  condition: ["condition", "cardcondition"],
  language: ["language", "lang"],
  status: ["listingstatus", "status"],
  frontPhoto: ["frontimage", "frontphoto", "imageurl"],
  backPhoto: ["backimage", "backphoto", "backimageurl"],
  catalogueId: ["catalogueid", "catalogid"],
  exportedStock: ["exportedstock", "exportedquantity"]
};

function headerIndex(headers: string[], field: string) {
  const aliases = HEADER_ALIASES[field] ?? [];
  return headers.findIndex((header) => aliases.includes(header.trim().toLowerCase().replace(/[^a-z0-9]/g, "")));
}

export function inspectInventoryFile(name: string, bytes: number, text: string) {
  if (!/\.csv$/i.test(name)) return "Choose a CSV file.";
  if (!bytes) return "The file is empty.";
  if (bytes > INVENTORY_MANAGE_BYTES) return "The file is larger than 8 MB.";
  if (text.includes("\u0000")) return "The file is not a readable CSV.";
  return "";
}

export function parsePriceAdjustment(currentPence: number, raw: string) {
  const text = raw.trim();
  if (!text) return { pence: currentPence, error: "" };
  const percent = text.match(/^([+-]?)(\d{1,3}(?:\.\d{1,2})?)\s*%$/);
  if (percent) {
    const basisPoints = Math.round(Number(percent[2]) * 100);
    if (!basisPoints) return { pence: currentPence, error: "" };
    const direction = percent[1] === "-" ? "decrease" : "increase";
    const next = percentPrice(currentPence, basisPoints, direction);
    if (next == null) return { pence: null, error: "Enter a percentage from 0.01% to 100%." };
    return { pence: next, error: "" };
  }
  const amount = text.match(/^([+-])\s*£?\s*(\d+(?:\.\d{1,2})?)$/);
  if (amount) {
    const parsed = penceFromPounds(amount[2]);
    if ("error" in parsed || parsed.pence == null) return { pence: null, error: "Enter a fixed amount in pounds and pence." };
    const next = amount[1] === "-" ? currentPence - parsed.pence : currentPence + parsed.pence;
    return { pence: next, error: "" };
  }
  return { pence: null, error: "Use a percentage such as +10% or a fixed amount such as -£0.50." };
}

export function roundAskingPence(value: string) {
  const parsed = penceFromPounds(value.replace(/£/g, "").trim());
  if ("error" in parsed) return { pence: null, error: "Enter the asking price in pounds and pence." };
  if (parsed.pence == null) return { pence: null, error: "" };
  return { pence: parsed.pence, error: "" };
}

function statusFromLabel(value: string, current: InventorySnapshot): { paused: boolean; error: string } {
  const label = value.trim().toLowerCase();
  if (!label) return { paused: current.paused, error: "" };
  if (label === "paused" || label === "pause") return { paused: true, error: "" };
  if (label === "active" || label === "available" || label === "reactivate" || label === "resume") return { paused: false, error: "" };
  if (label === "removed" || label === "out of stock") return { paused: current.paused, error: "" };
  return { paused: current.paused, error: "Use Active or Paused for the listing status." };
}

function sameProposal(current: InventorySnapshot, proposed: InventoryProposal) {
  return proposed.pricePence === current.pricePence
    && proposed.stock === current.stock
    && proposed.condition === current.condition
    && proposed.language === current.language
    && proposed.paused === current.paused
    && proposed.imageUrl === current.imageUrl
    && proposed.backImageUrl === current.backImageUrl
    && proposed.catalogueId === current.catalogueId;
}

export function previewInventoryRows(text: string, listings: Map<string, InventorySnapshot>, ownerId: string) {
  const table = parseBulkCsv(text);
  if (table.length < 2) return { error: "The file needs a header row and at least one listing.", rows: [] as InventoryPreviewRow[] };
  if (table.length - 1 > INVENTORY_MANAGE_CAP) return { error: "An inventory update stops at 10,000 listings.", rows: [] as InventoryPreviewRow[] };
  const headers = table[0];
  const listingAt = headerIndex(headers, "listingId");
  if (listingAt < 0) return { error: "The file needs a Listing ID column.", rows: [] as InventoryPreviewRow[] };
  const seen = new Set<string>();
  const rows: InventoryPreviewRow[] = [];
  for (let index = 1; index < table.length; index += 1) {
    const raw = table[index];
    const line = index + 1;
    const listingId = String(raw[listingAt] ?? "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(listingId)) {
      rows.push({ line, listingId, previous: null, proposed: null, status: "invalid", message: "Each row needs the listing ID from the inventory export." });
      continue;
    }
    if (seen.has(listingId)) {
      rows.push({ line, listingId, previous: listings.get(listingId) ?? null, proposed: null, status: "invalid", message: "This listing ID appears more than once in the file." });
      continue;
    }
    seen.add(listingId);
    const current = listings.get(listingId);
    if (!current) {
      rows.push({ line, listingId, previous: null, proposed: null, status: "invalid", message: "That listing is not in your inventory." });
      continue;
    }
    if (!current.active) {
      rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "A removed listing stays removed." });
      continue;
    }
    const cell = (field: string) => {
      const at = headerIndex(headers, field);
      return at < 0 ? "" : String(raw[at] ?? "").trim();
    };
    let pricePence = current.pricePence;
    const changeText = cell("priceChange");
    const priceText = cell("price");
    if (changeText) {
      const adjusted = parsePriceAdjustment(current.pricePence, changeText);
      if (adjusted.pence == null) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: adjusted.error });
        continue;
      }
      pricePence = adjusted.pence;
    } else if (priceText) {
      const parsed = roundAskingPence(priceText);
      if (parsed.pence == null) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: parsed.error || "Enter the asking price in pounds and pence." });
        continue;
      }
      pricePence = parsed.pence;
    }
    if (!Number.isInteger(pricePence) || pricePence <= 0) {
      rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "The asking price must be a positive amount in pounds and pence." });
      continue;
    }
    if (pricePence > MAX_CARD_PENCE) {
      rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "A card cannot be more than £2,500." });
      continue;
    }
    let stock = current.stock;
    const quantityText = cell("quantity");
    if (quantityText) {
      if (!/^\d{1,2}$/.test(quantityText)) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "Quantity must be a whole number from 1 to 99." });
        continue;
      }
      stock = Number(quantityText);
      if (stock < 1 || stock > 99) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "Quantity must be a whole number from 1 to 99." });
        continue;
      }
      if (current.grader && stock !== 1) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "A graded listing stays at one copy." });
        continue;
      }
    }
    let condition = current.condition;
    const conditionText = cell("condition");
    if (conditionText) {
      const chosen = saleCondition(conditionText, current.game);
      if (!chosen) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "Choose a recognised condition." });
        continue;
      }
      condition = chosen;
    }
    let language = current.language;
    const languageText = cell("language");
    if (languageText && languageText !== current.language) {
      const canonical = normaliseLanguage(languageText) ?? languageText;
      const options = languagesFor(current.game);
      if (options.length && !options.includes(canonical)) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "Choose a language used for this game." });
        continue;
      }
      language = canonical;
    }
    const status = statusFromLabel(cell("status"), current);
    if (status.error) {
      rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: status.error });
      continue;
    }
    let imageUrl = current.imageUrl;
    let backImageUrl = current.backImageUrl;
    const front = cell("frontPhoto");
    const back = cell("backPhoto");
    if (front && front !== current.imageUrl) {
      if (!ownCardPhoto(front) || !front.includes(`/card-photos/${ownerId}/`)) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "A photograph is kept unless you replace it with your own uploaded card photograph." });
        continue;
      }
      imageUrl = front;
    }
    if (back && back !== current.backImageUrl) {
      if (!ownCardPhoto(back) || !back.includes(`/card-photos/${ownerId}/`)) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "A photograph is kept unless you replace it with your own uploaded card photograph." });
        continue;
      }
      backImageUrl = back;
    }
    let catalogueId = current.catalogueId;
    const catalogueText = cell("catalogueId");
    if (catalogueText && catalogueText !== current.catalogueId) {
      if (!/^[0-9a-f-]{36}$/i.test(catalogueText)) {
        rows.push({ line, listingId, previous: current, proposed: null, status: "invalid", message: "A catalogue link is kept unless you enter a catalogue ID." });
        continue;
      }
      catalogueId = catalogueText;
    }
    const exportedStockText = cell("exportedStock");
    const exportedStock = exportedStockText && /^\d+$/.test(exportedStockText) ? Number(exportedStockText) : current.exportedStock;
    const wantsStockChange = quantityText !== "" && stock !== exportedStock;
    let nextStock = wantsStockChange ? stock : current.stock;
    let conflict = "";
    if (wantsStockChange && current.stock !== exportedStock) {
      nextStock = current.stock;
      conflict = "Stock changed after this spreadsheet was exported. The sold or reserved copies were left unchanged.";
    } else if (nextStock < current.reserved) {
      nextStock = current.stock;
      conflict = "Reserved copies cannot be overwritten.";
    }
    const proposed = { pricePence, stock: nextStock, condition, language, paused: status.paused, imageUrl, backImageUrl, catalogueId };
    if (conflict) {
      rows.push({
        line,
        listingId,
        previous: current,
        proposed: sameProposal(current, proposed) ? null : proposed,
        status: "conflict",
        message: conflict
      });
      continue;
    }
    rows.push({
      line,
      listingId,
      previous: current,
      proposed,
      status: sameProposal(current, proposed) ? "unchanged" : "ready",
      message: sameProposal(current, proposed) ? "No change." : ""
    });
  }
  return { error: "", rows };
}

export const INVENTORY_MANAGE_HEADER = [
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
  "Back Image",
  "Catalogue ID",
  "Reserved",
  "Exported Stock",
  "Exported At",
  "Price Change"
];

export function inventoryManageCsvRow(row: InventorySnapshot, exportedAt: string) {
  return csvLine([
    row.name,
    row.game,
    row.setName,
    row.cardNumber,
    row.language,
    row.condition,
    row.edition,
    row.finish,
    row.rarity,
    row.grader,
    row.grade,
    poundsText(row.pricePence),
    String(row.stock),
    row.sku,
    listingStatusLabel(listingAvailability({ active: row.active, paused: row.paused, stock: row.stock })),
    row.id,
    row.imageUrl,
    row.backImageUrl,
    row.catalogueId,
    String(row.reserved),
    String(row.stock),
    exportedAt,
    ""
  ]);
}

export function inventoryManageCsv(rows: InventorySnapshot[], exportedAt: string) {
  return [csvLine(INVENTORY_MANAGE_HEADER), ...rows.map((row) => inventoryManageCsvRow(row, exportedAt))].join("\r\n");
}

export function inventoryUpdateErrorCsv(rows: { line: number; listingId: string; status: string; message: string }[]) {
  const lines = [csvLine(["line", "listing id", "status", "message"])];
  for (const row of rows) lines.push(csvLine([String(row.line), row.listingId, row.status, row.message]));
  return lines.join("\r\n");
}

export function futureInventorySync() {
  return {
    ready: INVENTORY_SYNC_READY,
    sources: [] as string[],
    note: "Authorised seller inventory synchronisation is prepared and stays switched off. No external marketplace is connected."
  };
}
