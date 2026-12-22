import { SALE_CONDITIONS, SALE_GAMES, languagesFor, saleCondition } from "@/lib/catalog";
import { knownFinish, penceFromPounds } from "@/lib/card-scan";
import { normaliseLanguage } from "@/lib/language-normalise";
import { ownCardPhoto } from "@/lib/photos";
import { spreadsheetFormula } from "@/lib/search-text";

export const BULK_ROW_CAP = 10_000;
export const BULK_FILE_BYTES = 8_000_000;
export const BULK_BATCH = 200;
export const BULK_PAGE = 40;

export const BULK_DESTINATIONS = ["collection", "inventory", "drafts"] as const;
export type BulkDestination = (typeof BULK_DESTINATIONS)[number];

export const BULK_FIELDS = [
  { id: "name", label: "Card name", required: true },
  { id: "game", label: "Game", required: true },
  { id: "setName", label: "Set", required: true },
  { id: "cardNumber", label: "Collector number", required: false },
  { id: "language", label: "Language", required: true },
  { id: "edition", label: "Edition", required: false },
  { id: "rarity", label: "Rarity", required: false },
  { id: "finish", label: "Finish", required: false },
  { id: "condition", label: "Condition", required: true },
  { id: "quantity", label: "Quantity", required: true },
  { id: "purchasePrice", label: "Purchase price", required: false },
  { id: "askingPrice", label: "Asking price", required: false },
  { id: "frontPhoto", label: "Front photograph", required: false },
  { id: "backPhoto", label: "Back photograph", required: false }
] as const;

export type BulkField = (typeof BULK_FIELDS)[number]["id"];
export type BulkMapping = Partial<Record<BulkField, number>>;

export type BulkCard = {
  name: string;
  game: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  rarity: string;
  finish: string;
  condition: string;
  quantity: number;
  purchasePence: number | null;
  askingPence: number | null;
  frontPhoto: string;
  backPhoto: string;
};

export type CataloguePrinting = {
  id: string;
  game: string;
  name: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  rarity: string;
};

export type BulkRowStatus = "ready" | "matched" | "unmatched" | "warning" | "invalid" | "duplicate";

const FIELD_ALIASES: Record<BulkField, string[]> = {
  name: ["name", "cardname", "card", "productname", "title", "itemname"],
  game: ["game", "productline", "category"],
  setName: ["set", "setname", "expansion", "setcode"],
  cardNumber: ["number", "cardnumber", "collectornumber", "cardno", "collectorno"],
  language: ["language", "lang", "cardlanguage"],
  edition: ["edition", "print", "printing"],
  rarity: ["rarity"],
  finish: ["finish", "foil", "variant", "printingfinish"],
  condition: ["condition", "cardcondition", "gradecondition"],
  quantity: ["quantity", "qty", "stock", "count"],
  purchasePrice: ["purchaseprice", "purchase", "cost", "paid", "purchasepence"],
  askingPrice: ["askingprice", "price", "saleprice", "listingprice", "asking"],
  frontPhoto: ["frontphoto", "frontphotograph", "frontimage", "photo", "image", "imageurl", "picture"],
  backPhoto: ["backphoto", "backphotograph", "backimage", "backimageurl", "image2"]
};

const SHORT_CONDITIONS: Record<string, (typeof SALE_CONDITIONS)[number]> = {
  nm: "Near Mint (NM)",
  lp: "Lightly Played (LP)",
  mp: "Moderately Played (MP)",
  hp: "Heavily Played (HP)",
  dmg: "Damaged (DMG)"
};

export function normHeader(value: string) {
  return value.trim().toLowerCase().replace(/^\*/, "").replace(/[^a-z0-9]/g, "");
}

function detectDelimiter(text: string) {
  const line = text.split(/\r?\n/).find((entry) => entry.trim()) ?? "";
  const counts: [string, number][] = [
    [",", line.split(",").length],
    [";", line.split(";").length],
    ["\t", line.split("\t").length]
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}

export function parseBulkCsv(text: string) {
  const source = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === "\"" && source[i + 1] === "\"") {
        cell += "\"";
        i += 1;
      } else if (char === "\"") quoted = false;
      else cell += char;
    } else if (char === "\"") quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") cell += char;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((value) => value.trim()));
}

export function inspectBulkFile(name: string, size: number, bytes: Uint8Array) {
  if (!/\.csv$/i.test(name)) return "Save the file as a CSV.";
  if (size <= 0) return "The CSV file is empty.";
  if (size > BULK_FILE_BYTES) return "That file is too large. Split it into files of 10,000 cards or fewer.";
  if (bytes.includes(0)) return "That file is not a plain CSV.";
  return "";
}

