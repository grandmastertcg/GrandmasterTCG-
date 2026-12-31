import { cache } from "react";
import { isSealedListing, marketPayload, sameCatalogueLanguage, type MarketFilters, type MarketGroup } from "@/lib/market-query";
import { pageAdvanced, SUPABASE_MAX_ROWS } from "@/lib/sitemap-plan";
import { gameFromSlug, gamePath, isSportsGame, setPath, slugify } from "@/lib/seo";
import { holdCount } from "@/lib/offer-store";
import { completedSaleRecord } from "@/lib/price-history";
import { presentCatalogueCard } from "@/lib/tcgdex";
import { supabaseAdmin } from "@/lib/supabase";
import { applySellerClassification, classifyHomeRails, classifyMarketGroups, loadSellerClassification } from "@/lib/seller-classification-store";

const LISTING_COLUMNS = "id,name,game,set_name,card_number,rarity,condition,price_pence,image_url,back_image_url,stock,description,language,seller_name,seller_business,grader,grade,cert_number,postage_size,bundle_size,catalogue_id,active,created_at";

export type DirectorySet = { name: string; slug: string; href: string; count: number; lastModified: string | null };
export type DirectoryGame = { name: string; slug: string; href: string; count: number; lastModified: string | null; sets: DirectorySet[] };
export type Directory = { games: DirectoryGame[]; graded: number; sealed: number; sports: number };

export type PublicListing = {
  id: string;
  name: string;
  game: string;
  set_name: string | null;
  card_number: string | null;
  rarity: string | null;
  condition: string;
  price_pence: number;
  image_url: string | null;
  back_image_url: string | null;
  stock: number;
  description: string | null;
  language: string | null;
  seller_name: string | null;
  seller_business: boolean | null;
  seller_kind?: "private" | "business" | "unresolved" | null;
  seller_legal_name?: string | null;
  seller_address?: string | null;
  seller_contact?: string | null;
  grader: string | null;
  grade: string | null;
  cert_number: string | null;
  postage_size: string | null;
  bundle_size: number | null;
  catalogue_id: string | null;
  active: boolean;
  created_at: string | null;
  finish: string | null;
  edition: string | null;
  catalogue_slug: string | null;
  catalogue_language: string | null;
  sales: { pricePence: number; quantity: number; paidAt: string }[];
  forSale?: boolean;
  saleNote?: string;
  sellerId?: string | null;
  completed_parcels?: number;
};

type Db = ReturnType<typeof supabaseAdmin>;

function emptyDirectory(): Directory {
  return { games: [], graded: 0, sealed: 0, sports: 0 };
}

export const loadDirectory = cache(async function loadDirectory(): Promise<Directory> {
  try {
    const db = supabaseAdmin();
    return await loadDirectoryStrict();
  } catch {
    return emptyDirectory();
  }
});

function directoryFromRpc(data: unknown): Directory {
  const body = data as { games?: { game?: string; set_name?: string; listings?: number; last?: string | null; graded?: number }[]; sealed?: number; sports?: number; graded?: number };
  const games = new Map<string, DirectoryGame>();
  for (const row of body.games ?? []) {
    if (!row.game || !gameFromSlug(slugify(row.game))) continue;
    const game = games.get(row.game) ?? { name: row.game, slug: slugify(row.game), href: gamePath(row.game), count: 0, lastModified: null, sets: [] };
    const listings = row.listings ?? 0;
    game.count += listings;
    game.lastModified = later(game.lastModified, row.last ?? null);
    if (row.set_name) {
      game.sets.push({ name: row.set_name, slug: slugify(row.set_name), href: setPath(row.game, row.set_name), count: listings, lastModified: row.last ?? null });
    }
    games.set(row.game, game);
  }
  for (const game of games.values()) game.sets = uniqueSets(game.sets);
  const graded = typeof body.graded === "number" ? body.graded : (body.games ?? []).reduce((sum, row) => sum + (row.graded ?? 0), 0);
  return { games: [...games.values()].sort((a, b) => a.name.localeCompare(b.name)), graded, sealed: body.sealed ?? 0, sports: body.sports ?? 0 };
}

