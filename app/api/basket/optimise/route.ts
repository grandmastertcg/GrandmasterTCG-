import { NextRequest, NextResponse } from "next/server";
import { SALE_CONDITIONS, saleCondition } from "@/lib/catalog";
import { SEALED_TRADING_CLOSED_MESSAGE, isSealedCondition } from "@/lib/sealed";
import { listingPackages, sealedPurchaseBlockedIds } from "@/lib/sealed-store";
import {
  compareBaskets,
  describeOptimiseResult,
  listingsStillMatch,
  optimiseDemands,
  quoteLines,
  sameBasketContents,
  sameRequestedCard,
  sellerCardsWithinCover,
  type BasketGoal,
  type OptimiseOffer,
  type RequestedCard,
  type SeenListing
} from "@/lib/basket-optimise";
import { minimumOrderMessage, sellersBelowMinimum } from "@/lib/loss-prevention";
import { sellerCardLimits } from "@/lib/risk-store";
import { readMinimumOrder } from "@/lib/shop-settings";
import { bundleSize } from "@/lib/shipping";
import { sameCatalogueLanguage } from "@/lib/market-query";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const DETAIL = "id,name,game,set_name,card_number,language,condition,grader,grade,price_pence,stock,active,paused,seller_id,seller_name,postage_size,bundle_size,catalogue_id,image_url,back_image_url,catalogue_cards(language,finish,edition,product_type)";
const PLAIN = "id,name,game,set_name,card_number,language,condition,grader,grade,price_pence,stock,active,paused,seller_id,seller_name,postage_size,bundle_size,catalogue_id,image_url,back_image_url";

type CatalogueCard = { language?: string | null; finish?: string | null; edition?: string | null; product_type?: string | null };

type ListingRow = {
  id: string;
  name: string;
  game: string | null;
  set_name: string | null;
  card_number: string | null;
  language: string | null;
  condition: string | null;
  grader: string | null;
  grade: string | null;
  price_pence: number;
  stock: number;
  active: boolean;
  paused?: boolean;
  seller_id: string | null;
  seller_name: string | null;
  postage_size: string | null;
  bundle_size: number | null;
  catalogue_id: string | null;
  image_url?: string | null;
  back_image_url?: string | null;
  catalogue_cards?: CatalogueCard | CatalogueCard[] | null;
  sealed_product_id?: string | null;
  pack?: { lengthMm: number; widthMm: number; heightMm: number; grams: number } | null;
};

function unavailable() {
  return NextResponse.json({ error: "A card is no longer available in that quantity." }, { status: 400 });
}

