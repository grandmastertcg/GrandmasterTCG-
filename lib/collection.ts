import { conditionRank } from "@/lib/basket-optimise";
import { SALE_GAMES } from "@/lib/catalog";
import { CATALOGUE_DATABASE_BUDGET_BYTES, CATALOGUE_RESERVE_BYTES } from "@/lib/catalogue-capacity";
import { spreadsheetFormula } from "@/lib/search-text";

/** Measured locally as a planning figure, not a reading of the live database. */
export const COLLECTION_ROW_BYTES = 480;
export const COLLECTION_PAGE_SIZE = 24;
export const COLLECTION_IMPORT_CAP = 10_000;
export const COLLECTION_ROW_CAP = 20_000;
export const VALUATION_MIN_SALES = 3;
export const ALERT_BATCH_CAP = 20;
/** Market valuation stays hidden until an approved pricing provider is connected. This switch does not call a price service. */
export const COLLECTION_MARKET_VALUATION_READY = false;
export const COLLECTION_REMOVE_PHRASE = "REMOVE MY COLLECTION";

export type CollectionCard = {
  id: string;
  catalogueId: string | null;
  catalogueVerified: boolean;
  game: string;
  name: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  rarity: string;
  condition: string;
  grader: string | null;
  grade: string | null;
  quantity: number;
  purchasePence: number | null;
  purchaseDate: string | null;
  notes: string;
  intent: "keep" | "sell";
  listingId: string | null;
  linkedQuantity: number;
  createdAt: string;
};

export type CataloguePrinting = {
  id: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  productType: string;
};

export type CompletedSale = {
  unitPricePence: number;
  soldOn: string;
  catalogueId: string;
  condition: string;
  language: string;
  grade: string;
};

export function collectionBytes(rows: number) {
  return Math.max(0, rows) * COLLECTION_ROW_BYTES;
}

export function collectionFitsReserve(rows: number) {
  return collectionBytes(rows) < CATALOGUE_RESERVE_BYTES;
}

/** The 256 MB reserve stays free for listings, orders and the rest of the shop. A collection write stops when the measured database cannot keep that reserve. */
export function collectionHasRoom(databaseBytes: number, nextRows: number) {
  if (!Number.isFinite(databaseBytes) || databaseBytes < 0) return false;
  return databaseBytes + collectionBytes(nextRows) + CATALOGUE_RESERVE_BYTES <= CATALOGUE_DATABASE_BUDGET_BYTES;
}

/** A sale removes only the linked copies. Marketplace stock outside the link is not taken out of the collection. */
export function linkedAfterSale(quantity: number, linked: number, sold: number) {
  const moved = Math.max(0, Math.min(Math.floor(sold), Math.floor(linked), Math.floor(quantity)));
  return { quantity: quantity - moved, linked: linked - moved, moved };
}

/** A restoration puts back only copies this link previously released. It cannot raise the listed count above the listing stock. */
export function linkedAfterRestore(quantity: number, linked: number, released: number, stock: number) {
  const back = Math.max(0, Math.min(Math.floor(released), 9999));
  const nextQuantity = Math.min(9999, quantity + back);
  const nextLinked = Math.max(0, Math.min(nextQuantity, Math.max(0, Math.floor(stock)), linked + back));
  return { quantity: nextQuantity, linked: nextLinked, released: Math.max(0, nextQuantity - quantity) };
}

function fold(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

/** A verified catalogue printing is one identity. A manual card is the same only when game, set, number, language, edition and finish are all present and equal. */
export function printingKey(card: Pick<CollectionCard, "id" | "catalogueId" | "catalogueVerified" | "game" | "setName" | "cardNumber" | "language" | "edition" | "finish">) {
  if (card.catalogueVerified && card.catalogueId) return `cat:${card.catalogueId}`;
  const fields = [card.game, card.setName, card.cardNumber, card.language, card.edition, card.finish];
  if (fields.some((field) => !fold(field))) return `row:${card.id}`;
  return `manual:${fields.map(fold).join("|")}`;
}

export function dashboardFrom(cards: CollectionCard[]) {
  const totalCards = cards.reduce((sum, card) => sum + card.quantity, 0);
  const printings = new Map<string, number>();
  const sets = new Set<string>();
  let recordedPence = 0;
  let pricedCards = 0;
  let unpricedCards = 0;
  for (const card of cards) {
    const key = printingKey(card);
    printings.set(key, (printings.get(key) ?? 0) + card.quantity);
    if (card.setName.trim()) sets.add(`${fold(card.game)}|${fold(card.setName)}|${fold(card.language)}`);
    if (card.purchasePence == null) unpricedCards += card.quantity;
    else {
      recordedPence += card.purchasePence * card.quantity;
      pricedCards += card.quantity;
    }
  }
  const duplicateKeys = [...printings.entries()].filter(([, quantity]) => quantity > 1).map(([key]) => key);
  const recent = [...cards].sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, 8);
  return {
    totalCards,
    uniqueCards: printings.size,
    sets: sets.size,
    duplicates: duplicateKeys.length,
    duplicateKeys,
    recent,
    recordedPence,
    pricedCards,
    unpricedCards
  };
}

