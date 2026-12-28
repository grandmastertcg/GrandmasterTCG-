import { NextRequest, NextResponse } from "next/server";
import { SALE_CONDITIONS, SALE_GAMES, languagesFor } from "@/lib/catalog";
import { authorisedScanImage } from "@/lib/card-scan";
import { explicitLanguage } from "@/lib/catalogue";
import {
  COLLECTION_MARKET_VALUATION_READY,
  COLLECTION_PAGE_SIZE,
  COLLECTION_REMOVE_PHRASE,
  COLLECTION_ROW_CAP,
  collectionCsv,
  collectionHasRoom,
  completionCoverage,
  confirmedImport,
  dashboardFrom,
  duplicateGroups,
  importPlan,
  offerMatchesPrinting,
  parseCollectionCsv,
  planAlerts,
  printingKey,
  setProgress,
  valueFromSales,
  type CataloguePrinting,
  type CollectionCard,
  type CompletedSale,
  type ImportRow,
  type OfferIdentity
} from "@/lib/collection";
import { marketPayload, sameCatalogueLanguage } from "@/lib/market-query";
import { savedSearchFilters } from "@/lib/saved-searches";
import { saleFacts } from "@/lib/price-history";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { catalogueDatabaseBytes } from "@/lib/catalogue-lock";
import { marketplaceQuery } from "@/lib/search-text";
import { supabaseAdmin } from "@/lib/supabase";
import { displayableImage } from "@/lib/tcgdex";

export const dynamic = "force-dynamic";

const ITEM_COLUMNS = "id,owner_id,catalogue_id,catalogue_verified,game,name,set_name,card_number,language,edition,finish,rarity,condition,grader,grade,quantity,purchase_pence,purchase_date,notes,intent,listing_id,linked_quantity,created_at";

function notReady(message: string) {
  return /collection_items|collection_goals|wishlist_items|collection_alerts|collection_settings/.test(message);
}

function privateJson(body: unknown, init: number | { status?: number } = 200) {
  const status = typeof init === "number" ? init : init.status ?? 200;
  const response = NextResponse.json(body, { status });
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function denied() {
  return privateJson({ error: "Please sign in." }, 401);
}

function readyError(error: { message: string }) {
  if (notReady(error.message)) return privateJson({ error: "Collection storage is not ready yet.", ready: false }, 503);
  return privateJson({ error: "The collection could not be loaded." }, 500);
}

function asCard(row: Record<string, unknown>): CollectionCard {
  return {
    id: String(row.id),
    catalogueId: row.catalogue_id ? String(row.catalogue_id) : null,
    catalogueVerified: row.catalogue_verified === true,
    game: String(row.game ?? ""),
    name: String(row.name ?? ""),
    setName: String(row.set_name ?? ""),
    cardNumber: String(row.card_number ?? ""),
    language: String(row.language ?? ""),
    edition: String(row.edition ?? ""),
    finish: String(row.finish ?? ""),
    rarity: String(row.rarity ?? ""),
    condition: String(row.condition ?? ""),
    grader: row.grader ? String(row.grader) : null,
    grade: row.grade ? String(row.grade) : null,
    quantity: Number(row.quantity),
    purchasePence: row.purchase_pence == null ? null : Number(row.purchase_pence),
    purchaseDate: row.purchase_date ? String(row.purchase_date).slice(0, 10) : null,
    notes: String(row.notes ?? ""),
    intent: row.intent === "sell" ? "sell" : "keep",
    listingId: row.listing_id ? String(row.listing_id) : null,
    linkedQuantity: Number(row.linked_quantity ?? 0),
    createdAt: String(row.created_at ?? "")
  };
}

function text(value: unknown, maximum: number) {
  return String(value ?? "").trim().slice(0, maximum);
}

function uuid(value: unknown) {
  const id = String(value ?? "");
  return /^[0-9a-f-]{36}$/i.test(id) ? id : "";
}

async function ownedCount(ownerId: string) {
  const { count, error } = await supabaseAdmin().from("collection_items").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).gt("quantity", 0);
  if (error) throw error;
  return count ?? 0;
}

async function loadAll(ownerId: string) {
  const cards: CollectionCard[] = [];
  for (let page = 0; page < 20; page += 1) {
    const { data, error } = await supabaseAdmin().from("collection_items").select(ITEM_COLUMNS).eq("owner_id", ownerId).gt("quantity", 0).order("created_at", { ascending: false }).range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    cards.push(...(data ?? []).map((row) => asCard(row)));
    if ((data ?? []).length < 1000) break;
  }
  return cards;
}

async function catalogueIdentity(catalogueId: string) {
  const loaded = await supabaseAdmin().from("catalogue_cards").select("id,game,name,set_name,card_number,language,edition,finish,rarity,product_type").eq("id", catalogueId).maybeSingle();
  if (loaded.error && /language|edition|finish|product_type/.test(loaded.error.message)) return { error: "That catalogue printing could not be verified." };
  if (loaded.error) return { error: /catalogue_cards/.test(loaded.error.message) ? "The catalogue is not available." : "That catalogue printing could not be verified." };
  const row = loaded.data;
  if (!row) return { error: "That catalogue printing was not found. Enter the card yourself." };
  const language = explicitLanguage(row.game, row.language);
  if (!language || !SALE_GAMES.includes(row.game as (typeof SALE_GAMES)[number])) return { error: "That catalogue printing has no verified language, so it was not attached." };
  return {
    card: {
      catalogue_id: row.id,
      catalogue_verified: true,
      game: row.game,
      name: row.name,
      set_name: row.set_name,
      card_number: row.card_number,
      language,
      edition: row.edition ?? "",
      finish: row.finish ?? "",
      rarity: row.rarity ?? ""
    }
  };
}

function manualIdentity(body: Record<string, unknown>) {
  const game = text(body.game, 80);
  const name = text(body.name, 120);
  const setName = text(body.setName ?? body.set_name, 120);
  if (!SALE_GAMES.includes(game as (typeof SALE_GAMES)[number]) || !name || !setName) return { error: "Enter the game, card name and set." };
  const options = languagesFor(game);
  const language = text(body.language, 40);
  if (!language) return { error: "Choose a language. The collection does not guess one." };
  if (options.length > 0 && !options.includes(language)) return { error: `Choose a language for ${game}.` };
  return {
    card: {
      catalogue_id: null,
      catalogue_verified: false,
      game,
      name,
      set_name: setName,
      card_number: text(body.cardNumber ?? body.card_number, 40),
      language,
      edition: text(body.edition, 40),
      finish: text(body.finish, 40)
    }
  };
}

