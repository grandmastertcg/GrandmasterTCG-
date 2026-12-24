import { NextRequest, NextResponse } from "next/server";
import { listingBelongsOnCard } from "@/lib/catalogue-language";
import { presentCatalogueCard } from "@/lib/tcgdex";
import { conditionLabel } from "@/lib/catalog";
import { completedSaleRecord, saleFacts, type CompletedSale } from "@/lib/price-history";
import { enforceRateLimit } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase";
import { applySellerClassification } from "@/lib/seller-classification-store";

async function completedSales(cardId: string): Promise<CompletedSale[] | null> {
  const db = supabaseAdmin();
  const withGrade = await db.from("products").select("id,condition,language,grader,grade").eq("catalogue_id", cardId);
  const listed = withGrade.error && /grader|grade|language|condition/.test(withGrade.error.message)
    ? await db.from("products").select("id,condition").eq("catalogue_id", cardId)
    : withGrade;
  if (listed.error) return null;
  const facts = new Map((listed.data ?? []).map((row) => [row.id, saleFacts(row)]));
  const ids = [...facts.keys()];
  if (!ids.length) return [];

  const withMode = await db.from("order_items").select("product_id,unit_price_pence,quantity,seller_id,order_id,orders!inner(status,paid_at,livemode)").in("product_id", ids);
  const items = withMode.error && /livemode/.test(withMode.error.message)
    ? await db.from("order_items").select("product_id,unit_price_pence,quantity,seller_id,order_id,orders!inner(status,paid_at)").in("product_id", ids)
    : withMode;
  if (items.error) return null;

  const orderIds = [...new Set((items.data ?? []).map((row) => row.order_id).filter(Boolean))];
  const refunded = new Set<string>();
  if (orderIds.length) {
    const parcels = await db.from("shipments").select("order_id,seller_id,refunded_at").in("order_id", orderIds);
    if (!parcels.error) {
      for (const parcel of parcels.data ?? []) {
        if (parcel.refunded_at) refunded.add(`${parcel.order_id}:${parcel.seller_id ?? "shop"}`);
      }
    }
  }

  const sales: CompletedSale[] = [];
  for (const row of items.data ?? []) {
    const order = Array.isArray(row.orders) ? row.orders[0] : row.orders;
    const sellerKey = `${row.order_id}:${row.seller_id ?? "shop"}`;
    const sale = completedSaleRecord({
      status: order?.status ?? null,
      paidAt: order?.paid_at ?? null,
      livemode: order && "livemode" in order && typeof order.livemode === "boolean" ? order.livemode : null,
      refunded: refunded.has(sellerKey),
      pricePence: row.unit_price_pence
    });
    if (!sale) continue;
    const fact = facts.get(row.product_id);
    if (!fact) continue;
    sales.push({ pricePence: sale.pricePence, quantity: row.quantity, paidAt: sale.paidAt, ...fact });
  }
  return sales.sort((a, b) => a.paidAt.localeCompare(b.paidAt));
}

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const limited = await enforceRateLimit(request, "market-read");
  if (limited) return limited;
  const { slug } = await context.params;
  const db = supabaseAdmin();
  const withLanguage = await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,release_date,slug,language").eq("slug", slug).maybeSingle();
  const card = withLanguage.error && /language/.test(withLanguage.error.message)
    ? await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,release_date,slug").eq("slug", slug).maybeSingle()
    : withLanguage;
  if (card.error) {
    if (/catalogue_cards|relation/.test(card.error.message)) return NextResponse.json({ error: "The catalogue is not switched on yet." }, { status: 503 });
    return NextResponse.json({ error: "That card could not be loaded." }, { status: 500 });
  }
  if (!card.data) return NextResponse.json({ error: "That card is not in the catalogue." }, { status: 404 });

  const params = request.nextUrl.searchParams;
  const offerPage = Math.max(1, Number(params.get("page")) || 1);
  const offerPageSize = Number(params.get("size")) === 48 ? 48 : 24;
  const offerSort = ["price", "condition", "grade", "newest"].includes(params.get("sort") || "") ? params.get("sort") : "price";
  const minPounds = Number(params.get("min"));
  const maxPounds = Number(params.get("max"));
  const searched = await db.rpc("market_search", {
    payload: {
      catalogue: card.data.id,
      offerPage,
      offerPageSize,
      offerSort,
      offerCondition: params.get("condition") || null,
      offerLanguage: params.get("language") || null,
      offerGrader: params.get("grader") || null,
      offerGrade: params.get("grade") || null,
      offerMinPence: Number.isFinite(minPounds) && params.get("min") ? Math.round(minPounds * 100) : null,
      offerMaxPence: Number.isFinite(maxPounds) && params.get("max") ? Math.round(maxPounds * 100) : null
    }
  });
  const searchMissing = Boolean(searched.error && /market_search|does not exist|schema cache|could not find/i.test(searched.error.message));
  if (searched.error && !searchMissing) return NextResponse.json({ error: "The listings could not be loaded." }, { status: 500 });
  if (!searched.error && Array.isArray(searched.data?.offers)) {
    const pageOffers = searched.data.offers as Array<{ seller_id?: string | null; condition?: string }>;
    const counts = await db.from("shipments").select("seller_id,seller_key").is("refunded_at", null).or("received_at.not.is.null,delivered_at.not.is.null,transfer_id.not.is.null,released_at.not.is.null");
    const completed = new Map<string, number>();
    if (!counts.error) {
      for (const row of counts.data ?? []) {
        const key = row.seller_id || (row.seller_key === "shop" ? "shop" : "");
        if (!key) continue;
        completed.set(key, (completed.get(key) ?? 0) + 1);
      }
    }
    const listings = await applySellerClassification(pageOffers.map((product) => ({
      ...product,
      condition: conditionLabel(product.condition || ""),
      completed_parcels: completed.get(product.seller_id || "shop") ?? 0
    })));
    const sales = await completedSales(card.data.id);
    return NextResponse.json({
      card: presentCatalogueCard(card.data),
      listings,
      lowPence: searched.data.totalOffers ? searched.data.low : null,
      stock: searched.data.stock ?? 0,
      sellers: searched.data.sellers ?? 0,
      totalOffers: searched.data.totalOffers ?? listings.length,
      page: searched.data.page ?? offerPage,
      pageSize: searched.data.pageSize ?? offerPageSize,
      sales: sales ?? []
    });
  }

  const withPause = await db.from("products").select("id,name,game,set_name,card_number,rarity,condition,grader,grade,cert_number,price_pence,image_url,back_image_url,stock,language,seller_id,seller_name,seller_business,postage_size,bundle_size,description").eq("catalogue_id", card.data.id).eq("active", true).eq("paused", false).gt("stock", 0);
  const offers = withPause.error && /paused/.test(withPause.error.message)
    ? await db.from("products").select("id,name,game,set_name,card_number,rarity,condition,grader,grade,cert_number,price_pence,image_url,back_image_url,stock,language,seller_id,seller_name,seller_business,postage_size,bundle_size,description").eq("catalogue_id", card.data.id).eq("active", true).gt("stock", 0)
    : withPause;
  if (offers.error) return NextResponse.json({ error: "The listings could not be loaded." }, { status: 500 });

  const counts = await db.from("shipments").select("seller_id,seller_key").is("refunded_at", null).or("received_at.not.is.null,delivered_at.not.is.null,transfer_id.not.is.null,released_at.not.is.null");
  const completed = new Map<string, number>();
  if (!counts.error) {
    for (const row of counts.data ?? []) {
      const key = row.seller_id || (row.seller_key === "shop" ? "shop" : "");
      if (!key) continue;
      completed.set(key, (completed.get(key) ?? 0) + 1);
    }
  }

  const away = await db.from("seller_profiles").select("seller_id").eq("vacation", true);
  const hiddenSellers = new Set((away.error ? [] : away.data ?? []).map((row) => row.seller_id));
  const cardLanguage = "language" in card.data && (typeof card.data.language === "string" || card.data.language == null) ? card.data.language : undefined;
  const offered = (offers.data ?? []).filter((product) => !product.seller_id || !hiddenSellers.has(product.seller_id));
  const visibleOffers = cardLanguage === undefined
    ? offered
    : offered.filter((product) => listingBelongsOnCard(cardLanguage, product.language));
  const listings = await applySellerClassification(visibleOffers.map((product) => ({
    ...product,
    condition: conditionLabel(product.condition),
    completed_parcels: completed.get(product.seller_id || "shop") ?? 0
  })));
  const sales = await completedSales(card.data.id);
  const prices = listings.map((product) => product.price_pence);
  return NextResponse.json({
    card: presentCatalogueCard(card.data),
    listings,
    totalOffers: listings.length,
    page: 1,
    pageSize: listings.length || 24,
    lowPence: prices.length ? Math.min(...prices) : null,
    stock: listings.reduce((sum, product) => sum + product.stock, 0),
    sellers: new Set(listings.map((product) => product.seller_id || "shop")).size,
    sales: sales ?? []
  });
}