function catalogueOf(row: ListingRow) {
  const value = row.catalogue_cards;
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function requested(row: ListingRow): RequestedCard {
  const card = catalogueOf(row);
  const catalogueLanguage = card?.language ?? null;
  return {
    id: row.id,
    game: row.game,
    setName: row.set_name,
    cardNumber: row.card_number,
    language: row.language,
    condition: row.condition,
    edition: card?.edition ?? null,
    finish: card?.finish ?? null,
    productType: card?.product_type ?? (bundleSize(row.bundle_size) > 1 ? "bundle" : "single"),
    grader: row.grader,
    grade: row.grade,
    bundleSize: row.bundle_size,
    catalogueId: row.catalogue_id,
    sealedProductId: row.sealed_product_id ?? null,
    catalogueVerified: Boolean(row.catalogue_id && sameCatalogueLanguage(catalogueLanguage, row.language))
  };
}

function offerFrom(row: ListingRow, quantity: number): OptimiseOffer {
  return {
    productId: row.id,
    sellerId: row.seller_id || "shop",
    sellerName: row.seller_name || "GrandmasterTCG",
    name: row.name,
    quantity,
    unitPricePence: row.price_pence,
    stock: row.stock,
    graded: isSealedCondition(row.condition) ? false : saleCondition(row.condition, row.game ?? undefined) == null,
    cardsInListing: isSealedCondition(row.condition) ? 1 : bundleSize(row.bundle_size),
    postageSize: row.postage_size,
    condition: row.condition || "",
    language: row.language || "",
    imageUrl: row.image_url ?? null,
    backImageUrl: row.back_image_url ?? null,
    pack: row.pack ?? null
  };
}

function readItems(value: unknown, maximum = 50) {
  if (!Array.isArray(value) || value.length < 1 || value.length > maximum) return null;
  const quantities = new Map<string, number>();
  for (const item of value as { product_id?: unknown; quantity?: unknown }[]) {
    const productId = String(item?.product_id ?? "");
    const quantity = Number(item?.quantity);
    if (!/^[0-9a-f-]{36}$/i.test(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
    const total = (quantities.get(productId) ?? 0) + quantity;
    if (total > 99) return null;
    quantities.set(productId, total);
  }
  return quantities;
}

function readPreferences(value: unknown) {
  const source = value && typeof value === "object" ? value as { goal?: unknown; minimumCondition?: unknown; preferredSellerIds?: unknown } : {};
  const goal: BasketGoal = source.goal === "deliveries" ? "deliveries" : source.goal === "cost" || source.goal == null ? "cost" : "invalid" as BasketGoal;
  if (goal !== "cost" && goal !== "deliveries") return null;
  const minimum = source.minimumCondition == null || source.minimumCondition === "" ? null : String(source.minimumCondition);
  if (minimum && !(SALE_CONDITIONS as readonly string[]).includes(minimum)) return null;
  const preferredSellerIds: string[] = [];
  if (source.preferredSellerIds != null) {
    if (!Array.isArray(source.preferredSellerIds) || source.preferredSellerIds.length > 20) return null;
    for (const id of source.preferredSellerIds) {
      const sellerId = String(id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(sellerId)) return null;
      preferredSellerIds.push(sellerId);
    }
  }
  return { goal, minimumCondition: minimum, preferredSellerIds };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const buyer = await userFromRequest(request);
    const limited = await enforceRateLimit(request, "basket-optimise", buyer?.id);
    if (limited) return limited;
    if (body.action === "accept") return acceptOptimised(body, buyer?.id ?? null);
    const quantities = readItems(body.items);
    const preferences = readPreferences(body.preferences);
    if (!quantities || !preferences) return NextResponse.json({ error: "Your basket is empty or invalid." }, { status: 400 });
    const result = await planBasket(quantities, buyer?.id ?? null, preferences);
    if (result instanceof NextResponse) return result;
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "The basket could not be optimised." }, { status: 400 });
  }
}

async function acceptOptimised(body: { basis?: unknown; items?: unknown; seen?: unknown; preferences?: unknown }, buyerId: string | null) {
  const basis = readItems(body.basis);
  const current = readItems(body.items);
  const preferences = readPreferences(body.preferences);
  if (!basis || !current || !preferences) return NextResponse.json({ error: "Your basket is empty or invalid." }, { status: 400 });
  const basisLines = [...basis.entries()].map(([productId, quantity]) => ({ productId, quantity }));
  const currentLines = [...current.entries()].map(([productId, quantity]) => ({ productId, quantity }));
  if (!sameBasketContents(basisLines, currentLines)) {
    return NextResponse.json({ stale: "basket", error: "Your basket changed while the options were open. Optimise it again." }, { status: 409 });
  }
  const seen = readSeen(body.seen);
  if (!seen) return NextResponse.json({ error: "Your basket is empty or invalid." }, { status: 400 });
  const fresh = await loadSeen(seen.map((row) => row.productId));
  if (!fresh) return unavailable();
  if (!listingsStillMatch(seen, fresh)) {
    const revised = await planBasket(basis, buyerId, preferences);
    if (revised instanceof NextResponse) return revised;
    return NextResponse.json({ stale: "listings", error: "A price, the stock, or a seller's status changed. Review the revised basket.", ...revised });
  }
  return NextResponse.json({ accepted: true });
}