export function readBulkTable(text: string) {
  if (text.includes("\0")) return { error: "That file is not a plain CSV.", headers: [] as string[], rows: [] as string[][] };
  const table = parseBulkCsv(text);
  if (table.length < 2) return { error: "The file needs a header row and at least one card.", headers: [] as string[], rows: [] as string[][] };
  if (table.length - 1 > BULK_ROW_CAP) return { error: "A bulk upload stops at 10,000 cards.", headers: [] as string[], rows: [] as string[][] };
  const headers = table[0].map((cell) => cell.trim());
  if (headers.length < 2 || headers.length > 40) return { error: "The header row needs between 2 and 40 columns.", headers: [] as string[], rows: [] as string[][] };
  if (headers.some((header) => !header || header.length > 80)) return { error: "Each column needs a short name.", headers: [] as string[], rows: [] as string[][] };
  return { error: "", headers, rows: table.slice(1) };
}

export function detectMapping(headers: string[]): BulkMapping {
  const normalised = headers.map(normHeader);
  const mapping: BulkMapping = {};
  const used = new Set<number>();
  for (const field of BULK_FIELDS) {
    const index = normalised.findIndex((header, at) => !used.has(at) && FIELD_ALIASES[field.id].includes(header));
    if (index >= 0) {
      mapping[field.id] = index;
      used.add(index);
    }
  }
  return mapping;
}

export function mappingReady(mapping: BulkMapping) {
  return BULK_FIELDS.filter((field) => field.required).every((field) => Number.isInteger(mapping[field.id]));
}

function cell(row: string[], mapping: BulkMapping, field: BulkField) {
  const index = mapping[field];
  if (index == null || index < 0) return "";
  return (row[index] ?? "").trim();
}

function knownGame(value: string) {
  const text = value.trim();
  if (!text) return "";
  const folded = text.toLowerCase().replace("pokemon", "pokémon");
  return SALE_GAMES.find((game) => game.toLowerCase() === folded || game.toLowerCase() === text.toLowerCase()) ?? "";
}

function knownCondition(value: string, game: string) {
  const text = value.trim();
  if (!text) return "";
  const direct = saleCondition(text, game);
  if (direct) return direct;
  return SHORT_CONDITIONS[text.toLowerCase()] ?? "";
}

function readPrice(value: string, label: string) {
  if (!value.trim()) return { pence: null as number | null, error: "" };
  if (/pence$/i.test(label) && /^\d+$/.test(value.trim())) {
    const pence = Number(value.trim());
    if (!Number.isInteger(pence) || pence < 0) return { pence: null, error: `Enter the ${label} in pounds and pence, such as £2.50.` };
    return { pence, error: "" };
  }
  const parsed = penceFromPounds(value);
  if ("error" in parsed) return { pence: null, error: `Enter the ${label} in pounds and pence, such as £2.50.` };
  return { pence: parsed.pence, error: "" };
}

export function sellerPhoto(url: string, ownerId: string, check: (value: string) => boolean = ownCardPhoto) {
  if (!url) return "";
  if (!check(url)) return "";
  try {
    const path = new URL(url).pathname;
    return path.includes(`/card-photos/${ownerId}/`) ? url : "";
  } catch {
    return "";
  }
}

