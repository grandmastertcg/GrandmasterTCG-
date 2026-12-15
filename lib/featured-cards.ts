import { cache } from "react";
import { offerStorageMissing } from "@/lib/offers";
import { supabaseAdmin } from "@/lib/supabase";
import { displayableImage } from "@/lib/tcgdex";

export const FEATURED_LIMIT = 6;

export type FeaturedSource = {
  id: string;
  sellerKey: string;
  createdAt: string;
  imageUrl: string | null;
  stock: number;
  active: boolean;
  paused: boolean;
  vacation: boolean;
};

export type FeaturedCard = {
  id: string;
  name: string;
  game: string;
  set_name: string | null;
  card_number: string | null;
  condition: string | null;
  language: string | null;
  price_pence: number;
  image_url: string;
};

type ProductRow = {
  id: string;
  name: string;
  game: string;
  set_name: string | null;
  card_number: string | null;
  condition: string | null;
  language: string | null;
  price_pence: number;
  image_url: string | null;
  stock: number;
  seller_id: string | null;
  active: boolean;
  paused?: boolean;
  created_at: string | null;
};

/** Arrows and dots are only useful when a buyer can move to another card. */
export function featuredControls(count: number) {
  return count > 1;
}

function rotate<T>(items: T[], offset: number) {
  if (items.length < 2) return items;
  const index = ((offset % items.length) + items.length) % items.length;
  return [...items.slice(index), ...items.slice(0, index)];
}

function eligible(row: FeaturedSource) {
  return row.active && !row.paused && !row.vacation && row.stock > 0 && displayableImage(row.imageUrl) === row.imageUrl && Boolean(row.imageUrl);
}

/**
 * Up to six listings that are still for sale, each with the seller's own photograph.
 * Sellers are taken in turn. The starting seller and the starting card move on with the UTC day,
 * so the same shop does not stay in front.
 */
export function chooseFeatured<T extends FeaturedSource>(rows: T[], day: number, limit = FEATURED_LIMIT): T[] {
  const seen = new Set<string>();
  const bySeller = new Map<string, T[]>();
  for (const row of rows) {
    if (seen.has(row.id) || !eligible(row)) continue;
    seen.add(row.id);
    const list = bySeller.get(row.sellerKey) ?? [];
    list.push(row);
    bySeller.set(row.sellerKey, list);
  }
  for (const list of bySeller.values()) {
    list.sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id));
  }
  const sellers = rotate([...bySeller.keys()].sort(), day);
  const queues = new Map(sellers.map((seller) => [seller, rotate(bySeller.get(seller) ?? [], day)]));
  const picked: T[] = [];
  let round = 0;
  while (picked.length < limit) {
    let added = false;
    for (const seller of sellers) {
      const queue = queues.get(seller) ?? [];
      if (round >= queue.length) continue;
      picked.push(queue[round]);
      added = true;
      if (picked.length === limit) break;
    }
    if (!added) break;
    round += 1;
  }
  return picked;
}

function utcDay(now: Date) {
  return Math.floor(now.getTime() / 86_400_000);
}

function missingColumn(message: string) {
  return /paused|seller_profiles|vacation|does not exist|schema cache|could not find/i.test(message);
}

const loadFeaturedForDay = cache(async (day: number): Promise<FeaturedCard[]> => {
  try {
    const db = supabaseAdmin();
    const detailed = await db
      .from("products")
      .select("id,name,game,set_name,card_number,condition,language,price_pence,image_url,stock,seller_id,active,paused,created_at")
      .eq("active", true)
      .eq("paused", false)
      .gt("stock", 0)
      .not("image_url", "is", null)
      .neq("image_url", "")
      .order("created_at", { ascending: false })
      .limit(180);
    const plain = detailed.error && missingColumn(detailed.error.message)
      ? await db
        .from("products")
        .select("id,name,game,set_name,card_number,condition,language,price_pence,image_url,stock,seller_id,active,created_at")
        .eq("active", true)
        .gt("stock", 0)
        .not("image_url", "is", null)
        .neq("image_url", "")
        .order("created_at", { ascending: false })
        .limit(180)
      : detailed;
    if (plain.error || !plain.data) return [];
    const products = plain.data as ProductRow[];
    const sellerIds = [...new Set(products.flatMap((row) => row.seller_id ? [row.seller_id] : []))];
    const [away, holds] = await Promise.all([
      sellerIds.length
        ? db.from("seller_profiles").select("seller_id").in("seller_id", sellerIds).eq("vacation", true)
        : Promise.resolve({ data: [], error: null }),
      db.rpc("market_hold_counts")
    ]);
    if (away.error && !missingColumn(away.error.message)) return [];
    if (holds.error && !offerStorageMissing(holds.error.message) && !missingColumn(holds.error.message)) return [];
    const awayIds = new Set((away.error ? [] : away.data ?? []).flatMap((row) => row.seller_id ? [row.seller_id] : []));
    const held = new Map<string, number>();
    if (!holds.error && Array.isArray(holds.data)) {
      for (const row of holds.data as { listing_id?: string; holds?: number }[]) {
        if (row.listing_id && Number.isInteger(row.holds)) held.set(row.listing_id, row.holds ?? 0);
      }
    }
    const sources = products.flatMap((row) => {
      if (!Number.isInteger(row.price_pence) || row.price_pence < 0) return [];
      const available = row.stock - (held.get(row.id) ?? 0);
      return [{
        id: row.id,
        sellerKey: row.seller_id || "shop",
        createdAt: row.created_at ?? "",
        imageUrl: row.image_url,
        stock: available,
        active: row.active !== false,
        paused: row.paused === true,
        vacation: Boolean(row.seller_id && awayIds.has(row.seller_id)),
        name: row.name,
        game: row.game,
        set_name: row.set_name,
        card_number: row.card_number,
        condition: row.condition,
        language: row.language,
        price_pence: row.price_pence
      }];
    });
    return chooseFeatured(sources, day).flatMap((row) => {
      const image = displayableImage(row.imageUrl);
      if (!image) return [];
      return [{
        id: row.id,
        name: row.name,
        game: row.game,
        set_name: row.set_name,
        card_number: row.card_number,
        condition: row.condition,
        language: row.language,
        price_pence: row.price_pence,
        image_url: image
      }];
    });
  } catch {
    return [];
  }
});

export function loadFeaturedCards(now = new Date()) {
  return loadFeaturedForDay(utcDay(now));
}