function readSeen(value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 200) return null;
  const rows: SeenListing[] = [];
  for (const item of value as Partial<SeenListing>[]) {
    const productId = String(item?.productId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(productId)) return null;
    if (!Number.isInteger(item?.pricePence) || !Number.isInteger(item?.stock)) return null;
    if (typeof item?.active !== "boolean" || typeof item?.paused !== "boolean" || typeof item?.away !== "boolean") return null;
    rows.push({
      productId,
      pricePence: Number(item.pricePence),
      stock: Number(item.stock),
      active: item.active,
      paused: item.paused,
      away: item.away
    });
  }
  return rows;
}

async function planBasket(quantities: Map<string, number>, buyerId: string | null, preferences: { goal: BasketGoal; minimumCondition: string | null; preferredSellerIds: string[] }) {
  const db = supabaseAdmin();
  const basket = await loadRows([...quantities.keys()]);
  if (!basket || basket.length !== quantities.size) return unavailable();
  const own = basket.filter((row) => buyerId && row.seller_id === buyerId);
  if (own.length === 1) return NextResponse.json({ error: `You cannot buy a card you listed: ${own[0].name}.` }, { status: 400 });
  if (own.length > 1) return NextResponse.json({ error: `You cannot buy these cards you listed: ${own.map((row) => row.name).join("; ")}.` }, { status: 400 });

  const candidates = new Map<string, ListingRow>();
  let lookupTruncated = false;
  for (const row of basket) candidates.set(row.id, row);
  for (const row of basket) {
    const found = await matchingListings(db, row);
    if (found.truncated) lookupTruncated = true;
    for (const match of found.rows) candidates.set(match.id, match);
  }
  const available = await withAvailableStock([...candidates.values()]);
  candidates.clear();
  for (const row of available) candidates.set(row.id, row);
  const sellerIds = [...new Set([...candidates.values()].flatMap((row) => row.seller_id ? [row.seller_id] : []))];
  const away = sellerIds.length
    ? await db.from("seller_profiles").select("seller_id").in("seller_id", sellerIds).eq("vacation", true)
    : { data: [] as { seller_id: string }[], error: null };
  if (away.error && !/seller_profiles|vacation/.test(away.error.message)) throw away.error;
  const awayIds = new Set((away.error ? [] : away.data ?? []).map((row) => row.seller_id));

  function buyable(row: ListingRow) {
    if (!row.active || row.paused === true || row.stock < 1) return false;
    if (row.seller_id && awayIds.has(row.seller_id)) return false;
    if (buyerId && row.seller_id === buyerId) return false;
    return true;
  }

  const packages = await listingPackages([...candidates.keys()]);
  for (const row of [...candidates.values(), ...basket]) {
    row.pack = packages.packs.get(row.id) ?? null;
    row.sealed_product_id = packages.sealedIds.get(row.id) ?? null;
  }
  const sealedGate = await sealedPurchaseBlockedIds([...new Set([...basket.map((row) => row.id), ...candidates.keys()])]);
  if (sealedGate.error) return NextResponse.json({ error: sealedGate.error }, { status: 503 });
  if (basket.some((row) => sealedGate.blocked.has(row.id))) return NextResponse.json({ error: SEALED_TRADING_CLOSED_MESSAGE }, { status: 400 });
  for (const id of sealedGate.blocked) candidates.delete(id);

  const demands = basket.map((row) => {
    const quantity = quantities.get(row.id) ?? 0;
    const identity = requested(row);
    const offers = [...candidates.values()]
      .filter((candidate) => sameRequestedCard(identity, requested(candidate), preferences.minimumCondition) && buyable(candidate))
      .map((candidate) => offerFrom(candidate, quantity));
    return { quantity, currentProductId: row.id, offers };
  });
  if (demands.some((demand) => demand.offers.reduce((sum, offer) => sum + offer.stock, 0) < demand.quantity)) return unavailable();

  const currentLines = basket.map((row) => offerFrom(candidates.get(row.id) ?? row, quantities.get(row.id) ?? 0));
  const current = quoteLines(currentLines);
  if (current.unpriced) return NextResponse.json({ error: "This sealed product is larger or heavier than the postage the shop prices." }, { status: 400 });
  const minimum = await readMinimumOrder();
  const sellerLimits = await sellerCardLimits([...candidates.values()].flatMap((row) => row.seller_id ? [row.seller_id] : []));
  const plan = optimiseDemands(demands, {
    ...preferences,
    minimumCardPence: minimum.enabled ? minimum.minimumPence : null,
    sellerCardLimits: sellerLimits
  });
  if (!plan) {
    if (sellerLimits) {
      for (const line of currentLines) {
        if (!line.sellerId) continue;
        const room = sellerLimits.get(line.sellerId);
        const cards = currentLines.filter((item) => item.sellerId === line.sellerId).reduce((sum, item) => sum + item.unitPricePence * item.quantity, 0);
        if (room != null && cards > room) {
          return NextResponse.json({ error: `${line.sellerName} can take £${(room / 100).toFixed(2)} more in open card orders. This basket is £${(cards / 100).toFixed(2)}.` }, { status: 400 });
        }
      }
    }
    const short = minimum.enabled ? sellersBelowMinimum(currentLines, minimum.minimumPence) : [];
    if (short[0]) return NextResponse.json({ error: minimumOrderMessage(short[0].sellerName, short[0].cardPence, minimum.minimumPence) }, { status: 400 });
    return unavailable();
  }
  const same = plan.items.every((item) => item.productId === item.replacesProductId) && plan.items.length === currentLines.length;
  const compared = compareBaskets(current, plan.quote);
  const seenIds = new Set<string>([...basket.map((row) => row.id), ...plan.items.map((item) => item.productId)]);
  const seen: SeenListing[] = [...seenIds].flatMap((id) => {
    const row = candidates.get(id);
    if (!row) return [];
    return [{
      productId: row.id,
      pricePence: row.price_pence,
      stock: row.stock,
      active: row.active !== false,
      paused: row.paused === true,
      away: Boolean(row.seller_id && awayIds.has(row.seller_id))
    }];
  });
  const changes = plan.items.filter((item) => item.productId !== item.replacesProductId).map((item) => {
    const previous = basket.find((row) => row.id === item.replacesProductId);
    return {
      name: previous?.name || item.name,
      fromSeller: previous?.seller_name || "GrandmasterTCG",
      toSeller: item.sellerName,
      fromPricePence: previous?.price_pence ?? item.unitPricePence,
      toPricePence: item.unitPricePence,
      condition: item.condition,
      language: item.language,
      imageUrl: item.imageUrl,
      backImageUrl: item.backImageUrl,
      productId: item.productId,
      quantity: item.quantity
    };
  });
  return {
    current,
    best: plan.quote,
    comparison: {
      originalCardPence: current.cardPence,
      optimisedCardPence: plan.quote.cardPence,
      originalPostagePence: current.postagePence,
      optimisedPostagePence: plan.quote.postagePence,
      originalSellers: current.sellerCount,
      optimisedSellers: plan.quote.sellerCount,
      originalTotalPence: current.totalPence,
      optimisedTotalPence: plan.quote.totalPence,
      savingPence: same ? 0 : compared.savingPence,
      savingPercent: same ? 0 : compared.savingPercent
    },
    items: plan.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    savingPence: same ? 0 : compared.savingPence,
    same,
    payable: sellerCardsWithinCover(currentLines) && demands.every((demand) => demand.offers.some((offer) => offer.productId === demand.currentProductId && offer.stock >= demand.quantity)),
    changes,
    complete: plan.optimal && !lookupTruncated,
    optimal: plan.optimal && !lookupTruncated,
    reason: describeOptimiseResult({
      same,
      guaranteed: plan.optimal && !lookupTruncated,
      goal: preferences.goal,
      higherCost: plan.quote.totalPence > current.totalPence,
      fallback: plan.reason
    }),
    goal: preferences.goal,
    seen
  };
}