export function duplicateGroups(cards: CollectionCard[]) {
  const groups = new Map<string, CollectionCard[]>();
  for (const card of cards) {
    const key = printingKey(card);
    const group = groups.get(key) ?? [];
    group.push(card);
    groups.set(key, group);
  }
  return [...groups.entries()]
    .map(([key, rows]) => ({
      key,
      quantity: rows.reduce((sum, row) => sum + row.quantity, 0),
      rows
    }))
    .filter((group) => group.quantity > 1);
}

export function completionSlot(card: { cardNumber: string; language: string; edition: string; finish: string }, mode: "standard" | "master") {
  const printing = `${fold(card.cardNumber)}|${fold(card.language)}|${fold(card.edition)}`;
  return mode === "master" ? `${printing}|${fold(card.finish)}` : printing;
}

/** A blank language or edition does not combine every version of a set into one percentage. */
export function completionCoverage(catalogue: { language: string; edition: string }[], goal: { language: string; edition: string }) {
  if (catalogue.length === 0) return null;
  const languages = new Set(catalogue.map((card) => fold(card.language)));
  const editions = new Set(catalogue.map((card) => fold(card.edition)));
  if (!fold(goal.language) && languages.size > 1) return "Choose a language. This set lists more than one language, so a combined percentage is not shown.";
  if (!fold(goal.edition) && editions.size > 1) return "Choose an edition. This set lists more than one edition, so a combined percentage is not shown.";
  return null;
}

/** A percentage is returned only when the catalogue lists the slots for that mode. A blank finish blocks a master-set percentage. */
export function setProgress(owned: CollectionCard[], catalogue: CataloguePrinting[], mode: "standard" | "master") {
  const singles = catalogue.filter((card) => card.productType === "single" && card.cardNumber.trim());
  const ownedSlots = new Set(owned.filter((card) => card.cardNumber.trim()).map((card) => completionSlot(card, mode)));
  if (singles.length === 0) {
    return {
      coverage: "incomplete" as const,
      percent: null,
      ownedSlots: ownedSlots.size,
      catalogueSlots: 0,
      missing: [] as string[],
      reason: "This set has no catalogue cards for that language, so a completion percentage is not shown."
    };
  }
  if (mode === "master" && singles.some((card) => !card.finish.trim())) {
    return {
      coverage: "incomplete" as const,
      percent: null,
      ownedSlots: ownedSlots.size,
      catalogueSlots: singles.length,
      missing: [] as string[],
      reason: "Master set completion needs a finish on every catalogue printing. That coverage is incomplete, so no percentage is shown."
    };
  }
  const slots = new Set(singles.map((card) => completionSlot(card, mode)));
  const missing = [...slots].filter((slot) => !ownedSlots.has(slot));
  const ownedCount = slots.size - missing.length;
  return {
    coverage: "catalogue" as const,
    percent: Math.round((ownedCount * 1000) / slots.size) / 10,
    ownedSlots: ownedCount,
    catalogueSlots: slots.size,
    missing,
    reason: mode === "master"
      ? "Master set completion counts each catalogue finish separately. Language and edition stay apart."
      : "Standard completion counts each collector number once for this language and edition. A different finish is still a different card in the collection."
  };
}

export function valueFromSales(sales: CompletedSale[], wanted: { catalogueId: string; condition: string; language: string; grade: string }) {
  const matching = sales.filter((sale) => sale.catalogueId === wanted.catalogueId
    && fold(sale.condition) === fold(wanted.condition)
    && fold(sale.language) === fold(wanted.language)
    && fold(sale.grade) === fold(wanted.grade));
  if (matching.length < VALUATION_MIN_SALES) {
    return { available: false as const, label: "Valuation unavailable", sales: matching.length, valuedOn: null, medianPence: null };
  }
  const prices = matching.map((sale) => sale.unitPricePence).sort((left, right) => left - right);
  const medianPence = prices[Math.floor((prices.length - 1) / 2)];
  const valuedOn = matching.map((sale) => sale.soldOn).sort().at(-1) ?? null;
  return { available: true as const, label: "Estimated from completed sales", sales: matching.length, valuedOn, medianPence };
}

