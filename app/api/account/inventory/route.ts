import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { enforceRateLimit } from "@/lib/rate-limit";
import { applyInventoryFilter } from "@/lib/seller-inventory";
import { commissionAtRate } from "@/lib/commission";
import { sellerCommissionRate } from "@/lib/commission-store";
import { addListingToDashboard, emptyInventoryDashboard } from "@/lib/inventory-dashboard";
import { displayableImage } from "@/lib/tcgdex";
import { INVENTORY_PAGE_SIZE, listingAvailability, parseInventoryFilter } from "@/lib/seller-tools";
import { loadSellerClassification } from "@/lib/seller-classification-store";

const columns = "id,name,game,set_name,card_number,rarity,language,condition,grader,grade,price_pence,stock,sku,active,paused,image_url,back_image_url,catalogue_id,created_at,catalogue_cards(finish,edition)";

async function loadDashboard(sellerId: string) {
  const db = supabaseAdmin();
  const stats = emptyInventoryDashboard();
  for (let from = 0; from < 20000; from += 1000) {
    const page = await db.from("products").select("active,paused,stock,price_pence").eq("seller_id", sellerId).order("id", { ascending: true }).range(from, from + 999);
    if (page.error) return { error: page.error.message, stats: null };
    for (const row of page.data ?? []) addListingToDashboard(stats, row);
    if ((page.data ?? []).length < 1000) break;
  }
  const drafts = await db.from("listing_drafts").select("id", { count: "exact", head: true }).eq("owner_id", sellerId);
  if (drafts.error && !/listing_drafts/.test(drafts.error.message)) return { error: drafts.error.message, stats: null };
  stats.drafts = drafts.count ?? 0;
  return { error: "", stats };
}

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "inventory-read", user.id);
  if (limited) return limited;
  if (request.nextUrl.searchParams.get("view") === "dashboard") {
    const dashboard = await loadDashboard(user.id);
    if (dashboard.error && /paused|seller_profiles/.test(dashboard.error)) {
      return NextResponse.json({ ready: false, ...emptyInventoryDashboard() });
    }
    if (dashboard.error || !dashboard.stats) return NextResponse.json({ error: "The inventory totals could not be loaded." }, { status: 500 });
    return NextResponse.json({ ready: true, ...dashboard.stats });
  }
  const filter = parseInventoryFilter(request.nextUrl.searchParams);
  const db = supabaseAdmin();
  const from = (filter.page - 1) * INVENTORY_PAGE_SIZE;
  const to = from + INVENTORY_PAGE_SIZE - 1;
  const listed = await applyInventoryFilter(
    db.from("products").select(columns, { count: "exact" }),
    user.id,
    filter
  ).order("created_at", { ascending: false }).range(from, to);
  if (listed.error && /paused|seller_profiles/.test(listed.error.message)) {
    return NextResponse.json({ ready: false, listings: [], total: 0, page: filter.page, pageSize: INVENTORY_PAGE_SIZE });
  }
  if (listed.error) return NextResponse.json({ error: "The inventory could not be loaded." }, { status: 500 });
  const classification = await loadSellerClassification(user.id);
  const charged = await sellerCommissionRate(user.id, classification.business);
  const listings = (listed.data ?? []).map((row) => {
    const card = Array.isArray(row.catalogue_cards) ? row.catalogue_cards[0] : row.catalogue_cards;
    const status = listingAvailability(row);
    return {
      id: row.id,
      name: row.name,
      game: row.game,
      setName: row.set_name,
      number: row.card_number,
      rarity: row.rarity,
      language: row.language,
      condition: row.condition,
      edition: card?.edition ?? null,
      finish: card?.finish ?? null,
      grader: row.grader,
      grade: row.grade,
      pricePence: row.price_pence,
      feePence: commissionAtRate(row.price_pence, charged.rateBps),
      stock: row.stock,
      sku: row.sku,
      status,
      paused: Boolean(row.paused),
      active: Boolean(row.active),
      imageUrl: displayableImage(row.image_url),
      catalogueId: row.catalogue_id
    };
  });
  return NextResponse.json({
    ready: true,
    listings,
    total: listed.count ?? listings.length,
    page: filter.page,
    pageSize: INVENTORY_PAGE_SIZE
  });
}