async function withAvailableStock(rows: ListingRow[]) {
  const db = supabaseAdmin();
  const holds = new Map<string, number>();
  await Promise.all([...new Set(rows.map((row) => row.id))].map(async (id) => {
    const counted = await db.rpc("offer_reserved_count", { p_listing: id, p_except: null });
    if (counted.error) {
      if (/offer_reserved_count|does not exist|schema cache|could not find/i.test(counted.error.message)) return;
      throw new Error(counted.error.message);
    }
    const checkoutHeld = await db.rpc("checkout_hold_count", { p_listing: id, p_except_session: null });
    const extra = !checkoutHeld.error && typeof checkoutHeld.data === "number" ? checkoutHeld.data : 0;
    holds.set(id, (Number(counted.data) || 0) + extra);
  }));
  return rows.map((row) => ({ ...row, stock: Math.max(0, row.stock - (holds.get(row.id) ?? 0)) }));
}

async function loadRows(ids: string[]) {
  const db = supabaseAdmin();
  const detailed = await db.from("products").select(DETAIL).in("id", ids);
  const plain = detailed.error ? await db.from("products").select(PLAIN).in("id", ids) : detailed;
  const bare = plain.error && /paused|image_url|catalogue_id/.test(plain.error.message)
    ? await db.from("products").select("id,name,game,set_name,card_number,language,condition,price_pence,stock,active,seller_id,seller_name").in("id", ids)
    : plain;
  if (bare.error || !bare.data) throw bare.error || new Error("Products unavailable");
  return bare.data as ListingRow[];
}

