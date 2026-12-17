import { SEALED_TRADING_OPEN, sealedPurchaseBlocked, sealedKindLabel } from "@/lib/sealed";
import { parcelQuote, type PackedItem } from "@/lib/shipping";
import { supabaseAdmin } from "@/lib/supabase";

export type SealedOffer = {
  id: string;
  sellerId: string | null;
  sellerName: string;
  condition: string;
  pricePence: number;
  stock: number;
  imageUrl: string | null;
  postageLabel: string;
  postagePence: number;
};

export type PublicSealed = {
  id: string;
  slug: string;
  name: string;
  game: string;
  setName: string;
  language: string;
  edition: string;
  kind: string;
  kindLabel: string;
  releaseDate: string | null;
  barcode: string | null;
  manufacturer: string;
  pack: PackedItem;
  updatedAt: string | null;
  offers: SealedOffer[];
};

type ProductRow = {
  id: string;
  slug: string;
  name: string;
  game: string;
  set_name: string;
  language: string;
  edition: string;
  product_kind: string;
  release_date: string | null;
  barcode: string | null;
  manufacturer: string;
  length_mm: number;
  width_mm: number;
  height_mm: number;
  weight_g: number;
  updated_at: string | null;
};

const PRODUCT_COLUMNS = "id,slug,name,game,set_name,language,edition,product_kind,release_date,barcode,manufacturer,length_mm,width_mm,height_mm,weight_g,updated_at";

export function sealedStorageMissing(message: string) {
  return /sealed_products|sealed_submissions|sealed_product_id|relation|does not exist/i.test(message);
}

/** Fails closed. A lookup error does not leave a sealed product purchasable. */
export async function sealedPurchaseBlockedIds(ids: string[]) {
  if (SEALED_TRADING_OPEN || ids.length === 0) return { blocked: new Set<string>() };
  const db = supabaseAdmin();
  const withLink = await db.from("products").select("id,condition,sealed_product_id,product_type").in("id", ids);
  const loaded = withLink.error && /sealed_product_id|product_type/.test(withLink.error.message)
    ? await db.from("products").select("id,condition").in("id", ids)
    : withLink;
  if (loaded.error || !loaded.data) {
    return { blocked: new Set<string>(), error: "Sealed products could not be checked, so this was not completed." };
  }
  const blocked = new Set<string>();
  for (const row of loaded.data) {
    const link = "sealed_product_id" in row && typeof row.sealed_product_id === "string" ? row.sealed_product_id : null;
    const type = "product_type" in row && typeof row.product_type === "string" ? row.product_type : null;
    if (sealedPurchaseBlocked({ condition: row.condition, sealed_product_id: link, product_type: type })) blocked.add(row.id);
  }
  return { blocked };
}

function packOf(row: ProductRow): PackedItem {
  return { lengthMm: row.length_mm, widthMm: row.width_mm, heightMm: row.height_mm, grams: row.weight_g };
}

function present(row: ProductRow, offers: SealedOffer[]): PublicSealed {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    game: row.game,
    setName: row.set_name,
    language: row.language,
    edition: row.edition,
    kind: row.product_kind,
    kindLabel: sealedKindLabel(row.product_kind),
    releaseDate: row.release_date,
    barcode: row.barcode,
    manufacturer: row.manufacturer,
    pack: packOf(row),
    updatedAt: row.updated_at,
    offers
  };
}

export async function listingPackages(ids: string[]) {
  const packs = new Map<string, PackedItem>();
  const sealedIds = new Map<string, string>();
  if (!ids.length) return { packs, sealedIds };
  const db = supabaseAdmin();
  type ListingPackRow = { id: string; sealed_product_id?: string | null; packed_length_mm?: number | null; packed_width_mm?: number | null; packed_height_mm?: number | null; packed_weight_g?: number | null; pack_stackable?: boolean | null };
  const withPacked = await db.from("products").select("id,sealed_product_id,packed_length_mm,packed_width_mm,packed_height_mm,packed_weight_g,pack_stackable").in("id", ids);
  const linked = withPacked.error && /packed_|pack_stackable/.test(withPacked.error.message)
    ? await db.from("products").select("id,sealed_product_id").in("id", ids)
    : withPacked;
  if (linked.error || !linked.data) return { packs, sealedIds };
  const listingRows = linked.data as ListingPackRow[];
  const pairs = listingRows.flatMap((row) => {
    const sealedId = "sealed_product_id" in row && typeof row.sealed_product_id === "string" ? row.sealed_product_id : "";
    return sealedId ? [[row.id, sealedId, row] as const] : [];
  });
  for (const [listingId, sealedId] of pairs) sealedIds.set(listingId, sealedId);
  if (!pairs.length) return { packs, sealedIds };
  type CataloguePackRow = { id: string; length_mm: number; width_mm: number; height_mm: number; weight_g: number; stackable?: boolean | null; status?: string };
  const catalogueIds = [...new Set(pairs.map((pair) => pair[1]))];
  const withStack = await db.from("sealed_products").select("id,length_mm,width_mm,height_mm,weight_g,stackable,status").in("id", catalogueIds).eq("status", "approved");
  const loaded = withStack.error && /stackable/.test(withStack.error.message)
    ? await db.from("sealed_products").select("id,length_mm,width_mm,height_mm,weight_g,status").in("id", catalogueIds).eq("status", "approved")
    : withStack;
  if (loaded.error || !loaded.data) return { packs, sealedIds };
  const sizes = new Map((loaded.data as CataloguePackRow[]).map((row) => [row.id, row]));
  for (const [listingId, sealedId, listing] of pairs) {
    const size = sizes.get(sealedId);
    if (!size) continue;
    const catalogueStackable = !("stackable" in size) || size.stackable !== false;
    const sellerStackable = !("pack_stackable" in listing) || listing.pack_stackable !== false;
    const pack: PackedItem = {
      lengthMm: size.length_mm,
      widthMm: size.width_mm,
      heightMm: size.height_mm,
      grams: size.weight_g,
      stackable: catalogueStackable && sellerStackable
    };
    if ("packed_length_mm" in listing && listing.packed_length_mm && listing.packed_width_mm && listing.packed_height_mm && listing.packed_weight_g) {
      pack.verifiedLengthMm = listing.packed_length_mm;
      pack.verifiedWidthMm = listing.packed_width_mm;
      pack.verifiedHeightMm = listing.packed_height_mm;
      pack.verifiedGrams = listing.packed_weight_g;
    }
    packs.set(listingId, pack);
  }
  return { packs, sealedIds };
}

