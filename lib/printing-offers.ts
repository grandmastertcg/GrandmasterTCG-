import { offerMatchesPrinting, type OfferIdentity } from "@/lib/collection";
import { sameCatalogueLanguage } from "@/lib/market-query";
import { bundleSize, parcelQuote } from "@/lib/shipping";
import { saleCondition } from "@/lib/catalog";
import { applySellerClassification } from "@/lib/seller-classification-store";
import { supabaseAdmin } from "@/lib/supabase";

export type PrintingOffer = {
  id: string;
  name: string;
  seller_id: string | null;
  seller_name: string | null;
  seller_kind?: "private" | "business" | "unresolved" | null;
  seller_business?: boolean | null;
  condition: string;
  language: string | null;
  finish: string | null;
  edition: string | null;
  stock: number;
  price_pence: number;
  postage_size: string | null;
  bundle_size: number | null;
  completed_parcels?: number;
  image_url: string | null;
  postagePence: number;
  postageLabel: string;
};

type ListingIdentity = {
  id: string;
  name: string;
  game: string;
  set_name: string | null;
  card_number: string | null;
  language: string | null;
  edition: string | null;
  finish: string | null;
  catalogue_id: string | null;
  catalogue_language?: string | null;
  condition: string;
};

function recorded(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** A blank edition stays "Not recorded". Only an explicit catalogue value such as "No special edition" is shown as confirmed. */
export function editionLabel(value: string | null | undefined) {
  return recorded(value) || "Not recorded";
}

export function listingIdentity(listing: ListingIdentity): OfferIdentity {
  const catalogueId = listing.catalogue_id;
  const verified = Boolean(catalogueId && sameCatalogueLanguage(listing.catalogue_language, listing.language));
  return {
    catalogueId,
    catalogueVerified: verified,
    game: recorded(listing.game),
    setName: recorded(listing.set_name),
    cardNumber: recorded(listing.card_number),
    language: recorded(listing.language),
    edition: recorded(listing.edition),
    finish: recorded(listing.finish),
    condition: recorded(listing.condition)
  };
}

/** Other sellers are compared only for the same confirmed printing. A missing finish is not guessed. */
export function printingIsComparable(identity: OfferIdentity) {
  if (identity.catalogueVerified && identity.catalogueId) return true;
  return [identity.game, identity.setName, identity.cardNumber, identity.language, identity.edition, identity.finish].every(Boolean);
}

function postageFor(offer: { postage_size: string | null; price_pence: number; condition: string; bundle_size: number | null }) {
  return parcelQuote([{
    postageSize: offer.postage_size,
    quantity: 1,
    unitPricePence: offer.price_pence,
    graded: saleCondition(offer.condition) == null,
    cardsInListing: bundleSize(offer.bundle_size)
  }]);
}

async function parcelCounts(sellerIds: string[]) {
  if (sellerIds.length === 0) return new Map<string, number>();
  const loaded = await supabaseAdmin().from("shipments").select("seller_id,seller_key").is("refunded_at", null).or("received_at.not.is.null,delivered_at.not.is.null,transfer_id.not.is.null,released_at.not.is.null").in("seller_id", sellerIds);
  if (loaded.error) return new Map<string, number>();
  const counts = new Map<string, number>();
  for (const row of loaded.data ?? []) {
    const key = row.seller_id || (row.seller_key === "shop" ? "shop" : "");
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export async function loadEquivalentOffers(listing: ListingIdentity): Promise<{ comparable: boolean; reason: string; offers: PrintingOffer[] }> {
  const wanted = listingIdentity(listing);
  if (!printingIsComparable(wanted)) {
    return {
      comparable: false,
      reason: "This printing is not fully recorded, so other sellers are not compared. The shop does not guess a missing finish, edition or language.",
      offers: []
    };
  }

  let query = supabaseAdmin()
    .from("products")
    .select("id,name,game,set_name,card_number,language,condition,price_pence,stock,seller_id,seller_name,seller_business,postage_size,bundle_size,image_url,catalogue_id,active,paused,catalogue_cards(language,finish,edition)")
    .eq("active", true)
    .gt("stock", 0)
    .neq("id", listing.id)
    .limit(24);
  query = query.eq("paused", false);
  if (wanted.catalogueVerified && wanted.catalogueId) query = query.eq("catalogue_id", wanted.catalogueId);
  else query = query.eq("game", wanted.game).eq("set_name", wanted.setName).eq("card_number", wanted.cardNumber).eq("language", wanted.language);

  const loaded = await query;
  if (loaded.error) {
    const retry = loaded.error.message && /paused/.test(loaded.error.message)
      ? await supabaseAdmin()
        .from("products")
        .select("id,name,game,set_name,card_number,language,condition,price_pence,stock,seller_id,seller_name,seller_business,postage_size,bundle_size,image_url,catalogue_id,active,catalogue_cards(language,finish,edition)")
        .eq("active", true)
        .gt("stock", 0)
        .neq("id", listing.id)
        .limit(24)
      : loaded;
    if (retry.error) return { comparable: true, reason: "Other sellers could not be loaded.", offers: [] };
    return finishOffers(wanted, (retry.data ?? []) as Record<string, unknown>[]);
  }
  return finishOffers(wanted, (loaded.data ?? []) as Record<string, unknown>[]);
}

async function finishOffers(wanted: OfferIdentity, rows: Record<string, unknown>[]) {
  const sellerIds = [...new Set(rows.flatMap((row) => row.seller_id ? [String(row.seller_id)] : []))];
  const away = sellerIds.length
    ? await supabaseAdmin().from("seller_profiles").select("seller_id").in("seller_id", sellerIds).eq("vacation", true)
    : { data: [], error: null };
  const awayIds = new Set((away.data ?? []).map((row) => row.seller_id));
  const matched = rows.flatMap((row) => {
    const catalogue = Array.isArray(row.catalogue_cards) ? row.catalogue_cards[0] as { language?: string | null; finish?: string | null; edition?: string | null } | undefined : row.catalogue_cards as { language?: string | null; finish?: string | null; edition?: string | null } | null;
    const offer: OfferIdentity = {
      catalogueId: row.catalogue_id ? String(row.catalogue_id) : null,
      catalogueVerified: Boolean(row.catalogue_id && sameCatalogueLanguage(catalogue?.language, String(row.language ?? ""))),
      game: String(row.game ?? ""),
      setName: String(row.set_name ?? ""),
      cardNumber: String(row.card_number ?? ""),
      language: String(row.language ?? ""),
      edition: String(catalogue?.edition ?? ""),
      finish: String(catalogue?.finish ?? ""),
      condition: String(row.condition ?? "")
    };
    if (row.seller_id && awayIds.has(String(row.seller_id))) return [];
    if (!offerMatchesPrinting(wanted, offer)) return [];
    const quote = postageFor({
      postage_size: row.postage_size ? String(row.postage_size) : null,
      price_pence: Number(row.price_pence) || 0,
      condition: String(row.condition ?? ""),
      bundle_size: row.bundle_size == null ? null : Number(row.bundle_size)
    });
    return [{
      id: String(row.id),
      name: String(row.name ?? ""),
      seller_id: row.seller_id ? String(row.seller_id) : null,
      seller_name: row.seller_name ? String(row.seller_name) : null,
      seller_business: row.seller_business === true,
      condition: String(row.condition ?? ""),
      language: row.language ? String(row.language) : null,
      finish: offer.finish || null,
      edition: offer.edition || null,
      stock: Number(row.stock) || 0,
      price_pence: Number(row.price_pence) || 0,
      postage_size: row.postage_size ? String(row.postage_size) : null,
      bundle_size: row.bundle_size == null ? null : Number(row.bundle_size),
      image_url: row.image_url ? String(row.image_url) : null,
      postagePence: quote.pence,
      postageLabel: quote.label
    } satisfies PrintingOffer];
  });
  const classified = await applySellerClassification(matched);
  const counts = await parcelCounts(classified.flatMap((offer) => offer.seller_id ? [offer.seller_id] : []));
  return {
    comparable: true,
    reason: classified.length ? "These listings are the same confirmed printing. Different conditions stay on separate rows." : "No other seller has this confirmed printing listed.",
    offers: classified
      .map((offer) => ({ ...offer, completed_parcels: counts.get(offer.seller_id || "shop") ?? 0 }))
      .sort((left, right) => left.price_pence - right.price_pence || left.condition.localeCompare(right.condition))
  };
}
