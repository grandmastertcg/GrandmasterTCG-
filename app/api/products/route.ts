import { NextRequest, NextResponse } from "next/server";
import { conditionLabel } from "@/lib/catalog";
import {
  marketPayload,
  MAX_BASKET_IDS,
  readMarketFilters,
  type MarketGroup,
  type MarketOffer
} from "@/lib/market-query";
import { enforceRateLimit } from "@/lib/rate-limit";
import { loadMarketSuggestions } from "@/lib/market-suggest";
import { supabaseAdmin } from "@/lib/supabase";
import { applySellerClassification, classifyHomeRails, classifyMarketGroups } from "@/lib/seller-classification-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function missingSearch(message: string) {
  return /market_search|market_offer|market_text_ids/i.test(message) && /does not exist|schema cache|could not find|relation/i.test(message);
}

const SEARCH_TIMEOUT_MS = 12000;

function searchTimedOut(message: string) {
  return /statement timeout|canceling statement due to statement timeout|search timed out|aborted|AbortError/i.test(message);
}

function searchBusy(message: string) {
  return /marketplace search is busy/i.test(message);
}

function searchUnavailable(message: string) {
  return NextResponse.json(
    { error: message, groups: [], products: [], countsPending: false },
    { status: 503, headers: { "Cache-Control": "no-store" } }
  );
}