function copyDetails(body: Record<string, unknown>) {
  const quantity = Number(body.quantity);
  const purchase = body.purchasePence == null || body.purchasePence === "" ? null : Number(body.purchasePence);
  const date = text(body.purchaseDate, 10);
  const condition = text(body.condition, 80);
  const graded = body.graded === true || Boolean(text(body.grader, 40) || text(body.grade, 20));
  const grader = graded ? text(body.grader, 40) : "";
  const grade = graded ? text(body.grade, 20) : "";
  if (!condition) return { error: "Choose a condition. The collection does not assume Near Mint." };
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) return { error: "Quantity must be a whole number from 1 to 9999." };
  if (purchase != null && (!Number.isInteger(purchase) || purchase < 0 || purchase > 100000000)) return { error: "Enter the purchase price in pounds and pence, or leave it blank." };
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Purchase date must be YYYY-MM-DD." };
  if (graded && (!grader || !grade)) return { error: "Enter the grading company and the grade." };
  return {
    details: {
      condition,
      grader: grader || null,
      grade: grade || null,
      quantity,
      purchase_pence: purchase,
      purchase_date: date || null,
      notes: text(body.notes, 500),
      rarity: text(body.rarity, 80)
    }
  };
}

function authorisedImage(url: unknown) {
  return authorisedScanImage(displayableImage(typeof url === "string" ? url : null));
}

async function withImages(cards: CollectionCard[]) {
  const ids = [...new Set(cards.flatMap((card) => card.catalogueId ? [card.catalogueId] : []))];
  const pictures = new Map<string, string | null>();
  if (ids.length) {
    const loaded = await supabaseAdmin().from("catalogue_cards").select("id,image_url").in("id", ids);
    for (const row of loaded.data ?? []) pictures.set(String(row.id), authorisedImage(row.image_url));
  }
  return cards.map((card) => ({ ...card, imageUrl: card.catalogueId ? pictures.get(card.catalogueId) ?? null : null }));
}

