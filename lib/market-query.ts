import { normaliseLanguage } from "@/lib/language-normalise";
import { conditionNote, saleCondition, type Product } from "@/lib/catalog";
import { rarityMatches, rarityQueryValue } from "@/lib/rarities";

export const PAGE_SIZES = [24, 48, 96] as const;
export const DEFAULT_PAGE_SIZE = 24;
export const MAX_PAGE = 10000;
export const MAX_BASKET_IDS = 40;

export const SPORTS_GAMES = [
  "Football",
  "American Football",
  "Basketball",
  "Baseball",
  "Ice Hockey",
  "Formula 1",
  "UFC",
  "Wrestling",
  "Boxing",
  "Cricket",
  "Rugby",
  "Golf",
  "Tennis",
  "Australian Football",
  "Motorsport",
  "Multi-Sport"
] as const;

export type MarketLane = "all" | "singles" | "graded" | "sealed" | "sports";
export type MarketSort = "relevance" | "price-asc" | "price-desc" | "newest" | "name" | "stock";

export type MarketFilters = {
  q: string;
  game: string;
  lane: MarketLane;
  productType: string;
  language: string;
  condition: string;
  rarity: string;
  setName: string;
  finish: string;
  edition: string;
  grader: string;
  grade: string;
  minPounds: string;
  maxPounds: string;
  sort: MarketSort;
  page: number;
  pageSize: number;
};

export type MarketOffer = Product & {
  catalogue_language?: string | null;
  active?: boolean;
  created_at?: string | null;
};

export type MarketGroup = {
  key: string;
  slug: string | null;
  sellers: number;
  listings: number;
  stock: number;
  low: number;
  product: MarketOffer;
  offers: MarketOffer[];
};

const SORTS = new Set<MarketSort>(["relevance", "price-asc", "price-desc", "newest", "name", "stock"]);
const LANES = new Set<MarketLane>(["all", "singles", "graded", "sealed", "sports"]);

export function laneLabel(lane: MarketLane) {
  if (lane === "singles") return "Singles";
  if (lane === "graded") return "Graded cards";
  if (lane === "sealed") return "Sealed products";
  if (lane === "sports") return "Sports cards";
  return "All listings";
}

export function defaultMarketFilters(): MarketFilters {
  return {
    q: "",
    game: "All games",
    lane: "all",
    productType: "Any type",
    language: "Any language",
    condition: "Any condition",
    rarity: "Any rarity",
    setName: "Any set",
    finish: "",
    edition: "",
    grader: "",
    grade: "",
    minPounds: "",
    maxPounds: "",
    sort: "price-asc",
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE
  };
}