export function buildBulkCard(row: string[], mapping: BulkMapping, destination: BulkDestination, ownerId: string, photoCheck?: (value: string) => boolean) {
  const warnings: string[] = [];
  if (row.some(spreadsheetFormula)) return { card: null, status: "invalid" as const, message: "A cell starts with a spreadsheet formula, so that row was left out." };
  const game = knownGame(cell(row, mapping, "game"));
  const name = cell(row, mapping, "name").slice(0, 120);
  const setName = cell(row, mapping, "setName").slice(0, 120);
  const languageRaw = cell(row, mapping, "language");
  const language = normaliseLanguage(languageRaw) ?? "";
  const condition = knownCondition(cell(row, mapping, "condition"), game);
  const quantity = Number(cell(row, mapping, "quantity"));
  const finishRaw = cell(row, mapping, "finish");
  const finish = finishRaw ? knownFinish(game || "Pokémon", finishRaw) : "";
  if (!name || !setName) return { card: null, status: "invalid" as const, message: "Enter the card name and set." };
  if (!game) return { card: null, status: "invalid" as const, message: "Choose a supported game. The shop does not guess the game." };
  if (!languageRaw) return { card: null, status: "invalid" as const, message: "Enter the language. The shop does not guess the language." };
  if (!language) return { card: null, status: "invalid" as const, message: "That language is not recognised. The shop does not guess the language." };
  const allowed = languagesFor(game);
  if (allowed.length && !allowed.includes(language)) return { card: null, status: "invalid" as const, message: `Choose a language used for ${game}.` };
  if (!condition) return { card: null, status: "invalid" as const, message: "Choose a condition. The shop does not guess the condition." };
  const maxQuantity = destination === "collection" ? 9999 : 99;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity) {
    return { card: null, status: "invalid" as const, message: `Quantity must be a whole number from 1 to ${maxQuantity}.` };
  }
  const purchase = readPrice(cell(row, mapping, "purchasePrice"), "purchase price");
  if (purchase.error) return { card: null, status: "invalid" as const, message: purchase.error };
  const asking = readPrice(cell(row, mapping, "askingPrice"), "asking price");
  if (asking.error) return { card: null, status: "invalid" as const, message: asking.error };
  if (asking.pence != null && asking.pence < 1) return { card: null, status: "invalid" as const, message: "The asking price must be greater than zero." };
  if (asking.pence != null && asking.pence > 250000) return { card: null, status: "invalid" as const, message: "A single card cannot be listed for more than £2,500." };
  if (destination !== "collection" && asking.pence == null) warnings.push("No asking price is recorded. The draft cannot be listed until a price is added.");
  const frontRaw = cell(row, mapping, "frontPhoto");
  const backRaw = cell(row, mapping, "backPhoto");
  const frontPhoto = sellerPhoto(frontRaw, ownerId, photoCheck);
  const backPhoto = sellerPhoto(backRaw, ownerId, photoCheck);
  if (frontRaw && !frontPhoto) warnings.push("The front photograph is not one of your uploaded card photographs, so it was left out.");
  if (backRaw && !backPhoto) warnings.push("The back photograph is not one of your uploaded card photographs, so it was left out.");
  const card: BulkCard = {
    name,
    game,
    setName,
    cardNumber: cell(row, mapping, "cardNumber").slice(0, 40),
    language,
    edition: cell(row, mapping, "edition").slice(0, 80),
    rarity: cell(row, mapping, "rarity").slice(0, 80),
    finish,
    condition,
    quantity,
    purchasePence: purchase.pence,
    askingPence: asking.pence,
    frontPhoto,
    backPhoto
  };
  return { card, status: warnings.length ? "warning" as const : "ready" as const, message: warnings.join(" ") };
}

function fold(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function duplicateKey(card: Pick<BulkCard, "game" | "name" | "setName" | "cardNumber" | "language" | "edition" | "finish" | "condition">) {
  return [card.game, card.name, card.setName, card.cardNumber, card.language, card.edition, card.finish, card.condition].map(fold).join("|");
}

export function matchCatalogue(card: BulkCard, catalogue: CataloguePrinting[]) {
  if (!card.cardNumber) return { catalogueId: null as string | null, status: "unmatched" as const, message: "No collector number is recorded, so the printing was not matched." };
  const samePrinting = catalogue.filter((row) =>
    fold(row.game) === fold(card.game)
    && fold(row.name) === fold(card.name)
    && fold(row.setName) === fold(card.setName)
    && fold(row.cardNumber) === fold(card.cardNumber)
    && fold(row.language) === fold(card.language)
    && (!card.edition || fold(row.edition) === fold(card.edition))
  );
  const hits = card.finish ? samePrinting.filter((row) => fold(row.finish) === fold(card.finish)) : samePrinting;
  if (hits.length === 1) return { catalogueId: hits[0].id, status: "matched" as const, message: "Matched to one catalogue printing. Blank finish, edition and rarity were left blank." };
  if (hits.length > 1) return { catalogueId: null, status: "unmatched" as const, message: "More than one catalogue printing matches. The shop does not guess the printing or finish." };
  return { catalogueId: null, status: "unmatched" as const, message: "No catalogue printing matches this card." };
}

export function templateCsv() {
  const header = ["card name", "game", "set", "collector number", "language", "edition", "rarity", "finish", "condition", "quantity", "purchase price", "asking price", "front photograph", "back photograph"];
  const example = ["Pikachu", "Pokémon", "Base Set", "58/102", "English", "", "", "", "Near Mint (NM)", "1", "£2.50", "£4.00", "", ""];
  return `${header.join(",")}\n${example.map((value) => `"${value.replace(/"/g, '""')}"`).join(",")}\n`;
}

export function errorReportCsv(rows: { line: number; status: string; message: string; name: string }[]) {
  const lines = ["line,card,status,message", ...rows.map((row) => [row.line, row.name, row.status, row.message].map((value) => {
    const text = String(value);
    const guarded = spreadsheetFormula(text) ? `'${text}` : text;
    return `"${guarded.replace(/"/g, '""')}"`;
  }).join(","))];
  return lines.join("\n");
}

export function destinationLabel(destination: BulkDestination) {
  if (destination === "collection") return "personal collection";
  if (destination === "inventory") return "inventory";
  return "listing drafts";
}