export async function GET(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return denied();
    const limited = await enforceRateLimit(request, "collection-read", user.id);
    if (limited) return limited;
    const view = request.nextUrl.searchParams.get("view") ?? "items";
    if (view === "items") return items(request, user.id);
    if (view === "dashboard") return dashboard(user.id);
    if (view === "goals") return goals(user.id);
    if (view === "missing") return missing(request, user.id);
    if (view === "wishlist") return wishlist(user.id);
    if (view === "alerts") return alerts(user.id);
    if (view === "duplicates") return duplicates(user.id);
    if (view === "value") return value(request, user.id);
    if (view === "catalogue") return catalogue(request);
    if (view === "export") return exportCsv(user.id);
    return privateJson({ error: "That collection view is not available." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (notReady(message)) return privateJson({ error: "Collection storage is not ready yet.", ready: false }, { status: 503 });
    return privateJson({ error: "The collection could not be loaded." }, { status: 500 });
  }
}

async function items(request: NextRequest, ownerId: string) {
  const page = Math.max(1, Number(request.nextUrl.searchParams.get("page")) || 1);
  const sort = request.nextUrl.searchParams.get("sort") ?? "added";
  const column = sort === "name" ? "name" : sort === "set" ? "set_name" : sort === "quantity" ? "quantity" : sort === "price" ? "purchase_pence" : "created_at";
  let query = supabaseAdmin().from("collection_items").select(ITEM_COLUMNS, { count: "exact" }).eq("owner_id", ownerId).gt("quantity", 0);
  const game = text(request.nextUrl.searchParams.get("game"), 80);
  const language = text(request.nextUrl.searchParams.get("language"), 40);
  const condition = text(request.nextUrl.searchParams.get("condition"), 80);
  const finish = text(request.nextUrl.searchParams.get("finish"), 40);
  const edition = text(request.nextUrl.searchParams.get("edition"), 40);
  const setName = text(request.nextUrl.searchParams.get("set"), 80);
  const rarity = text(request.nextUrl.searchParams.get("rarity"), 80);
  const graded = text(request.nextUrl.searchParams.get("graded"), 8);
  const q = marketplaceQuery(request.nextUrl.searchParams.get("q") ?? "");
  if (game) query = query.eq("game", game);
  if (language) query = query.eq("language", language);
  if (condition) query = query.eq("condition", condition);
  if (finish) query = query.eq("finish", finish);
  if (edition) query = query.eq("edition", edition);
  if (setName) query = query.ilike("set_name", `%${setName}%`);
  if (rarity) query = query.eq("rarity", rarity);
  if (graded === "yes") query = query.not("grader", "is", null);
  if (graded === "no") query = query.is("grader", null);
  if (q) query = query.or(`name.ilike.%${q}%,set_name.ilike.%${q}%,card_number.ilike.%${q}%`);
  const loaded = await query.order(column, { ascending: sort === "name" || sort === "set" }).range((page - 1) * COLLECTION_PAGE_SIZE, page * COLLECTION_PAGE_SIZE - 1);
  if (loaded.error) return readyError(loaded.error);
  const cards = await withImages(await reconcile(loaded.data ?? [], ownerId));
  return privateJson({ cards, page, total: loaded.count ?? cards.length, pageSize: COLLECTION_PAGE_SIZE });
}

async function reconcile(rows: Record<string, unknown>[], ownerId: string) {
  const linked = rows.filter((row) => row.listing_id);
  const ids = linked.map((row) => String(row.listing_id));
  const listings = ids.length
    ? await supabaseAdmin().from("products").select("id,stock,seller_id").in("id", ids).eq("seller_id", ownerId)
    : { data: [], error: null };
  if (listings.error) return rows.map((row) => asCard(row));
  const stock = new Map((listings.data ?? []).map((row) => [row.id, Number(row.stock)]));
  const cards: CollectionCard[] = [];
  for (const row of rows) {
    const card = asCard(row);
    if (!card.listingId) {
      cards.push(card);
      continue;
    }
    const left = stock.get(card.listingId);
    const next = left == null ? 0 : Math.min(card.linkedQuantity, left);
    const listingId = left == null ? null : card.listingId;
    if (next !== card.linkedQuantity || listingId !== card.listingId) {
      await supabaseAdmin().from("collection_items").update({ listing_id: listingId, linked_quantity: next, updated_at: new Date().toISOString() }).eq("id", card.id).eq("owner_id", ownerId);
      card.linkedQuantity = next;
      card.listingId = listingId;
    }
    cards.push(card);
  }
  return cards;
}

async function dashboard(ownerId: string) {
  const cards = await loadAll(ownerId);
  const stats = dashboardFrom(cards);
  return privateJson({ ...stats, recent: stats.recent, marketValuationReady: COLLECTION_MARKET_VALUATION_READY });
}

async function goals(ownerId: string) {
  const loaded = await supabaseAdmin().from("collection_goals").select("game,set_name,language,edition,finish,mode,created_at").eq("owner_id", ownerId).order("created_at", { ascending: false });
  if (loaded.error) return readyError(loaded.error);
  return privateJson({ goals: loaded.data ?? [] });
}

async function missing(request: NextRequest, ownerId: string) {
  const game = text(request.nextUrl.searchParams.get("game"), 80);
  const setName = text(request.nextUrl.searchParams.get("set"), 120);
  const language = text(request.nextUrl.searchParams.get("language"), 40);
  const edition = text(request.nextUrl.searchParams.get("edition"), 40);
  const finish = text(request.nextUrl.searchParams.get("finish"), 40);
  const mode = request.nextUrl.searchParams.get("mode") === "master" ? "master" : "standard";
  const minimum = text(request.nextUrl.searchParams.get("minimumCondition"), 40);
  if (minimum && !(SALE_CONDITIONS as readonly string[]).includes(minimum)) return privateJson({ error: "Choose a minimum condition." }, { status: 400 });
  if (mode === "master" && finish) return privateJson({ error: "A master set covers every finish. Leave the finish blank, or choose standard completion for one finish." }, { status: 400 });
  const goal = await supabaseAdmin().from("collection_goals").select("game").eq("owner_id", ownerId).eq("game", game).eq("set_name", setName).eq("language", language).eq("edition", edition).eq("finish", finish).eq("mode", mode).maybeSingle();
  if (goal.error) return readyError(goal.error);
  if (!goal.data) return privateJson({ error: "Choose one of your set goals first." }, { status: 404 });
  const cards = (await loadAll(ownerId)).filter((card) => card.game === game && card.setName === setName && card.language === language && card.edition === edition && (!finish || card.finish === finish));
  const catalogue = await catalogueSlots(game, setName, language, edition, finish);
  const coverageNote = completionCoverage(catalogue.cards, { language, edition });
  if (coverageNote) {
    return privateJson({ progress: { coverage: "incomplete", percent: null, ownedSlots: cards.length, catalogueSlots: catalogue.cards.length, missing: [], reason: coverageNote }, offers: [] });
  }
  const progress = setProgress(cards, catalogue.cards, mode);
  if (progress.coverage !== "catalogue" || catalogue.truncated) {
    return privateJson({
      progress: { ...progress, coverage: "incomplete", percent: null, reason: catalogue.truncated ? "The catalogue result for this set is larger than the shop loaded, so a completion percentage is not shown." : progress.reason },
      offers: []
    });
  }
  const offers = [];
  for (const slot of progress.missing.slice(0, 40)) {
    const [number, slotLanguage, slotEdition, slotFinish] = slot.split("|");
    const slotCards = catalogue.cards.filter((card) => card.cardNumber.toLowerCase() === number && card.language.toLowerCase() === slotLanguage && card.edition.toLowerCase() === slotEdition && (mode === "standard" || card.finish.toLowerCase() === (slotFinish ?? "")));
    const sample = slotCards[0];
    if (!sample) continue;
    const found = await findOffers({
      catalogueId: sample.id,
      catalogueVerified: true,
      game,
      setName,
      cardNumber: sample.cardNumber,
      language: sample.language,
      edition: sample.edition,
      finish: mode === "master" ? sample.finish : "",
      condition: ""
    }, { minimumCondition: minimum, language, edition, finish: mode === "master" ? sample.finish : finish, catalogueIds: slotCards.map((card) => card.id) }, ownerId);
    offers.push({ slot, name: sample.cardNumber, cardNumber: sample.cardNumber, language: sample.language, edition: sample.edition, finish: sample.finish, sellers: found });
  }
  return privateJson({ progress, offers });
}

async function catalogueSlots(game: string, setName: string, language: string, edition: string, finish: string) {
  let query = supabaseAdmin().from("catalogue_cards").select("id,card_number,language,edition,finish,product_type", { count: "exact" }).eq("game", game).eq("set_name", setName).limit(5000);
  if (language) query = query.eq("language", language);
  if (edition) query = query.eq("edition", edition);
  if (finish) query = query.eq("finish", finish);
  const loaded = await query;
  if (loaded.error) return { cards: [] as CataloguePrinting[], truncated: false };
  const cards = (loaded.data ?? []).map((row) => ({
    id: String(row.id),
    cardNumber: String(row.card_number ?? ""),
    language: String(row.language ?? ""),
    edition: String(row.edition ?? ""),
    finish: String(row.finish ?? ""),
    productType: String(row.product_type ?? "")
  }));
  return { cards, truncated: (loaded.count ?? cards.length) > cards.length };
}

async function findOffers(wanted: OfferIdentity, filters: { minimumCondition?: string | null; condition?: string | null; language?: string | null; edition?: string | null; finish?: string | null; catalogueIds?: string[] }, ownerId: string) {
  let query = supabaseAdmin().from("products").select("id,name,price_pence,stock,seller_id,seller_name,condition,language,game,set_name,card_number,catalogue_id,active,paused,catalogue_cards(language,finish,edition)").eq("active", true).gt("stock", 0).limit(24);
  query = query.eq("paused", false);
  const catalogueIds = filters.catalogueIds?.length ? filters.catalogueIds : wanted.catalogueVerified && wanted.catalogueId ? [wanted.catalogueId] : [];
  if (catalogueIds.length) query = query.in("catalogue_id", catalogueIds);
  else query = query.eq("game", wanted.game).eq("set_name", wanted.setName).eq("card_number", wanted.cardNumber).eq("language", wanted.language);
  const loaded = await query;
  if (loaded.error) return [];
  const rows = loaded.data ?? [];
  const sellerIds = [...new Set(rows.flatMap((row) => row.seller_id ? [String(row.seller_id)] : []))];
  const away = sellerIds.length
    ? await supabaseAdmin().from("seller_profiles").select("seller_id").in("seller_id", sellerIds).eq("vacation", true)
    : { data: [], error: null };
  if (away.error && !/seller_profiles|vacation/.test(away.error.message)) return [];
  const awayIds = new Set((away.data ?? []).map((row) => row.seller_id));
  return rows.flatMap((row) => {
    const catalogue = Array.isArray(row.catalogue_cards) ? row.catalogue_cards[0] : row.catalogue_cards;
    const offer: OfferIdentity = {
      catalogueId: row.catalogue_id ? String(row.catalogue_id) : null,
      catalogueVerified: Boolean(row.catalogue_id && sameCatalogueLanguage(catalogue?.language, row.language)),
      game: String(row.game ?? ""),
      setName: String(row.set_name ?? ""),
      cardNumber: String(row.card_number ?? ""),
      language: String(row.language ?? ""),
      edition: String(catalogue?.edition ?? ""),
      finish: String(catalogue?.finish ?? ""),
      condition: String(row.condition ?? "")
    };
    if (row.seller_id && (row.seller_id === ownerId || awayIds.has(row.seller_id))) return [];
    if (!offerMatchesPrinting(wanted, offer, filters)) return [];
    return [{
      productId: row.id,
      sellerName: row.seller_name || "GrandmasterTCG",
      pricePence: row.price_pence,
      stock: row.stock,
      condition: row.condition,
      language: row.language,
      edition: offer.edition,
      finish: offer.finish
    }];
  }).slice(0, 8);
}

async function wishlist(ownerId: string) {
  const loaded = await supabaseAdmin().from("wishlist_items").select("id,catalogue_id,catalogue_verified,game,name,set_name,card_number,language,edition,finish,rarity,condition,quantity,target_pence,created_at").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(200);
  if (loaded.error) return readyError(loaded.error);
  const items = [];
  for (const row of loaded.data ?? []) {
    const sellers = await findOffers({
      catalogueId: row.catalogue_id,
      catalogueVerified: row.catalogue_verified === true,
      game: row.game,
      setName: row.set_name,
      cardNumber: row.card_number,
      language: row.language,
      edition: row.edition,
      finish: row.finish,
      condition: row.condition
    }, { condition: row.condition }, ownerId);
    items.push({ ...row, sellers });
  }
  return privateJson({ items });
}

async function alerts(ownerId: string) {
  const settings = await supabaseAdmin().from("collection_settings").select("alerts_enabled,email_opt_in,search_alerts,restock_alerts").eq("owner_id", ownerId).maybeSingle();
  const fallback = settings.error && /search_alerts|restock_alerts/.test(settings.error.message)
    ? await supabaseAdmin().from("collection_settings").select("alerts_enabled,email_opt_in").eq("owner_id", ownerId).maybeSingle()
    : settings;
  if (fallback.error) return readyError(fallback.error);
  const prefs = (fallback.data ?? {}) as { alerts_enabled?: boolean | null; email_opt_in?: boolean | null; search_alerts?: boolean | null; restock_alerts?: boolean | null };
  const enabled = prefs.alerts_enabled !== false;
  const existing = await supabaseAdmin().from("collection_alerts").select("kind,subject_key").eq("owner_id", ownerId).limit(500);
  if (existing.error) return readyError(existing.error);
  if (enabled) await refreshAlerts(ownerId, (existing.data ?? []).map((row) => `${row.kind}:${row.subject_key}`), {
    searchAlerts: prefs.search_alerts !== false,
    restockAlerts: prefs.restock_alerts !== false
  });
  const loaded = await supabaseAdmin().from("collection_alerts").select("id,kind,title,body,created_at,read_at").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(50);
  if (loaded.error) return readyError(loaded.error);
  return privateJson({
    alerts: loaded.data ?? [],
    settings: {
      alertsEnabled: enabled,
      emailOptIn: prefs.email_opt_in === true,
      searchAlerts: prefs.search_alerts !== false,
      restockAlerts: prefs.restock_alerts !== false
    },
    emailDelivery: "off",
    emailNote: "Collection email is not sent. The shop has no collection mail sender, so the email choice is only stored."
  });
}

async function refreshAlerts(ownerId: string, existingKeys: string[], prefs: { searchAlerts: boolean; restockAlerts: boolean } = { searchAlerts: true, restockAlerts: true }) {
  const wanted = await supabaseAdmin().from("wishlist_items").select("id,name,target_pence,catalogue_id,catalogue_verified,game,set_name,card_number,language,edition,finish,condition,last_stock").eq("owner_id", ownerId).limit(40);
  const wantedRows = wanted.error && /last_stock/.test(wanted.error.message)
    ? await supabaseAdmin().from("wishlist_items").select("id,name,target_pence,catalogue_id,catalogue_verified,game,set_name,card_number,language,edition,finish,condition").eq("owner_id", ownerId).limit(40)
    : wanted;
  if (wantedRows.error) return;
  const wishlistOffers = [];
  const restocked: { id: string; name: string }[] = [];
  for (const row of wantedRows.data ?? []) {
    const offers = await findOffers({
      catalogueId: row.catalogue_id,
      catalogueVerified: row.catalogue_verified === true,
      game: row.game,
      setName: row.set_name,
      cardNumber: row.card_number,
      language: row.language,
      edition: row.edition,
      finish: row.finish,
      condition: row.condition
    }, {}, ownerId);
    const stock = offers.reduce((sum, offer) => sum + offer.stock, 0);
    wishlistOffers.push({ id: row.id, name: row.name, targetPence: row.target_pence, offers: offers.map((offer) => ({ pricePence: offer.pricePence })) });
    if ("last_stock" in row && row.last_stock === 0 && stock > 0) restocked.push({ id: row.id, name: row.name });
    if ("last_stock" in row) await supabaseAdmin().from("wishlist_items").update({ last_stock: stock }).eq("id", row.id).eq("owner_id", ownerId);
  }
  const searches: { id: string; label: string; matches: number }[] = [];
  if (prefs.searchAlerts) {
    const saved = await supabaseAdmin().from("saved_searches").select("id,label,filters,notify_enabled,last_match_count").eq("owner_id", ownerId).eq("notify_enabled", true).limit(8);
    if (!saved.error) {
      for (const row of saved.data ?? []) {
        const searched = await supabaseAdmin().rpc("market_search", { payload: marketPayload(savedSearchFilters(row.filters)) });
        const matches = searched.error ? 0 : Number((searched.data as { totalListings?: number } | null)?.totalListings) || 0;
        if ((row.last_match_count ?? 0) === 0 && matches > 0) searches.push({ id: row.id, label: row.label, matches });
        await supabaseAdmin().from("saved_searches").update({ last_match_count: matches }).eq("id", row.id).eq("owner_id", ownerId);
      }
    }
  }
  const owned = await loadAll(ownerId);
  const goalRows = await supabaseAdmin().from("collection_goals").select("game,set_name,language,edition,finish,mode").eq("owner_id", ownerId).limit(3);
  const missingOffers: { key: string; name: string; offers: { pricePence: number }[] }[] = [];
  for (const goal of goalRows.data ?? []) {
    if (goal.mode === "master" && goal.finish) continue;
    const cards = owned.filter((card) => card.game === goal.game && card.setName === goal.set_name && card.language === goal.language && card.edition === goal.edition && (!goal.finish || card.finish === goal.finish));
    const catalogue = await catalogueSlots(goal.game, goal.set_name, goal.language, goal.edition, goal.finish);
    if (completionCoverage(catalogue.cards, { language: goal.language, edition: goal.edition })) continue;
    const progress = setProgress(cards, catalogue.cards, goal.mode === "master" ? "master" : "standard");
    if (progress.coverage !== "catalogue" || catalogue.truncated) continue;
    for (const slot of progress.missing.slice(0, 5)) {
      const [number, slotLanguage, slotEdition, slotFinish] = slot.split("|");
      const slotCards = catalogue.cards.filter((card) => card.cardNumber.toLowerCase() === number && card.language.toLowerCase() === slotLanguage && card.edition.toLowerCase() === slotEdition && (goal.mode === "standard" || card.finish.toLowerCase() === (slotFinish ?? "")));
      const sample = slotCards[0];
      if (!sample) continue;
      const offers = await findOffers({
        catalogueId: sample.id,
        catalogueVerified: true,
        game: goal.game,
        setName: goal.set_name,
        cardNumber: sample.cardNumber,
        language: sample.language,
        edition: sample.edition,
        finish: goal.mode === "master" ? sample.finish : "",
        condition: ""
      }, { language: goal.language, edition: goal.edition, finish: goal.mode === "master" ? sample.finish : goal.finish, catalogueIds: slotCards.map((card) => card.id) }, ownerId);
      if (offers.length) missingOffers.push({ key: `${goal.game}|${goal.set_name}|${slot}`, name: `${sample.cardNumber} ${goal.set_name}`, offers: offers.map((offer) => ({ pricePence: offer.pricePence })) });
    }
  }
  const drafts = planAlerts({ enabled: true, existingKeys, wishlist: wishlistOffers, missing: missingOffers, searches, restocked, searchAlerts: prefs.searchAlerts, restockAlerts: prefs.restockAlerts });
  if (drafts.length === 0) return;
  await supabaseAdmin().from("collection_alerts").upsert(drafts.map((draft) => ({
    owner_id: ownerId,
    kind: draft.kind,
    subject_key: draft.subjectKey,
    title: draft.title,
    body: draft.body
  })), { onConflict: "owner_id,kind,subject_key", ignoreDuplicates: true });
}

async function duplicates(ownerId: string) {
  const groups = duplicateGroups(await loadAll(ownerId)).slice(0, 100);
  return privateJson({ groups });
}

async function value(request: NextRequest, ownerId: string) {
  const id = uuid(request.nextUrl.searchParams.get("id"));
  const loaded = await supabaseAdmin().from("collection_items").select(ITEM_COLUMNS).eq("owner_id", ownerId).eq("id", id).maybeSingle();
  if (loaded.error) return readyError(loaded.error);
  if (!loaded.data) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  const card = asCard(loaded.data);
  if (!COLLECTION_MARKET_VALUATION_READY) {
    return privateJson({ valuation: { available: false, ready: false, label: "Market valuation stays hidden until an approved pricing provider is connected.", sales: 0, valuedOn: null, medianPence: null } });
  }
  if (!card.catalogueVerified || !card.catalogueId) return privateJson({ valuation: { available: false, label: "Valuation unavailable", sales: 0, valuedOn: null, medianPence: null } });
  const facts = saleFacts(card);
  const sales = await completedSales(card);
  return privateJson({ valuation: valueFromSales(sales, { catalogueId: card.catalogueId, condition: facts.condition, language: facts.language, grade: facts.grade }) });
}

async function completedSales(card: CollectionCard): Promise<CompletedSale[]> {
  if (!card.catalogueId) return [];
  const items = await supabaseAdmin().from("order_items").select("order_id,unit_price_pence,seller_id,sale_catalogue_id,sale_condition,sale_language,sale_grade").eq("sale_catalogue_id", card.catalogueId).limit(300);
  if (items.error || !items.data?.length) return [];
  const usable = items.data.filter((row) => row.sale_catalogue_id && row.sale_condition && row.sale_language && row.sale_grade);
  if (usable.length === 0) return [];
  const orderIds = [...new Set(usable.map((row) => row.order_id))];
  const shipments = await supabaseAdmin().from("shipments").select("order_id,seller_id,delivered_at,refunded_at").in("order_id", orderIds).not("delivered_at", "is", null).is("refunded_at", null).limit(300);
  if (shipments.error || !shipments.data?.length) return [];
  const delivered = new Set(shipments.data.map((row) => `${row.order_id}:${row.seller_id ?? ""}`));
  return usable.flatMap((row) => {
    if (!delivered.has(`${row.order_id}:${row.seller_id ?? ""}`)) return [];
    return [{
      unitPricePence: row.unit_price_pence,
      soldOn: String(shipments.data?.find((shipment) => shipment.order_id === row.order_id)?.delivered_at ?? "").slice(0, 10),
      catalogueId: String(row.sale_catalogue_id),
      condition: String(row.sale_condition),
      language: String(row.sale_language),
      grade: String(row.sale_grade)
    }];
  });
}

async function roomFor(rows: number) {
  if (rows < 1) return true;
  try {
    return collectionHasRoom(await catalogueDatabaseBytes(), rows);
  } catch {
    return rows <= 1;
  }
}

async function catalogue(request: NextRequest) {
  const q = marketplaceQuery(request.nextUrl.searchParams.get("q") ?? "");
  if (q.length < 2) return privateJson({ cards: [] });
  const loaded = await supabaseAdmin().from("catalogue_cards").select("id,game,name,set_name,card_number,language,edition,finish,rarity,image_url").is("retired_at", null).or(`name.ilike.%${q}%,set_name.ilike.%${q}%,card_number.ilike.%${q}%`).order("name").limit(12);
  if (loaded.error) return privateJson({ cards: [] });
  return privateJson({
    cards: (loaded.data ?? []).map((row) => ({
      id: row.id,
      game: row.game,
      name: row.name,
      set_name: row.set_name,
      card_number: row.card_number,
      language: row.language,
      edition: row.edition,
      finish: row.finish,
      rarity: row.rarity,
      imageUrl: authorisedImage(row.image_url)
    }))
  });
}

async function exportCsv(ownerId: string) {
  const csv = collectionCsv(await loadAll(ownerId));
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"my-collection.csv\"",
      "X-Robots-Tag": "noindex"
    }
  });
}