export function marketQueryText(value: string) {
  return value.replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

export function marketFold(value: string | null | undefined) {
  return (value ?? "").toLowerCase().replace(/[^0-9a-z/]+/g, " ").replace(/\s+/g, " ").trim();
}

export function marketTokens(value: string) {
  return marketFold(marketQueryText(value)).split(" ").filter((token) => token.length >= 2 || /[0-9]/.test(token)).slice(0, 6);
}

export function poundsToPence(value: string) {
  const text = value.trim();
  if (!text) return null;
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.min(100_000_000, Math.round(amount * 100));
}

export function isSealedListing(product: { name?: string | null; description?: string | null; product_type?: string | null; sealed_product_id?: string | null; condition?: string | null }) {
  if (product.sealed_product_id) return true;
  if (product.condition === "Factory sealed" || product.condition === "Packaging damaged") return true;
  if (product.product_type === "sealed") return true;
  const text = `${product.name ?? ""} ${product.description ?? ""}`.toLowerCase();
  return /\b(booster box|booster pack|elite trainer box|\betb\b|sealed box|sealed product|blister pack|display box|booster bundle)\b/.test(text);
}

export function sameCatalogueLanguage(cardLanguage: string | null | undefined, listingLanguage: string | null | undefined) {
  const card = normaliseLanguage(cardLanguage);
  const listing = normaliseLanguage(listingLanguage);
  return Boolean(card && listing && card === listing);
}

export function groupKeyFor(product: MarketOffer) {
  if (product.sealed_product_id) return `sealed:${product.sealed_product_id}`;
  if (product.catalogue_id && sameCatalogueLanguage(product.catalogue_language, product.language)) return `card:${product.catalogue_id}`;
  return `listing:${product.id}`;
}

function textMatches(product: MarketOffer, tokens: string[]) {
  if (tokens.length === 0) return true;
  const productDoc = marketFold([product.name, product.set_name, product.card_number, product.game, product.rarity, product.language, product.grader, product.grade].filter(Boolean).join(" "));
  const catalogueDoc = marketFold([product.name, product.set_name, product.card_number, product.set_code, product.finish, product.edition, product.rarity].filter(Boolean).join(" "));
  return tokens.every((token) => productDoc.includes(token) || catalogueDoc.includes(token));
}

export function listingMatches(product: MarketOffer, filters: MarketFilters) {
  if ((product.stock ?? 0) <= 0 || product.active === false) return false;
  if (filters.lane === "graded" && !product.grader) return false;
  if (filters.lane === "sealed" && !isSealedListing(product)) return false;
  if (filters.lane === "singles" && (product.grader || isSealedListing(product) || (product.bundle_size ?? 1) > 1 || product.product_type === "sealed" || product.product_type === "bundle")) return false;
  if (filters.lane === "sports" && !SPORTS_GAMES.includes(product.game as (typeof SPORTS_GAMES)[number])) return false;
  if (filters.productType === "Graded" && !product.grader) return false;
  if (filters.productType === "Sealed" && product.product_type !== "sealed" && !isSealedListing(product)) return false;
  if (filters.productType === "Bundle" && (product.bundle_size ?? 1) <= 1 && product.product_type !== "bundle") return false;
  if (filters.productType === "Single" && (product.grader || isSealedListing(product) || (product.bundle_size ?? 1) > 1 || product.product_type === "sealed" || product.product_type === "bundle")) return false;
  if (filters.game !== "All games" && product.game !== filters.game) return false;
  if (filters.language !== "Any language" && normaliseLanguage(product.language) !== normaliseLanguage(filters.language)) return false;
  if (filters.condition === "Graded" && !product.grader) return false;
  if (filters.condition !== "Any condition" && filters.condition !== "Graded" && product.condition !== filters.condition && conditionNote(product.condition) !== filters.condition && !product.condition.endsWith(` · ${filters.condition}`) && !product.condition.startsWith(`${filters.condition} · `)) return false;
  if (filters.rarity !== "Any rarity" && !filters.rarity.split("|").some((item) => rarityMatches(product.game, product.rarity, item))) return false;
  if (filters.setName !== "Any set" && product.set_name !== filters.setName) return false;
  if (filters.finish && marketFold(product.finish) !== marketFold(filters.finish)) return false;
  if (filters.edition && marketFold(product.edition) !== marketFold(filters.edition)) return false;
  if (filters.grader && marketFold(product.grader) !== marketFold(filters.grader)) return false;
  if (filters.grade && marketFold(product.grade) !== marketFold(filters.grade)) return false;
  const minPence = poundsToPence(filters.minPounds);
  const maxPence = poundsToPence(filters.maxPounds);
  if (minPence != null && product.price_pence < minPence) return false;
  if (maxPence != null && product.price_pence > maxPence) return false;
  return textMatches(product, marketTokens(filters.q));
}

export function groupListings(products: MarketOffer[], sort: MarketSort, query: string): MarketGroup[] {
  const tokens = marketTokens(query);
  const grouped = new Map<string, MarketOffer[]>();
  for (const product of products) {
    const key = groupKeyFor(product);
    const rows = grouped.get(key) ?? [];
    rows.push(product);
    grouped.set(key, rows);
  }
  const groups = [...grouped.entries()].map(([key, rows]) => {
    const offers = [...rows].sort((a, b) => a.price_pence - b.price_pence || a.id.localeCompare(b.id));
    const sellers = new Set(offers.map((product) => product.seller_id || "shop")).size;
    return {
      key,
      slug: offers[0].catalogue_slug || null,
      sellers,
      listings: offers.length,
      stock: offers.reduce((sum, product) => sum + product.stock, 0),
      low: offers[0].price_pence,
      product: offers[0],
      offers: offers.slice(0, 8),
      listedAt: offers.reduce((latest, product) => Math.max(latest, Date.parse(product.created_at || "") || 0), 0),
      relevance: tokens.length ? Math.max(...offers.map((product) => tokenScore(product.name, tokens))) : 0
    };
  });
  groups.sort((a, b) => compareGroups(a, b, sort, tokens.length > 0) || a.key.localeCompare(b.key));
  return groups.map(({ listedAt: _listedAt, relevance: _relevance, ...group }) => group);
}

function tokenScore(name: string, tokens: string[]) {
  const folded = marketFold(name);
  return tokens.reduce((score, token) => score + (folded.includes(token) ? token.length : 0), 0);
}

function compareGroups(a: { low: number; product: MarketOffer; stock: number; listedAt: number; relevance: number }, b: typeof a, sort: MarketSort, hasQuery: boolean) {
  if (sort === "price-desc") return b.low - a.low;
  if (sort === "name") return a.product.name.localeCompare(b.product.name, "en");
  if (sort === "stock") return b.stock - a.stock;
  if (sort === "newest") return b.listedAt - a.listedAt;
  if (sort === "relevance" && hasQuery) return b.relevance - a.relevance || a.low - b.low;
  return a.low - b.low;
}

export function readMarketFilters(params: URLSearchParams): MarketFilters {
  const filters = defaultMarketFilters();
  filters.q = marketQueryText(params.get("q") ?? "");
  const game = params.get("game");
  if (game) filters.game = game.slice(0, 80);
  const lane = params.get("lane");
  if (lane && LANES.has(lane as MarketLane)) filters.lane = lane as MarketLane;
  const productType = params.get("type");
  if (productType && ["Any type", "Single", "Graded", "Sealed", "Bundle"].includes(productType)) filters.productType = productType;
  const language = params.get("lang");
  if (language) filters.language = language.slice(0, 40);
  const condition = params.get("cond");
  if (condition) filters.condition = condition.slice(0, 80);
  const rarity = params.getAll("rarity").flatMap((item) => item.split("|")).map((item) => item.trim().slice(0, 80)).filter((item) => item && item !== "Any rarity").slice(0, 8);
  if (rarity.length) filters.rarity = rarity.join("|");
  const setName = params.get("set");
  if (setName) filters.setName = setName.slice(0, 120);
  filters.finish = (params.get("finish") ?? "").slice(0, 40);
  filters.edition = (params.get("edition") ?? "").slice(0, 40);
  filters.grader = (params.get("grader") ?? "").slice(0, 20);
  filters.grade = (params.get("grade") ?? "").slice(0, 10);
  filters.minPounds = (params.get("min") ?? "").slice(0, 12);
  filters.maxPounds = (params.get("max") ?? "").slice(0, 12);
  const sort = params.get("sort");
  if (sort && SORTS.has(sort as MarketSort)) filters.sort = sort as MarketSort;
  const page = Number(params.get("page") ?? "1");
  filters.page = Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1;
  const pageSize = Number(params.get("size") ?? String(DEFAULT_PAGE_SIZE));
  filters.pageSize = PAGE_SIZES.includes(pageSize as (typeof PAGE_SIZES)[number]) ? pageSize : DEFAULT_PAGE_SIZE;
  return filters;
}

export function writeMarketFilters(filters: MarketFilters, keep?: URLSearchParams) {
  const params = new URLSearchParams(keep ?? undefined);
  for (const key of ["q", "game", "lane", "type", "lang", "cond", "rarity", "set", "finish", "edition", "grader", "grade", "min", "max", "sort", "page", "size"]) params.delete(key);
  const base = defaultMarketFilters();
  if (filters.q) params.set("q", filters.q);
  if (filters.game !== base.game) params.set("game", filters.game);
  if (filters.lane !== base.lane) params.set("lane", filters.lane);
  if (filters.productType !== base.productType) params.set("type", filters.productType);
  if (filters.language !== base.language) params.set("lang", filters.language);
  if (filters.condition !== base.condition) params.set("cond", filters.condition);
  if (filters.rarity !== base.rarity) for (const item of filters.rarity.split("|")) params.append("rarity", item);
  if (filters.setName !== base.setName) params.set("set", filters.setName);
  if (filters.finish) params.set("finish", filters.finish);
  if (filters.edition) params.set("edition", filters.edition);
  if (filters.grader) params.set("grader", filters.grader);
  if (filters.grade) params.set("grade", filters.grade);
  if (filters.minPounds) params.set("min", filters.minPounds);
  if (filters.maxPounds) params.set("max", filters.maxPounds);
  if (filters.sort !== base.sort) params.set("sort", filters.sort);
  if (filters.page !== 1) params.set("page", String(filters.page));
  if (filters.pageSize !== DEFAULT_PAGE_SIZE) params.set("size", String(filters.pageSize));
  return params;
}

export function filtersAreHome(filters: MarketFilters) {
  const base = defaultMarketFilters();
  return filters.q === base.q
    && filters.game === base.game
    && filters.lane === base.lane
    && filters.productType === base.productType
    && filters.language === base.language
    && filters.condition === base.condition
    && filters.rarity === base.rarity
    && filters.setName === base.setName
    && !filters.finish && !filters.edition && !filters.grader && !filters.grade
    && !filters.minPounds && !filters.maxPounds
    && filters.page === 1;
}

export function marketPayload(filters: MarketFilters, extras?: { rails?: boolean; facets?: boolean; deferCounts?: boolean; countsOnly?: boolean }) {
  return {
    q: filters.q,
    game: filters.game === "All games" ? null : filters.game,
    lane: filters.lane,
    productType: filters.productType,
    language: filters.language === "Any language" ? null : filters.language,
    condition: filters.condition === "Any condition" ? null : filters.condition,
    rarity: rarityQueryValue(filters.game, filters.rarity),
    setName: filters.setName === "Any set" ? null : filters.setName,
    finish: filters.finish || null,
    edition: filters.edition || null,
    grader: filters.grader || null,
    grade: filters.grade || null,
    minPence: poundsToPence(filters.minPounds),
    maxPence: poundsToPence(filters.maxPounds),
    sort: filters.sort,
    page: filters.page,
    pageSize: filters.pageSize,
    rails: Boolean(extras?.rails),
    facets: Boolean(extras?.facets),
    deferCounts: Boolean(extras?.deferCounts),
    countsOnly: Boolean(extras?.countsOnly)
  };
}
