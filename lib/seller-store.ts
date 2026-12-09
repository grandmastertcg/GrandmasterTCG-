import { supabaseAdmin } from "@/lib/supabase";
import { sellerPath } from "@/lib/seo";
import { loadPublicReputation } from "@/lib/trust-store";

const listingColumns = "id,name,game,set_name,card_number,language,condition,price_pence,stock,image_url,created_at";

export async function readSellerPaths() {
  try {
    const db = supabaseAdmin();
    const rows = await db.from("seller_profiles").select("slug,updated_at").order("slug").limit(5000);
    if (rows.error) return [];
    return (rows.data ?? []).flatMap((row) => row.slug ? [{ path: sellerPath(row.slug), lastModified: row.updated_at }] : []);
  } catch {
    return [];
  }
}

export async function loadSellerStore(slug: string, query: { q?: string; game?: string; page?: number }) {
  const db = supabaseAdmin();
  const profile = await db.from("seller_profiles").select("seller_id,display_name,slug,description,image_url,vacation,seller_business,business_legal_name,business_address,business_contact,updated_at").eq("slug", slug).maybeSingle();
  if (profile.error || !profile.data) return null;
  const sellerId = profile.data.seller_id;
  const page = query.page && query.page > 0 ? query.page : 1;
  const from = (page - 1) * 24;
  let listings = db.from("products").select(listingColumns, { count: "exact" }).eq("seller_id", sellerId).eq("active", true).eq("paused", false).gt("stock", 0);
  if (query.game) listings = listings.eq("game", query.game);
  if (query.q) {
    const safe = query.q.replace(/[%_,]/g, "").slice(0, 80);
    if (safe) listings = listings.or(`name.ilike.%${safe}%,set_name.ilike.%${safe}%,card_number.ilike.%${safe}%`);
  }
  const visible = profile.data.vacation
    ? { data: [], count: 0, error: null }
    : await listings.order("created_at", { ascending: false }).range(from, from + 23);
  const waiting = await db.from("products").select("id", { count: "exact", head: true }).eq("seller_id", sellerId).eq("active", true).eq("paused", false).gt("stock", 0);
  const sales = await db.from("order_items").select("order_id, orders!inner(status)").eq("seller_id", sellerId).eq("orders.status", "paid");
  const refunded = await db.from("shipments").select("order_id").eq("seller_id", sellerId).not("refunded_at", "is", null);
  const refundedOrders = new Set((refunded.data ?? []).map((row) => row.order_id));
  const completedSales = sales.error ? 0 : (sales.data ?? []).filter((row) => !refundedOrders.has(row.order_id)).length;
  const reputation = await loadPublicReputation(sellerId).catch(() => null);
  return {
    name: profile.data.display_name,
    path: sellerPath(profile.data.slug),
    description: profile.data.description,
    imageUrl: profile.data.image_url,
    vacation: profile.data.vacation,
    business: profile.data.seller_business,
    legalName: profile.data.seller_business ? profile.data.business_legal_name : null,
    address: profile.data.seller_business ? profile.data.business_address : null,
    contact: profile.data.seller_business ? profile.data.business_contact : null,
    updatedAt: profile.data.updated_at,
    activeListings: waiting.count ?? 0,
    completedSales,
    reputation,
    listings: visible.error ? [] : (visible.data ?? []),
    total: profile.data.vacation ? 0 : (visible.count ?? 0),
    page
  };
}