export async function listingPacks(ids: string[]) {
  return (await listingPackages(ids)).packs;
}

async function offersFor(ids: string[], packs: Map<string, PackedItem>) {
  const grouped = new Map<string, SealedOffer[]>();
  if (!ids.length) return grouped;
  const db = supabaseAdmin();
  const loaded = await db.from("products").select("id,sealed_product_id,seller_id,seller_name,condition,price_pence,stock,image_url,active,paused").in("sealed_product_id", ids).eq("active", true).gt("stock", 0);
  if (loaded.error || !loaded.data) return grouped;
  for (const row of loaded.data) {
    if (!row.sealed_product_id || row.paused === true) continue;
    const pack = packs.get(row.sealed_product_id);
    const quote = pack ? parcelQuote([{ quantity: 1, unitPricePence: row.price_pence, pack }]) : null;
    const offer: SealedOffer = {
      id: row.id,
      sellerId: row.seller_id,
      sellerName: row.seller_name || "Seller",
      condition: row.condition,
      pricePence: row.price_pence,
      stock: row.stock,
      imageUrl: row.image_url,
      postageLabel: quote?.label ?? "Postage is calculated at checkout",
      postagePence: quote && !quote.outside ? quote.pence : 0
    };
    const list = grouped.get(row.sealed_product_id) ?? [];
    list.push(offer);
    grouped.set(row.sealed_product_id, list);
  }
  for (const list of grouped.values()) list.sort((a, b) => a.pricePence - b.pricePence || a.sellerName.localeCompare(b.sellerName));
  return grouped;
}

export async function searchSealedProducts(filters: { q?: string; game?: string; kind?: string; language?: string; sort?: string }) {
  const db = supabaseAdmin();
  let query = db.from("sealed_products").select(PRODUCT_COLUMNS).eq("status", "approved").limit(200);
  if (filters.game) query = query.eq("game", filters.game);
  if (filters.kind) query = query.eq("product_kind", filters.kind);
  if (filters.language) query = query.eq("language", filters.language);
  const loaded = await query.order("name", { ascending: true });
  if (loaded.error) {
    if (sealedStorageMissing(loaded.error.message) || /fetch failed|ECONNREFUSED|not configured/i.test(loaded.error.message)) {
      return { ready: false, products: [] as PublicSealed[] };
    }
    throw new Error(loaded.error.message);
  }
  const rows = (loaded.data ?? []) as ProductRow[];
  const needle = (filters.q ?? "").trim().toLowerCase();
  const matched = needle
    ? rows.filter((row) => [row.name, row.game, row.set_name, row.language, row.edition, row.manufacturer, row.barcode ?? ""].join(" ").toLowerCase().includes(needle))
    : rows;
  const packs = new Map(matched.map((row) => [row.id, packOf(row)]));
  const offers = await offersFor(matched.map((row) => row.id), packs);
  let products = matched.map((row) => present(row, offers.get(row.id) ?? []));
  const sort = filters.sort || "name";
  products = products.sort((a, b) => {
    if (sort === "newest") return (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
    if (sort === "price-asc" || sort === "price-desc") {
      const left = a.offers[0]?.pricePence ?? Number.MAX_SAFE_INTEGER;
      const right = b.offers[0]?.pricePence ?? Number.MAX_SAFE_INTEGER;
      return sort === "price-asc" ? left - right : right - left;
    }
    return a.name.localeCompare(b.name, "en");
  });
  return { ready: true, products };
}

export async function readSealedProduct(slug: string) {
  if (!/^[a-z0-9-]{1,90}$/.test(slug)) return { ready: true, product: null as PublicSealed | null };
  const db = supabaseAdmin();
  const loaded = await db.from("sealed_products").select(PRODUCT_COLUMNS).eq("slug", slug).eq("status", "approved").maybeSingle();
  if (loaded.error) {
    if (sealedStorageMissing(loaded.error.message)) return { ready: false, product: null };
    throw new Error(loaded.error.message);
  }
  if (!loaded.data) return { ready: true, product: null };
  const row = loaded.data as ProductRow;
  const offers = await offersFor([row.id], new Map([[row.id, packOf(row)]]));
  return { ready: true, product: present(row, offers.get(row.id) ?? []) };
}

export async function readSealedPaths() {
  try {
    const db = supabaseAdmin();
    const loaded = await db.from("sealed_products").select("slug,updated_at").eq("status", "approved").limit(5000);
    if (loaded.error || !loaded.data) return [];
    return loaded.data.flatMap((row) => /^[a-z0-9-]{1,90}$/.test(row.slug) ? [{ path: `/sealed/${row.slug}`, lastModified: row.updated_at }] : []);
  } catch {
    return [];
  }
}