export function safeCsvCell(value: string | number | null) {
  const text = value == null ? "" : String(value);
  const guarded = spreadsheetFormula(text) ? `'${text}` : text;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function collectionCsv(cards: CollectionCard[]) {
  const header = ["game", "name", "set", "number", "language", "edition", "finish", "rarity", "condition", "grader", "grade", "quantity", "purchase_pence", "purchase_date", "notes"];
  const lines = cards.map((card) => [
    card.game, card.name, card.setName, card.cardNumber, card.language, card.edition, card.finish, card.rarity, card.condition,
    card.grader, card.grade, card.quantity, card.purchasePence, card.purchaseDate, card.notes
  ].map(safeCsvCell).join(","));
  return [header.join(","), ...lines].join("\n");
}

export type ImportRow = {
  line: number;
  game: string;
  name: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  rarity: string;
  condition: string;
  grader: string;
  grade: string;
  quantity: number;
  purchasePence: number | null;
  purchaseDate: string | null;
  notes: string;
};

export function parseCollectionCsv(text: string) {
  const rows = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim().length > 0);
  const issues: { line: number; message: string }[] = [];
  const parsed: ImportRow[] = [];
  if (rows.length < 2) return { rows: parsed, issues: [{ line: 1, message: "The file needs a header and one card." }] };
  if (rows.length - 1 > COLLECTION_IMPORT_CAP) issues.push({ line: 1, message: `A collection import stops at ${COLLECTION_IMPORT_CAP.toLocaleString("en-GB")} cards.` });
  const header = splitCsv(rows[0]).map((cell) => cell.trim().toLowerCase());
  const index = (name: string) => header.indexOf(name);
  const required = ["game", "name", "set", "number", "language", "edition", "finish", "condition", "quantity"];
  for (const name of required) if (index(name) < 0) issues.push({ line: 1, message: `The header needs a ${name} column.` });
  if (issues.length) return { rows: parsed, issues };
  const limit = Math.min(rows.length, COLLECTION_IMPORT_CAP + 1);
  for (let line = 1; line < limit; line += 1) {
    const cells = splitCsv(rows[line]);
    const read = (name: string) => cells[index(name)]?.trim() ?? "";
    const fields = ["game", "name", "set", "number", "language", "edition", "finish", "rarity", "condition", "grader", "grade", "quantity", "purchase_pence", "purchase_date", "notes"].map(read);
    if (fields.some(spreadsheetFormula)) {
      issues.push({ line: line + 1, message: "A cell starts with a spreadsheet formula, so that row was left out." });
      continue;
    }
    const quantity = Number(read("quantity"));
    const purchase = read("purchase_pence");
    const purchasePence = purchase === "" ? null : Number(purchase);
    const date = read("purchase_date");
    if (!read("game") || !read("name") || !read("set")) {
      issues.push({ line: line + 1, message: "Enter the game, name and set." });
      continue;
    }
    if (!SALE_GAMES.includes(read("game") as (typeof SALE_GAMES)[number])) {
      issues.push({ line: line + 1, message: "Choose a supported game." });
      continue;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
      issues.push({ line: line + 1, message: "Quantity must be a whole number from 1 to 9999." });
      continue;
    }
    if (purchasePence != null && (!Number.isInteger(purchasePence) || purchasePence < 0)) {
      issues.push({ line: line + 1, message: "Purchase price must be a whole number of pence." });
      continue;
    }
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      issues.push({ line: line + 1, message: "Purchase date must be YYYY-MM-DD." });
      continue;
    }
    parsed.push({
      line: line + 1,
      game: read("game"),
      name: read("name"),
      setName: read("set"),
      cardNumber: read("number"),
      language: read("language"),
      edition: read("edition"),
      finish: read("finish"),
      rarity: read("rarity").slice(0, 80),
      condition: read("condition"),
      grader: read("grader"),
      grade: read("grade"),
      quantity,
      purchasePence,
      purchaseDate: date || null,
      notes: read("notes").slice(0, 500)
    });
  }
  return { rows: parsed, issues };
}

function splitCsv(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && quoted && line[index + 1] === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      cells.push(current);
      current = "";
    } else current += char;
  }
  cells.push(current);
  return cells;
}

export function importPlan(rows: ImportRow[], existing: CollectionCard[]) {
  const known = new Set(existing.map((card) => `${printingKey(card)}|${fold(card.condition)}|${fold(card.grader)}|${fold(card.grade)}`));
  return rows.map((row) => {
    const key = printingKey({
      id: `import-${row.line}`,
      catalogueId: null,
      catalogueVerified: false,
      game: row.game,
      setName: row.setName,
      cardNumber: row.cardNumber,
      language: row.language,
      edition: row.edition,
      finish: row.finish
    });
    const copy = `${key}|${fold(row.condition)}|${fold(row.grader)}|${fold(row.grade)}`;
    const duplicate = known.has(copy);
    return { ...row, action: duplicate ? "review" as const : "add" as const, reason: duplicate ? "This printing and condition is already in the collection. Leave it out, or merge the quantity." : "New card" };
  });
}

