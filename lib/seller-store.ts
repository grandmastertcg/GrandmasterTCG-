import { supabaseAdmin } from "@/lib/supabase";
import { sellerPath } from "@/lib/seo";
import { sellerSlug } from "@/lib/seller-tools";
import { paidCardSaleCount } from "@/lib/trust";
import { loadPublicReputation } from "@/lib/trust-store";
import { loadSellerClassification } from "@/lib/seller-classification-store";

const listingColumns = "id,name,game,set_name,card_number,language,condition,price_pence,stock,image_url,created_at";

type Db = ReturnType<typeof supabaseAdmin>;

type ShopRecord = {
  sellerId: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  vacation: boolean;
  business: boolean;
  legalName: string | null;
  address: string | null;
  contact: string | null;
  updatedAt: string | null;
};

async function listingSellers(db: Db) {
  const rows = await db.from("products").select("seller_id,seller_name,seller_business,created_at").eq("active", true).not("seller_id", "is", null).limit(5000);
  if (rows.error) return [];
  const byId = new Map<string, { sellerId: string; name: string; slug: string; business: boolean; updatedAt: string | null }>();
  for (const row of rows.data ?? []) {
    const sellerId = typeof row.seller_id === "string" ? row.seller_id : "";
    const name = String(row.seller_name ?? "").trim();
    const slug = sellerSlug(name);
    if (!sellerId || !name || !slug) continue;
    const current = byId.get(sellerId);
    if (!current) {
      byId.set(sellerId, {
        sellerId,
        name,
        slug,
        business: row.seller_business === true,
        updatedAt: row.created_at ?? null
      });
    }
  }
  return [...byId.values()];
}

function uniqueListingSeller(sellers: { sellerId: string; name: string; slug: string; business: boolean; updatedAt: string | null }[], slug: string) {
  const matches = sellers.filter((row) => row.slug === slug);
  const ids = new Set(matches.map((row) => row.sellerId));
  if (ids.size !== 1) return null;
  return matches[0] ?? null;
}

async function shopFromSlug(db: Db, slug: string): Promise<ShopRecord | null> {
  const profile = await db.from("seller_profiles").select("seller_id,display_name,slug,description,image_url,vacation,seller_business,business_legal_name,business_address,business_contact,updated_at").eq("slug", slug).maybeSingle();
  if (!profile.error && profile.data) {
    return {
      sellerId: profile.data.seller_id,
      name: profile.data.display_name,
      slug: profile.data.slug,
      description: profile.data.description,
      imageUrl: profile.data.image_url,
      vacation: profile.data.vacation === true,
      business: profile.data.seller_business === true,
      legalName: profile.data.seller_business ? profile.data.business_legal_name : null,
      address: profile.data.seller_business ? profile.data.business_address : null,
      contact: profile.data.seller_business ? profile.data.business_contact : null,
      updatedAt: profile.data.updated_at
    };
  }
  const listing = uniqueListingSeller(await listingSellers(db), slug);
  if (!listing) return null;
  const named = await db.from("seller_profiles").select("seller_id,display_name,slug,description,image_url,vacation,seller_business,business_legal_name,business_address,business_contact,updated_at").eq("seller_id", listing.sellerId).maybeSingle();
  if (!named.error && named.data) {
    return {
      sellerId: named.data.seller_id,
      name: named.data.display_name,
      slug: named.data.slug,
      description: named.data.description,
      imageUrl: named.data.image_url,
      vacation: named.data.vacation === true,
      business: named.data.seller_business === true,
      legalName: named.data.seller_business ? named.data.business_legal_name : null,
      address: named.data.seller_business ? named.data.business_address : null,
      contact: named.data.seller_business ? named.data.business_contact : null,
      updatedAt: named.data.updated_at
    };
  }
  return {
    sellerId: listing.sellerId,
    name: listing.name,
    slug: listing.slug,
    description: "",
    imageUrl: null,
    vacation: false,
    business: listing.business,
    legalName: null,
    address: null,
    contact: null,
    updatedAt: listing.updatedAt
  };
}