async function searchWithLimit<T>(work: { abortSignal(signal: AbortSignal): PromiseLike<T> }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    return await work.abortSignal(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

function labelled(product: MarketOffer): MarketOffer {
  return { ...product, condition: conditionLabel(product.condition) };
}

function labelGroup(group: MarketGroup): MarketGroup {
  return {
    ...group,
    product: group.product ? labelled(group.product) : group.product,
    offers: (group.offers ?? []).map(labelled)
  };
}

async function parcelCounts(db: ReturnType<typeof supabaseAdmin>, sellerIds: string[]) {
  if (sellerIds.length === 0) return new Map<string, number>();
  const loaded = await db.from("shipments").select("seller_id,seller_key").is("refunded_at", null).or("received_at.not.is.null,delivered_at.not.is.null,transfer_id.not.is.null,released_at.not.is.null").in("seller_id", sellerIds);
  if (loaded.error) return null;
  const counts = new Map<string, number>();
  for (const row of loaded.data ?? []) {
    const key = row.seller_id || (row.seller_key === "shop" ? "shop" : "");
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function applyCounts<T extends { seller_id?: string | null; completed_parcels?: number }>(rows: T[], counts: Map<string, number> | null) {
  if (!counts) return rows;
  return rows.map((row) => row ? { ...row, completed_parcels: counts.get(row.seller_id || "shop") ?? 0 } : row);
}

function applyGroupCounts(groups: MarketGroup[], counts: Map<string, number> | null) {
  return groups.map((group) => ({
    ...labelGroup(group),
    product: applyCounts([group.product], counts)[0],
    offers: applyCounts(group.offers ?? [], counts)
  }));
}

export async function GET(request: NextRequest) {
  try {
    const limited = await enforceRateLimit(request, "market-read");
    if (limited) return limited;
    const db = supabaseAdmin();
    const params = request.nextUrl.searchParams;
    const ids = (params.get("ids") ?? "").split(",").map((id) => id.trim()).filter((id) => UUID.test(id)).slice(0, MAX_BASKET_IDS);
    const listing = params.get("listing");
    const filters = readMarketFilters(params);
    const home = params.get("rails") === "1";
    const facets = params.get("facets") === "1";
    const deferCounts = params.get("deferCounts") === "1";
    const countsOnly = params.get("countsOnly") === "1";
    const offerPage = Math.max(1, Number(params.get("offerPage")) || 1);
    if (params.get("suggest") === "1") {
      const suggestions = await loadMarketSuggestions(filters.q);
      return NextResponse.json({ suggestions }, { headers: { "Cache-Control": "no-store" } });
    }
    const payload = ids.length
      ? { ids }
      : listing && UUID.test(listing)
        ? { listing, offerPage, offerPageSize: 24 }
        : marketPayload(filters, { rails: home, facets, deferCounts, countsOnly });

    const searched = await searchWithLimit(db.rpc("market_search", { payload }));
    if (searched.error && missingSearch(searched.error.message)) {
      return NextResponse.json(
        { error: "Marketplace search is not available yet. Please try again shortly.", groups: [], products: [], totalGroups: 0, totalListings: 0 },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (searched.error && searchBusy(searched.error.message)) {
      return searchUnavailable("Marketplace search is busy. Please try again in a moment.");
    }
    if (searched.error && searchTimedOut(searched.error.message)) {
      return searchUnavailable("This search took too long. Add a card name, set or filter and try again.");
    }
    if (searched.error) throw searched.error;

    const body = searched.data ?? {};
    if (Array.isArray(body.products)) {
      const counts = await parcelCounts(db, body.products.map((product: MarketOffer) => product.seller_id).filter(Boolean));
      return NextResponse.json({ products: await applySellerClassification(applyCounts(body.products.map(labelled), counts)) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (listing) {
      const countedGroup = body.group ? applyGroupCounts([body.group], await parcelCounts(db, [body.group.product?.seller_id].filter(Boolean)))[0] : null;
      const group = countedGroup ? {
        ...countedGroup,
        product: (await applySellerClassification([countedGroup.product]))[0],
        offers: await applySellerClassification(countedGroup.offers ?? [])
      } : null;
      const sellerId = group?.product?.seller_id;
      let mates: MarketOffer[] = [];
      const away = sellerId
        ? await db.from("seller_profiles").select("vacation").eq("seller_id", sellerId).maybeSingle()
        : { data: null, error: null };
      if (sellerId && (away.error || away.data?.vacation !== true)) {
        const withPause = await db.from("products").select("id,name,game,set_name,card_number,condition,grader,price_pence,image_url,stock,seller_id,seller_name,postage_size,bundle_size,language").eq("seller_id", sellerId).eq("active", true).eq("paused", false).gt("stock", 0).lte("price_pence", 500).neq("id", listing).order("price_pence").limit(12);
        const loaded = withPause.error && /paused/.test(withPause.error.message)
          ? await db.from("products").select("id,name,game,set_name,card_number,condition,grader,price_pence,image_url,stock,seller_id,seller_name,postage_size,bundle_size,language").eq("seller_id", sellerId).eq("active", true).gt("stock", 0).lte("price_pence", 500).neq("id", listing).order("price_pence").limit(12)
          : withPause;
        mates = await applySellerClassification(((loaded.data ?? []) as MarketOffer[]).filter((product) => !product.grader).slice(0, 6).map(labelled));
      }
      return NextResponse.json({ group, mates }, { headers: { "Cache-Control": "no-store" } });
    }

    if (countsOnly) {
      return NextResponse.json({
        totalGroups: Number(body.totalGroups) || 0,
        totalListings: Number(body.totalListings) || 0,
        countsPending: false,
        page: body.page,
        pageSize: body.pageSize
      }, { headers: { "Cache-Control": "no-store" } });
    }

    const groups = Array.isArray(body.groups) ? body.groups as MarketGroup[] : [];
    const sellerIds = groups.flatMap((group) => [group.product, ...(group.offers ?? [])].map((product) => product?.seller_id)).filter((id): id is string => Boolean(id));
    const counted = applyGroupCounts(groups, await parcelCounts(db, sellerIds));
    const classified = await classifyMarketGroups(counted);
    const rails = body.rails && typeof body.rails === "object" ? await classifyHomeRails(body.rails as { recent?: unknown[]; underFive?: unknown[]; sealed?: unknown[] }) : body.rails;
    const suggestions = filters.q ? await loadMarketSuggestions(filters.q) : [];
    const pending = body.countsPending === true;
    return NextResponse.json({
      ...body,
      groups: classified,
      rails,
      suggestions,
      totalGroups: pending ? null : Number(body.totalGroups) || 0,
      totalListings: pending ? null : Number(body.totalListings) || 0,
      countsPending: pending
    }, { headers: { "Cache-Control": pending ? "no-store" : "public, s-maxage=15, stale-while-revalidate=30" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (searchBusy(message)) {
      return searchUnavailable("Marketplace search is busy. Please try again in a moment.");
    }
    if (searchTimedOut(message)) {
      return searchUnavailable("This search took too long. Add a card name, set or filter and try again.");
    }
    console.error("SUPABASE PRODUCTS ERROR:", error);
    return NextResponse.json(
      { error: "The market could not be loaded. Please try again shortly.", groups: [], products: [], totalGroups: 0, totalListings: 0 },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