export function confirmedImport<T extends { line: number; action: "add" | "review" }>(rows: T[], mergeLines: number[]) {
  const merge = new Set(mergeLines);
  return {
    accepted: rows.filter((row) => row.action === "add" || (row.action === "review" && merge.has(row.line))),
    skipped: rows.filter((row) => row.action === "review" && !merge.has(row.line))
  };
}

export type OfferIdentity = {
  catalogueId: string | null;
  catalogueVerified: boolean;
  game: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  condition: string;
};

/** A listed card fills a gap only when the printing matches. A minimum condition never accepts a worse card, and a blank finish is not a match. */
export function offerMatchesPrinting(wanted: OfferIdentity, offer: OfferIdentity, filters: { minimumCondition?: string | null; condition?: string | null; language?: string | null; edition?: string | null; finish?: string | null; catalogueIds?: string[] } = {}) {
  if (wanted.catalogueVerified && wanted.catalogueId) {
    const accepted = filters.catalogueIds?.length ? filters.catalogueIds : [wanted.catalogueId];
    if (!offer.catalogueVerified || !offer.catalogueId || !accepted.includes(offer.catalogueId)) return false;
  } else {
    const fields = [wanted.game, wanted.setName, wanted.cardNumber, wanted.language, wanted.edition, wanted.finish];
    const offered = [offer.game, offer.setName, offer.cardNumber, offer.language, offer.edition, offer.finish];
    if (fields.some((field, index) => !fold(field) || fold(field) !== fold(offered[index]))) return false;
  }
  if (filters.condition && fold(offer.condition) !== fold(filters.condition)) return false;
  if (filters.language && fold(offer.language) !== fold(filters.language)) return false;
  if (filters.edition && fold(offer.edition) !== fold(filters.edition)) return false;
  if (filters.finish && fold(offer.finish) !== fold(filters.finish)) return false;
  if (filters.minimumCondition) {
    const minimum = conditionRank(filters.minimumCondition);
    const rank = conditionRank(offer.condition);
    if (minimum == null || rank == null || rank > minimum) return false;
  }
  return true;
}

export type AlertDraft = {
  kind: "wishlist_available" | "target_price" | "missing_available" | "search_match" | "back_in_stock";
  subjectKey: string;
  title: string;
  body: string;
};

export function planAlerts(input: {
  enabled: boolean;
  existingKeys: string[];
  wishlist: { id: string; name: string; targetPence: number | null; offers: { pricePence: number }[] }[];
  missing: { key: string; name: string; offers: { pricePence: number }[] }[];
  searches?: { id: string; label: string; matches: number }[];
  restocked?: { id: string; name: string }[];
  searchAlerts?: boolean;
  restockAlerts?: boolean;
}) {
  if (!input.enabled) return [] as AlertDraft[];
  const seen = new Set(input.existingKeys);
  const drafts: AlertDraft[] = [];
  const push = (draft: AlertDraft) => {
    const key = `${draft.kind}:${draft.subjectKey}`;
    if (seen.has(key) || drafts.length >= ALERT_BATCH_CAP) return;
    seen.add(key);
    drafts.push(draft);
  };
  for (const card of input.wishlist) {
    if (card.offers.length === 0) continue;
    const cheapest = Math.min(...card.offers.map((offer) => offer.pricePence));
    push({ kind: "wishlist_available", subjectKey: card.id, title: `${card.name} is available`, body: "A seller has this card in stock." });
    if (card.targetPence != null && cheapest <= card.targetPence) {
      push({ kind: "target_price", subjectKey: card.id, title: `${card.name} is at the target price`, body: "The lowest current price is at or below the target." });
    }
  }
  for (const card of input.missing) {
    if (card.offers.length === 0) continue;
    push({ kind: "missing_available", subjectKey: card.key, title: `${card.name} can fill a gap`, body: "A missing collection card has stock on GrandmasterTCG." });
  }
  if (input.restockAlerts !== false) {
    for (const card of input.restocked ?? []) {
      push({ kind: "back_in_stock", subjectKey: card.id, title: `${card.name} is back in stock`, body: "A saved printing has a matching listing again." });
    }
  }
  if (input.searchAlerts !== false) {
    for (const search of input.searches ?? []) {
      if (search.matches < 1) continue;
      push({ kind: "search_match", subjectKey: search.id, title: `${search.label} has matching listings`, body: "A saved search currently matches listed cards. This alert stays in the account. Email is not sent." });
    }
  }
  return drafts;
}