function directoryFromRows(rows: { game: string; set_name: string | null; created_at: string | null; grader: string | null; name: string | null; description: string | null }[]): Directory {
  const games = new Map<string, DirectoryGame>();
  let graded = 0;
  let sealed = 0;
  let sports = 0;
  for (const row of rows) {
    if (!row.game) continue;
    if (row.grader) graded += 1;
    if (isSealedListing(row)) sealed += 1;
    if (isSportsGame(row.game)) sports += 1;
    const game = games.get(row.game) ?? { name: row.game, slug: slugify(row.game), href: gamePath(row.game), count: 0, lastModified: null, sets: [] };
    game.count += 1;
    game.lastModified = later(game.lastModified, row.created_at);
    if (row.set_name) {
      const existing = game.sets.find((set) => set.name === row.set_name);
      if (existing) {
        existing.count += 1;
        existing.lastModified = later(existing.lastModified, row.created_at);
      } else {
        game.sets.push({ name: row.set_name, slug: slugify(row.set_name), href: setPath(row.game, row.set_name), count: 1, lastModified: row.created_at });
      }
    }
    games.set(row.game, game);
  }
  for (const game of games.values()) game.sets = uniqueSets(game.sets);
  return { games: [...games.values()].sort((a, b) => a.name.localeCompare(b.name)), graded, sealed, sports };
}

function uniqueSets(sets: DirectorySet[]) {
  const seen = new Set<string>();
  const unique: DirectorySet[] = [];
  for (const set of sets.sort((a, b) => a.name.localeCompare(b.name))) {
    if (seen.has(set.slug)) continue;
    seen.add(set.slug);
    unique.push(set);
  }
  return unique;
}

function later(left: string | null, right: string | null) {
  if (!left) return right;
  if (!right) return left;
  return left > right ? left : right;
}