async function loadSeen(ids: string[]) {
  const rows = await withAvailableStock(await loadRows(ids));
  if (rows.length !== ids.length) return null;
  const db = supabaseAdmin();
  const sellerIds = [...new Set(rows.flatMap((row) => row.seller_id ? [row.seller_id] : []))];
  const away = sellerIds.length
    ? await db.from("seller_profiles").select("seller_id").in("seller_id", sellerIds).eq("vacation", true)
    : { data: [] as { seller_id: string }[], error: null };
  if (away.error && !/seller_profiles|vacation/.test(away.error.message)) throw away.error;
  const awayIds = new Set((away.error ? [] : away.data ?? []).map((row) => row.seller_id));
  return rows.map((row) => ({
    productId: row.id,
    pricePence: row.price_pence,
    stock: row.stock,
    active: row.active !== false,
    paused: row.paused === true,
    away: Boolean(row.seller_id && awayIds.has(row.seller_id))
  }));
}

async function matchingListings(db: ReturnType<typeof supabaseAdmin>, row: ListingRow) {
  const rows: ListingRow[] = [];
  let truncated = false;
  const searches: { column: "catalogue_id" | "printed" }[] = [];
  if (row.catalogue_id) searches.push({ column: "catalogue_id" });
  if (row.game && row.set_name && row.card_number) searches.push({ column: "printed" });
  for (const search of searches) {
    const detailed = search.column === "catalogue_id"
      ? db.from("products").select(DETAIL).eq("catalogue_id", row.catalogue_id).eq("active", true).eq("paused", false).gt("stock", 0).limit(80)
      : db.from("products").select(DETAIL).eq("game", row.game).eq("set_name", row.set_name).eq("card_number", row.card_number).eq("active", true).eq("paused", false).gt("stock", 0).limit(80);
    const first = await detailed;
    const retry = first.error
      ? search.column === "catalogue_id"
        ? await db.from("products").select(PLAIN).eq("catalogue_id", row.catalogue_id).eq("active", true).gt("stock", 0).limit(80)
        : await db.from("products").select(PLAIN).eq("game", row.game).eq("set_name", row.set_name).eq("card_number", row.card_number).eq("active", true).gt("stock", 0).limit(80)
      : first;
    if (retry.error) {
      if (/paused|catalogue_id|grader|bundle_size|catalogue_cards|image_url/.test(retry.error.message)) continue;
      throw retry.error;
    }
    const found = (retry.data ?? []) as ListingRow[];
    if (found.length >= 80) truncated = true;
    rows.push(...found);
  }
  return { rows, truncated };
}