export async function POST(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return denied();
    const body = await request.json();
    const action = String(body.action ?? "");
    const writing = action === "import-preview" || action === "import-commit" ? "collection-import" : "collection-write";
    const limited = await enforceRateLimit(request, writing, user.id);
    if (limited) return limited;
    if (action === "create") return createItem(body, user.id);
    if (action === "update") return updateItem(body, user.id);
    if (action === "delete") return deleteItem(body, user.id);
    if (action === "goal") return saveGoal(body, user.id);
    if (action === "goal-delete") return deleteGoal(body, user.id);
    if (action === "wishlist") return saveWish(body, user.id);
    if (action === "wishlist-update") return updateWish(body, user.id);
    if (action === "wishlist-delete") return deleteWish(body, user.id);
    if (action === "settings") return saveSettings(body, user.id);
    if (action === "read") return readAlert(body, user.id);
    if (action === "intent") return saveIntent(body, user.id);
    if (action === "link") return linkListing(body, user.id);
    if (action === "unlink") return unlinkListing(body, user.id);
    if (action === "draft") return prepareDraft(body, user.id);
    if (action === "remove-all") return removeAll(body, user.id);
    if (action === "import-preview") return previewImport(body, user.id);
    if (action === "import-commit") return commitImport(body, user.id);
    return privateJson({ error: "That collection action is not available." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (notReady(message)) return privateJson({ error: "Collection storage is not ready yet.", ready: false }, { status: 503 });
    return privateJson({ error: "The collection could not be saved." }, { status: 500 });
  }
}

async function identityFrom(body: Record<string, unknown>) {
  const catalogueId = uuid(body.catalogueId ?? body.catalogue_id);
  if (catalogueId) return catalogueIdentity(catalogueId);
  return manualIdentity(body);
}

async function createItem(body: Record<string, unknown>, ownerId: string) {
  if (await ownedCount(ownerId) >= COLLECTION_ROW_CAP) return privateJson({ error: "A collection stops at 20,000 cards." }, 400);
  if (!(await roomFor(1))) return privateJson({ error: "The database does not have room for another collection card." }, 400);
  const identity = await identityFrom(body);
  if ("error" in identity) return privateJson({ error: identity.error }, { status: 400 });
  if (!identity.card.language) return privateJson({ error: "Choose a language. The collection does not guess one." }, { status: 400 });
  const details = copyDetails(body);
  if ("error" in details) return privateJson({ error: details.error }, { status: 400 });
  const saved = await supabaseAdmin().from("collection_items").insert({
    owner_id: ownerId,
    ...identity.card,
    ...details.details,
    rarity: details.details.rarity || ("rarity" in identity.card ? String(identity.card.rarity ?? "") : "")
  }).select("id").single();
  if (saved.error) return readyError(saved.error);
  return privateJson({ id: saved.data.id }, { status: 201 });
}

async function updateItem(body: Record<string, unknown>, ownerId: string) {
  const id = uuid(body.id);
  if (!id) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  const current = await supabaseAdmin().from("collection_items").select("linked_quantity,game,purchase_date").eq("id", id).eq("owner_id", ownerId).maybeSingle();
  if (current.error) return readyError(current.error);
  if (!current.data) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  const details = copyDetails({ ...body, purchaseDate: body.purchaseDate ?? current.data.purchase_date ?? "" });
  if ("error" in details) return privateJson({ error: details.error }, { status: 400 });
  if (details.details.quantity < Number(current.data.linked_quantity)) return privateJson({ error: "Unlink the listing before reducing the owned quantity below the listed quantity." }, { status: 400 });
  const saved = await supabaseAdmin().from("collection_items").update({ ...details.details, updated_at: new Date().toISOString() }).eq("id", id).eq("owner_id", ownerId).select("id");
  if (saved.error) return readyError(saved.error);
  if (!saved.data?.length) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  return privateJson({ id });
}

async function deleteItem(body: Record<string, unknown>, ownerId: string) {
  const id = uuid(body.id);
  const saved = await supabaseAdmin().from("collection_items").delete().eq("id", id).eq("owner_id", ownerId).select("id");
  if (saved.error) return readyError(saved.error);
  if (!saved.data?.length) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  return privateJson({ id });
}

async function saveGoal(body: Record<string, unknown>, ownerId: string) {
  const game = text(body.game, 80);
  const setName = text(body.setName ?? body.set_name, 120);
  const mode = body.mode === "master" ? "master" : body.mode === "standard" ? "standard" : "";
  const finish = text(body.finish, 40);
  if (!SALE_GAMES.includes(game as (typeof SALE_GAMES)[number]) || !setName || !mode) return privateJson({ error: "Choose the game, set and completion type." }, { status: 400 });
  if (mode === "master" && finish) return privateJson({ error: "A master set covers every finish. Leave the finish blank, or choose standard completion for one finish." }, { status: 400 });
  const saved = await supabaseAdmin().from("collection_goals").upsert({
    owner_id: ownerId,
    game,
    set_name: setName,
    language: text(body.language, 40),
    edition: text(body.edition, 40),
    finish,
    mode
  }, { onConflict: "owner_id,game,set_name,language,edition,finish,mode" }).select("game");
  if (saved.error) return readyError(saved.error);
  return privateJson({ saved: true });
}

async function deleteGoal(body: Record<string, unknown>, ownerId: string) {
  const saved = await supabaseAdmin().from("collection_goals").delete().eq("owner_id", ownerId).eq("game", text(body.game, 80)).eq("set_name", text(body.setName ?? body.set_name, 120)).eq("language", text(body.language, 40)).eq("edition", text(body.edition, 40)).eq("finish", text(body.finish, 40)).eq("mode", body.mode === "master" ? "master" : "standard").select("game");
  if (saved.error) return readyError(saved.error);
  return privateJson({ saved: Boolean(saved.data?.length) });
}

async function saveWish(body: Record<string, unknown>, ownerId: string) {
  const identity = await identityFrom(body);
  if ("error" in identity) return privateJson({ error: identity.error }, { status: 400 });
  if (!identity.card.catalogue_verified && ![identity.card.card_number, identity.card.language, identity.card.edition, identity.card.finish].every((field) => String(field ?? "").trim())) {
    return privateJson({ error: "Enter the collector number, language, edition and finish. The wishlist does not guess a missing printing." }, { status: 400 });
  }
  const quantity = Number(body.quantity ?? 1);
  const target = body.targetPence == null || body.targetPence === "" ? null : Number(body.targetPence);
  const condition = text(body.condition, 80);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return privateJson({ error: "Quantity must be a whole number from 1 to 99." }, { status: 400 });
  if (target != null && (!Number.isInteger(target) || target < 1 || target > 25000000)) return privateJson({ error: "Enter the target price in pounds and pence, or leave it blank." }, { status: 400 });
  const saved = await supabaseAdmin().from("wishlist_items").insert({
    owner_id: ownerId,
    ...identity.card,
    condition,
    rarity: text(body.rarity, 80) || ("rarity" in identity.card ? String(identity.card.rarity ?? "") : ""),
    quantity,
    target_pence: target
  }).select("id").single();
  if (saved.error) return readyError(saved.error);
  return privateJson({ id: saved.data.id }, { status: 201 });
}

async function updateWish(body: Record<string, unknown>, ownerId: string) {
  const id = uuid(body.id);
  const quantity = Number(body.quantity ?? 1);
  const target = body.targetPence == null || body.targetPence === "" ? null : Number(body.targetPence);
  if (!id) return privateJson({ error: "That card is not on your wishlist." }, { status: 404 });
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return privateJson({ error: "Quantity must be a whole number from 1 to 99." }, { status: 400 });
  if (target != null && (!Number.isInteger(target) || target < 1 || target > 25000000)) return privateJson({ error: "Enter the target price in pounds and pence, or leave it blank." }, { status: 400 });
  const saved = await supabaseAdmin().from("wishlist_items").update({ quantity, target_pence: target }).eq("id", id).eq("owner_id", ownerId).select("id,quantity,target_pence");
  if (saved.error) return readyError(saved.error);
  if (!saved.data?.length) return privateJson({ error: "That card is not on your wishlist." }, { status: 404 });
  return privateJson({ id, quantity: saved.data[0].quantity, targetPence: saved.data[0].target_pence });
}

async function deleteWish(body: Record<string, unknown>, ownerId: string) {
  const saved = await supabaseAdmin().from("wishlist_items").delete().eq("id", uuid(body.id)).eq("owner_id", ownerId).select("id");
  if (saved.error) return readyError(saved.error);
  if (!saved.data?.length) return privateJson({ error: "That card is not on your wishlist." }, { status: 404 });
  return privateJson({ id: body.id });
}

async function saveSettings(body: Record<string, unknown>, ownerId: string) {
  const saved = await supabaseAdmin().from("collection_settings").upsert({
    owner_id: ownerId,
    alerts_enabled: body.alertsEnabled !== false,
    email_opt_in: body.emailOptIn === true,
    search_alerts: body.searchAlerts !== false,
    restock_alerts: body.restockAlerts !== false,
    updated_at: new Date().toISOString()
  }).select("owner_id");
  if (saved.error && /search_alerts|restock_alerts/.test(saved.error.message)) {
    const retry = await supabaseAdmin().from("collection_settings").upsert({
      owner_id: ownerId,
      alerts_enabled: body.alertsEnabled !== false,
      email_opt_in: body.emailOptIn === true,
      updated_at: new Date().toISOString()
    }).select("owner_id");
    if (retry.error) return readyError(retry.error);
    return privateJson({ saved: true, emailDelivery: "off" });
  }
  if (saved.error) return readyError(saved.error);
  return privateJson({ saved: true, emailDelivery: "off" });
}

async function readAlert(body: Record<string, unknown>, ownerId: string) {
  const saved = await supabaseAdmin().from("collection_alerts").update({ read_at: new Date().toISOString() }).eq("id", uuid(body.id)).eq("owner_id", ownerId).select("id");
  if (saved.error) return readyError(saved.error);
  if (!saved.data?.length) return privateJson({ error: "That alert is not in your account." }, { status: 404 });
  return privateJson({ id: body.id });
}

async function saveIntent(body: Record<string, unknown>, ownerId: string) {
  const intent = body.intent === "sell" ? "sell" : body.intent === "keep" ? "keep" : "";
  if (!intent) return privateJson({ error: "Choose keep or sell." }, { status: 400 });
  const saved = await supabaseAdmin().from("collection_items").update({ intent, updated_at: new Date().toISOString() }).eq("id", uuid(body.id)).eq("owner_id", ownerId).select("id");
  if (saved.error) return readyError(saved.error);
  if (!saved.data?.length) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  return privateJson({ id: body.id, intent });
}

async function linkListing(body: Record<string, unknown>, ownerId: string) {
  if (body.confirm !== true) return privateJson({ error: "Confirm the price, quantity, condition and photographs before linking a listing." }, { status: 400 });
  const itemId = uuid(body.id);
  const listingId = uuid(body.listingId);
  const linkedQuantity = Number(body.linkedQuantity);
  const item = await supabaseAdmin().from("collection_items").select("id,quantity,listing_id").eq("id", itemId).eq("owner_id", ownerId).maybeSingle();
  if (item.error) return readyError(item.error);
  if (!item.data) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  const listing = await supabaseAdmin().from("products").select("id,stock,seller_id,active").eq("id", listingId).eq("seller_id", ownerId).maybeSingle();
  if (listing.error || !listing.data) return privateJson({ error: "That listing is not one of yours." }, { status: 404 });
  if (!Number.isInteger(linkedQuantity) || linkedQuantity < 1 || linkedQuantity > item.data.quantity || linkedQuantity > listing.data.stock) {
    return privateJson({ error: "The listed quantity cannot be more than the copies you own or the listing stock." }, { status: 400 });
  }
  const other = await supabaseAdmin().from("collection_items").select("id").eq("listing_id", listingId).neq("id", itemId).maybeSingle();
  if (other.data) return privateJson({ error: "That listing is already linked to a collection card." }, { status: 400 });
  const saved = await supabaseAdmin().from("collection_items").update({ listing_id: listingId, linked_quantity: linkedQuantity, updated_at: new Date().toISOString() }).eq("id", itemId).eq("owner_id", ownerId).select("id");
  if (saved.error) return readyError(saved.error);
  return privateJson({ id: itemId, listingId, linkedQuantity });
}

async function unlinkListing(body: Record<string, unknown>, ownerId: string) {
  const saved = await supabaseAdmin().from("collection_items").update({ listing_id: null, linked_quantity: 0, updated_at: new Date().toISOString() }).eq("id", uuid(body.id)).eq("owner_id", ownerId).select("id");
  if (saved.error) return readyError(saved.error);
  if (!saved.data?.length) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  return privateJson({ id: body.id });
}

async function prepareDraft(body: Record<string, unknown>, ownerId: string) {
  const id = uuid(body.id);
  const loaded = await supabaseAdmin().from("collection_items").select(ITEM_COLUMNS).eq("id", id).eq("owner_id", ownerId).maybeSingle();
  if (loaded.error) return readyError(loaded.error);
  if (!loaded.data) return privateJson({ error: "That card is not in your collection." }, { status: 404 });
  const card = asCard(loaded.data);
  const available = Math.max(0, card.quantity - card.linkedQuantity);
  const quantity = Number(body.quantity ?? 1);
  if (!card.condition) return privateJson({ error: "Choose a condition before preparing a listing draft." }, { status: 400 });
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99 || quantity > available) {
    return privateJson({ error: "Choose a draft quantity from 1 to 99, and no more than the unlisted copies you own." }, { status: 400 });
  }
  const saved = await supabaseAdmin().from("listing_drafts").insert({
    owner_id: ownerId,
    catalogue_id: card.catalogueVerified ? card.catalogueId : null,
    catalogue_verified: card.catalogueVerified,
    game: card.game,
    name: card.name,
    set_name: card.setName,
    card_number: card.cardNumber,
    language: card.language,
    edition: card.edition,
    finish: card.finish,
    rarity: card.rarity,
    condition: card.condition,
    quantity,
    purchase_pence: card.purchasePence,
    asking_pence: null,
    image_url: null,
    back_image_url: null,
    notes: card.notes
  }).select("id").single();
  if (saved.error) {
    if (/listing_drafts/.test(saved.error.message)) return privateJson({ error: "Listing drafts are not ready yet." }, { status: 503 });
    return privateJson({ error: "The listing draft could not be saved." }, { status: 500 });
  }
  return privateJson({ id: saved.data.id, listed: false }, { status: 201 });
}

