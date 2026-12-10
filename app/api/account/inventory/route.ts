import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { enforceRateLimit } from "@/lib/rate-limit";
import { applyInventoryFilter } from "@/lib/seller-inventory";
import { commissionOnSale } from "@/lib/commission";
import { INVENTORY_PAGE_SIZE, listingAvailability, parseInventoryFilter } from "@/lib/seller-tools";

const columns = "id,name,game,set_name,card_number,rarity,language,condition,grader,grade,price_pence,stock,sku,active,paused,image_url,back_image_url,catalogue_id,created_at,catalogue_cards(finish,edition)";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "inventory-read", user.id);
  if (limited) return limited;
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
      feePence: commissionOnSale(row.price_pence),
      stock: row.stock,
      sku: row.sku,
      status,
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
