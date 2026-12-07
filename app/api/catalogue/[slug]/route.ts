import { NextRequest, NextResponse } from "next/server";
import { conditionLabel } from "@/lib/catalog";
import { supabaseAdmin } from "@/lib/supabase";

type Sale = { pricePence: number; quantity: number; paidAt: string };

async function completedSales(cardId: string): Promise<Sale[] | null> {
  const db = supabaseAdmin();
  const listed = await db.from("products").select("id").eq("catalogue_id", cardId);
  if (listed.error) return null;
  const ids = (listed.data ?? []).map((row) => row.id);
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

  const sales: Sale[] = [];
  for (const row of items.data ?? []) {
    const order = Array.isArray(row.orders) ? row.orders[0] : row.orders;
    if (!order || order.status !== "paid" || !order.paid_at) continue;
    if ("livemode" in order && order.livemode === false) continue;
    const sellerKey = `${row.order_id}:${row.seller_id ?? "shop"}`;
    if (refunded.has(sellerKey)) continue;
    if (!Number.isInteger(row.unit_price_pence) || row.unit_price_pence <= 0) continue;
    sales.push({ pricePence: row.unit_price_pence, quantity: row.quantity, paidAt: order.paid_at });
  }
  return sales.sort((a, b) => a.paidAt.localeCompare(b.paidAt));
}

export async function GET(_request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const db = supabaseAdmin();
  const card = await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,release_date,slug").eq("slug", slug).maybeSingle();
  if (card.error) {
    if (/catalogue_cards|relation/.test(card.error.message)) return NextResponse.json({ error: "The catalogue is not switched on yet." }, { status: 503 });
    return NextResponse.json({ error: "That card could not be loaded." }, { status: 500 });
  }
  if (!card.data) return NextResponse.json({ error: "That card is not in the catalogue." }, { status: 404 });

  const offers = await db.from("products").select("id,name,game,set_name,card_number,rarity,condition,grader,grade,cert_number,price_pence,image_url,back_image_url,stock,language,seller_id,seller_name,seller_business,postage_size,bundle_size,description").eq("catalogue_id", card.data.id).eq("active", true).gt("stock", 0);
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

  const listings = (offers.data ?? []).map((product) => ({
    ...product,
    condition: conditionLabel(product.condition),
    completed_parcels: completed.get(product.seller_id || "shop") ?? 0
  }));
  const sales = await completedSales(card.data.id);
  const prices = listings.map((product) => product.price_pence);
  return NextResponse.json({
    card: card.data,
    listings,
    lowPence: prices.length ? Math.min(...prices) : null,
    stock: listings.reduce((sum, product) => sum + product.stock, 0),
    sellers: new Set(listings.map((product) => product.seller_id || "shop")).size,
    sales: sales ?? []
  });
}