export async function loadMarketPage(filters: MarketFilters, extras?: { rails?: boolean }) {
  let db;
  try {
    db = supabaseAdmin();
  } catch {
    return null;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let searched: Awaited<ReturnType<typeof db.rpc>> | null = null;
  try {
    searched = await db.rpc("market_search", { payload: marketPayload(filters, { rails: extras?.rails, facets: false }) }).abortSignal(controller.signal);
  } catch {
    searched = null;
  } finally {
    clearTimeout(timer);
  }
  if (!searched || searched.error) return null;
  const body = searched.data as { groups?: MarketGroup[]; totalGroups?: number; totalListings?: number; rails?: HomeRails | null } | null;
  const groups = Array.isArray(body?.groups) ? body.groups : [];
  return {
    groups: await classifyMarketGroups(groups),
    totalGroups: Number(body?.totalGroups) || 0,
    totalListings: Number(body?.totalListings) || 0,
    rails: await classifyHomeRails(body?.rails ?? null)
  };
}

type HomeRails = { recent: unknown[]; underFive: unknown[]; sealed: unknown[]; popularSets: { name: string; game: string; count: number }[] };

export const loadListing = cache(async function loadListing(id: string): Promise<PublicListing | null> {
  try {
    const db = supabaseAdmin();
    const withPause = await db.from("products").select(`${LISTING_COLUMNS},paused,seller_id,catalogue_cards(slug,language,finish,edition)`).eq("id", id).maybeSingle();
    const row = withPause.error && /paused|seller_id/.test(withPause.error.message)
      ? await db.from("products").select(`${LISTING_COLUMNS},catalogue_cards(slug,language,finish,edition)`).eq("id", id).maybeSingle()
      : withPause;
    if (row.error || !row.data || row.data.active === false) return null;
    const card = Array.isArray(row.data.catalogue_cards) ? row.data.catalogue_cards[0] : row.data.catalogue_cards;
    const sellerId = "seller_id" in row.data ? row.data.seller_id : null;
    const paused = "paused" in row.data && row.data.paused === true;
    const [away, reserved, sales] = await Promise.all([
      sellerId
        ? db.from("seller_profiles").select("vacation").eq("seller_id", sellerId).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      holdCount(id, null),
      completedSales(db, id)
    ]);
    const vacation = !away.error && away.data?.vacation === true;
    const classification = sellerId ? await loadSellerClassification(String(sellerId)) : null;
    const available = Math.max(0, row.data.stock - reserved);
    const forSale = available > 0 && !paused && !vacation;
    const reservedNote = available === 0 && reserved > 0 && !paused && !vacation;
    return {
      ...row.data,
      stock: available,
      seller_id: undefined,
      paused: undefined,
      catalogue_cards: undefined,
      finish: card?.finish ?? null,
      edition: card?.edition ?? null,
      catalogue_slug: card?.slug ?? null,
      catalogue_language: card?.language ?? null,
      forSale,
      saleNote: forSale ? "" : paused ? "The seller has paused this listing." : vacation ? "This seller is not taking new orders." : reservedNote ? "This copy is reserved." : "This listing is no longer in stock.",
      sellerId: typeof sellerId === "string" ? sellerId : null,
      seller_kind: classification?.kind ?? (row.data.seller_name ? "unresolved" : "business"),
      seller_business: classification ? classification.kind === "business" : row.data.seller_business,
      seller_legal_name: classification?.kind === "business" ? classification.legalName : null,
      seller_address: classification?.kind === "business" ? classification.address : null,
      seller_contact: classification?.kind === "business" ? classification.contact : null,
      sales,
      completed_parcels: sellerId ? await completedParcelCount(db, String(sellerId)) : 0
    } as PublicListing;
  } catch {
    return null;
  }
});

async function completedParcelCount(db: Db, sellerId: string) {
  const loaded = await db.from("shipments").select("id", { count: "exact", head: true }).eq("seller_id", sellerId).is("refunded_at", null).or("received_at.not.is.null,delivered_at.not.is.null,transfer_id.not.is.null,released_at.not.is.null");
  return loaded.error ? 0 : loaded.count ?? 0;
}

async function completedSales(db: Db, productId: string) {
  const withMode = await db.from("order_items").select("unit_price_pence,quantity,seller_id,order_id,orders!inner(status,paid_at,livemode)").eq("product_id", productId).limit(20);
  const items = withMode.error && /livemode|seller_id|order_id/.test(withMode.error.message)
    ? await db.from("order_items").select("unit_price_pence,quantity,orders!inner(status,paid_at)").eq("product_id", productId).limit(20)
    : withMode;
  if (items.error) return [];
  const orderIds = [...new Set((items.data ?? []).map((row) => ("order_id" in row ? row.order_id : null)).filter((id): id is string => Boolean(id)))];
  const refunded = new Set<string>();
  if (orderIds.length) {
    const parcels = await db.from("shipments").select("order_id,seller_id,refunded_at").in("order_id", orderIds);
    if (!parcels.error) {
      for (const parcel of parcels.data ?? []) {
        if (parcel.refunded_at) refunded.add(`${parcel.order_id}:${parcel.seller_id ?? "shop"}`);
      }
    }
  }
  return (items.data ?? []).flatMap((row) => {
    const order = Array.isArray(row.orders) ? row.orders[0] : row.orders;
    const sellerId = "seller_id" in row ? row.seller_id : null;
    const orderId = "order_id" in row ? row.order_id : "";
    const sale = completedSaleRecord({
      status: order?.status ?? null,
      paidAt: order?.paid_at ?? null,
      livemode: order && "livemode" in order && typeof order.livemode === "boolean" ? order.livemode : null,
      refunded: refunded.has(`${orderId}:${sellerId ?? "shop"}`),
      pricePence: row.unit_price_pence
    });
    if (!sale) return [];
    return [{ pricePence: sale.pricePence, quantity: row.quantity, paidAt: sale.paidAt }];
  });
}

export const loadCatalogueCard = cache(async function loadCatalogueCard(slug: string) {
  try {
    const db = supabaseAdmin();
    const withRetired = await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,release_date,slug,language").eq("slug", slug).is("retired_at", null).maybeSingle();
    const card = withRetired.error && /retired_at/.test(withRetired.error.message)
      ? await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,release_date,slug,language").eq("slug", slug).maybeSingle()
      : withRetired;
    if (card.error || !card.data) return null;
    const searched = await db.rpc("market_search", { payload: { catalogue: card.data.id, offerPage: 1, offerPageSize: 24, offerSort: "price" } });
    const body = searched.error ? null : searched.data as { offers?: PublicListing[]; totalOffers?: number; low?: number; stock?: number; sellers?: number } | null;
    const offers = await applySellerClassification(Array.isArray(body?.offers) ? body.offers : []);
    return {
      card: presentCatalogueCard(card.data),
      offers,
      sales: [] as { pricePence: number; quantity: number; paidAt: string }[],
      low: body?.totalOffers ? body.low ?? null : null,
      stock: body?.stock ?? 0,
      sellers: body?.sellers ?? 0,
      totalOffers: body?.totalOffers ?? offers.length
    };
  } catch {
    return null;
  }
});

type Page<T> = { data: T[] | null; error: { message: string } | null };

async function readPages<T extends { id: string }>(expected: number, fetchPage: (after: string | null) => PromiseLike<Page<T>>) {
  const rows: T[] = [];
  let after: string | null = null;
  while (rows.length < expected) {
    const page = await fetchPage(after);
    if (page.error) throw new Error(page.error.message);
    const data = page.data ?? [];
    const step = pageAdvanced(data.length, rows.length, expected);
    if (step === "invalid" || step === "short") {
      throw new Error(`Read ${rows.length + data.length} rows but the count is ${expected}. Requests use ${SUPABASE_MAX_ROWS} rows, which must not exceed Supabase Max Rows.`);
    }
    if (data.length === 0) break;
    const last = data[data.length - 1]?.id;
    if (!last || last === after) throw new Error("The result page did not advance.");
    rows.push(...data);
    after = last;
    if (step === "done") break;
  }
  if (rows.length !== expected) throw new Error(`Read ${rows.length} rows but the count is ${expected}.`);
  return rows;
}

type StockQuery = {
  eq: (column: string, value: unknown) => StockQuery;
  gt: (column: string, value: unknown) => StockQuery;
  not: (column: string, op: string, value: string) => StockQuery;
};

async function buyableRows(db: Db) {
  const away = await db.from("seller_profiles").select("seller_id").eq("vacation", true);
  const hidden = away.error ? [] : (away.data ?? []).map((row) => row.seller_id);
  const probe = await db.from("products").select("id", { count: "exact", head: true }).eq("active", true).eq("paused", false).gt("stock", 0);
  const usePaused = !(probe.error && /paused/.test(probe.error.message));
  function filter<T>(query: T) {
    let next = (query as unknown as StockQuery).eq("active", true).gt("stock", 0);
    if (usePaused) next = next.eq("paused", false);
    if (hidden.length) next = next.not("seller_id", "in", `(${hidden.join(",")})`);
    return next as T;
  }
  return {
    filter,
    count(columns: string) {
      return filter(db.from("products").select(columns, { count: "exact", head: true }));
    }
  };
}

export async function loadDirectoryStrict() {
  const db = supabaseAdmin();
  const grouped = await db.rpc("market_directories");
  if (!grouped.error && grouped.data) return directoryFromRpc(grouped.data);
  const stock = await buyableRows(db);
  const counted = await stock.count("id,game,set_name,created_at,grader,name,description");
  if (counted.error) throw new Error(counted.error.message);
  const rows = await readPages(counted.count ?? 0, (after) => {
    const query = stock.filter(db.from("products").select("id,game,set_name,created_at,grader,name,description")).order("id", { ascending: true }).limit(SUPABASE_MAX_ROWS);
    return after ? query.gt("id", after) : query;
  });
  return directoryFromRows(rows);
}

export type SitemapCard = { id: string; slug: string; created_at: string | null };
export type SitemapListing = { id: string; created_at: string | null; indexable: boolean };

export async function readCatalogueCards(): Promise<SitemapCard[]> {
  const db = supabaseAdmin();
  const withRetired = await db.from("catalogue_cards").select("id", { count: "exact", head: true }).is("retired_at", null).not("slug", "is", null);
  const counted = withRetired.error && /retired_at/.test(withRetired.error.message)
    ? await db.from("catalogue_cards").select("id", { count: "exact", head: true }).not("slug", "is", null)
    : withRetired;
  if (counted.error) throw new Error(counted.error.message);
  const useRetired = !(withRetired.error && /retired_at/.test(withRetired.error.message));
  const rows = await readPages(counted.count ?? 0, (after) => {
    let query = db.from("catalogue_cards").select("id,slug,created_at").not("slug", "is", null).order("id", { ascending: true }).limit(SUPABASE_MAX_ROWS);
    if (useRetired) query = query.is("retired_at", null);
    return after ? query.gt("id", after) : query;
  });
  const cards = rows.flatMap((row) => typeof row.slug === "string" && row.slug ? [{ id: row.id, slug: row.slug, created_at: row.created_at }] : []);
  if (cards.length !== rows.length) throw new Error("A catalogue card is missing its public address.");
  return cards;
}

export async function readSitemapListings(): Promise<SitemapListing[]> {
  const db = supabaseAdmin();
  const stock = await buyableRows(db);
  const counted = await stock.count("id,created_at,language,catalogue_cards(slug,language)");
  if (counted.error) throw new Error(counted.error.message);
  const rows = await readPages(counted.count ?? 0, (after) => {
    const query = stock.filter(db.from("products").select("id,created_at,language,catalogue_cards(slug,language)")).order("id", { ascending: true }).limit(SUPABASE_MAX_ROWS);
    return after ? query.gt("id", after) : query;
  });
  return rows.map((row) => {
    const card = Array.isArray(row.catalogue_cards) ? row.catalogue_cards[0] : row.catalogue_cards;
    const grouped = Boolean(card?.slug) && sameCatalogueLanguage(card?.language, row.language);
    return { id: row.id, created_at: row.created_at, indexable: !grouped };
  });
}