export async function readSellerPaths() {
  try {
    const db = supabaseAdmin();
    const rows = await db.from("seller_profiles").select("slug,updated_at").order("slug").limit(5000);
    const paths = new Map<string, { path: string; lastModified: string | null }>();
    if (!rows.error) {
      for (const row of rows.data ?? []) {
        if (row.slug) paths.set(row.slug, { path: sellerPath(row.slug), lastModified: row.updated_at });
      }
    }
    const listings = await listingSellers(db);
    const slugCounts = new Map<string, number>();
    for (const row of listings) slugCounts.set(row.slug, (slugCounts.get(row.slug) ?? 0) + 1);
    for (const row of listings) {
      if ((slugCounts.get(row.slug) ?? 0) !== 1) continue;
      if (!paths.has(row.slug)) paths.set(row.slug, { path: sellerPath(row.slug), lastModified: row.updatedAt });
    }
    return [...paths.values()];
  } catch {
    return [];
  }
}

export async function publicSellerHref(sellerId: string | null | undefined, sellerName: string | null | undefined) {
  try {
    const db = supabaseAdmin();
    if (sellerId) {
      const profile = await db.from("seller_profiles").select("slug").eq("seller_id", sellerId).maybeSingle();
      if (!profile.error && profile.data?.slug) return sellerPath(profile.data.slug);
    }
    const slug = sellerName ? sellerSlug(sellerName) : null;
    if (!slug) return null;
    const unique = uniqueListingSeller(await listingSellers(db), slug);
    if (!unique) return null;
    if (sellerId && unique.sellerId !== sellerId) return null;
    return sellerPath(slug);
  } catch {
    return null;
  }
}

export async function loadSellerStore(slug: string, query: { q?: string; game?: string; page?: number }) {
  const db = supabaseAdmin();
  const shop = await shopFromSlug(db, slug);
  if (!shop) return null;
  const sellerId = shop.sellerId;
  const page = query.page && query.page > 0 ? query.page : 1;
  const from = (page - 1) * 24;
  let listings = db.from("products").select(listingColumns, { count: "exact" }).eq("seller_id", sellerId).eq("active", true).eq("paused", false).gt("stock", 0);
  if (query.game) listings = listings.eq("game", query.game);
  if (query.q) {
    const safe = query.q.replace(/[%_,]/g, "").slice(0, 80);
    if (safe) listings = listings.or(`name.ilike.%${safe}%,set_name.ilike.%${safe}%,card_number.ilike.%${safe}%`);
  }
  const visible = shop.vacation
    ? { data: [], count: 0, error: null }
    : await listings.order("created_at", { ascending: false }).range(from, from + 23);
  const waiting = await db.from("products").select("id", { count: "exact", head: true }).eq("seller_id", sellerId).eq("active", true).eq("paused", false).gt("stock", 0);
  const sales = await db.from("order_items").select("order_id, quantity, orders!inner(status)").eq("seller_id", sellerId).eq("orders.status", "paid");
  const refunded = await db.from("shipments").select("order_id").eq("seller_id", sellerId).not("refunded_at", "is", null);
  const refundedOrders = new Set((refunded.data ?? []).map((row) => row.order_id));
  const completedSales = sales.error ? 0 : paidCardSaleCount(sales.data ?? [], refundedOrders);
  const reputation = await loadPublicReputation(sellerId).catch(() => null);
  const classification = await loadSellerClassification(sellerId);
  return {
    name: shop.name,
    path: sellerPath(slug),
    description: shop.description,
    imageUrl: shop.imageUrl,
    vacation: shop.vacation,
    business: classification.business,
    kind: classification.kind,
    conflict: classification.conflict,
    legalName: classification.legalName,
    address: classification.address,
    contact: classification.contact,
    updatedAt: shop.updatedAt,
    activeListings: waiting.count ?? 0,
    completedSales,
    reputation,
    listings: visible.error ? [] : (visible.data ?? []),
    total: shop.vacation ? 0 : (visible.count ?? 0),
    page
  };
}