async function removeAll(body: Record<string, unknown>, ownerId: string) {
  if (body.confirm !== true || text(body.phrase, 40) !== COLLECTION_REMOVE_PHRASE) {
    return privateJson({ error: "Confirm that the collection, wishlist, set goals and alerts should be removed." }, 400);
  }
  const db = supabaseAdmin();
  const tables = ["collection_items", "wishlist_items", "collection_goals", "collection_alerts", "collection_settings"] as const;
  for (const table of tables) {
    const saved = await db.from(table).delete().eq("owner_id", ownerId).select("owner_id");
    if (saved.error) return readyError(saved.error);
  }
  return privateJson({ removed: true });
}

async function previewImport(body: Record<string, unknown>, ownerId: string) {
  const parsed = parseCollectionCsv(String(body.csv ?? ""));
  const plan = importPlan(parsed.rows, await loadAll(ownerId));
  return privateJson({ rows: plan, issues: parsed.issues });
}

async function commitImport(body: Record<string, unknown>, ownerId: string) {
  const parsed = parseCollectionCsv(String(body.csv ?? ""));
  if (parsed.issues.some((issue) => issue.line === 1)) return privateJson({ error: parsed.issues[0].message }, { status: 400 });
  const existing = await loadAll(ownerId);
  const plan = importPlan(parsed.rows, existing);
  const mergeLines = Array.isArray(body.mergeLines) ? body.mergeLines.map(Number).filter((line) => Number.isInteger(line)) : [];
  const decision = confirmedImport(plan, mergeLines);
  const additions = decision.accepted.filter((row) => row.action === "add").length;
  if (existing.length + additions > COLLECTION_ROW_CAP) {
    return privateJson({ error: "A collection stops at 20,000 cards." }, 400);
  }
  if (!(await roomFor(additions))) return privateJson({ error: "The database does not have room for this import." }, 400);
  let added = 0;
  let merged = 0;
  for (const row of decision.accepted) {
    if (row.action === "review") {
      const match = existing.find((card) => sameCopy(card, row));
      if (!match) continue;
      const quantity = Math.min(9999, match.quantity + row.quantity);
      const saved = await supabaseAdmin().from("collection_items").update({ quantity, updated_at: new Date().toISOString() }).eq("id", match.id).eq("owner_id", ownerId).select("id");
      if (saved.error) return readyError(saved.error);
      match.quantity = quantity;
      merged += 1;
    } else {
      const saved = await supabaseAdmin().from("collection_items").insert({
        owner_id: ownerId,
        catalogue_id: null,
        catalogue_verified: false,
        game: row.game,
        name: row.name,
        set_name: row.setName,
        card_number: row.cardNumber,
        language: row.language,
        edition: row.edition,
        finish: row.finish,
        rarity: row.rarity,
        condition: row.condition,
        grader: row.grader || null,
        grade: row.grade || null,
        quantity: row.quantity,
        purchase_pence: row.purchasePence,
        purchase_date: row.purchaseDate,
        notes: row.notes
      }).select("id");
      if (saved.error) return readyError(saved.error);
      added += 1;
    }
  }
  return privateJson({ added, merged, skipped: decision.skipped.length });
}

function sameCopy(card: CollectionCard, row: ImportRow) {
  const imported = printingKey({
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
  return printingKey(card) === imported
    && card.condition.trim().toLowerCase() === row.condition.trim().toLowerCase()
    && (card.grader ?? "").trim().toLowerCase() === row.grader.trim().toLowerCase()
    && (card.grade ?? "").trim().toLowerCase() === row.grade.trim().toLowerCase();
}
