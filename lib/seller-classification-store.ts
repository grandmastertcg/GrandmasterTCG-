import { supabaseAdmin } from "@/lib/supabase";
import { LISTING_CLASSIFICATION_CONFLICT, checkoutSellerBusiness, classifySeller, listingMatchesShop, type SellerClassification, type SellerIdentity } from "@/lib/seller-classification";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ProfileRow = {
  seller_id: string;
  seller_business: boolean | null;
  business_legal_name: string | null;
  business_address: string | null;
  business_contact: string | null;
};

type ListingRow = {
  seller_id: string | null;
  seller_business: boolean | null;
  business_legal_name: string | null;
  business_address: string | null;
  business_contact: string | null;
};

function identityOf(row: { business_legal_name?: string | null; business_address?: string | null; business_contact?: string | null }): SellerIdentity {
  return {
    legalName: row.business_legal_name ?? null,
    address: row.business_address ?? null,
    contact: row.business_contact ?? null
  };
}

export async function loadSellerClassifications(sellerIds: Array<string | null | undefined>) {
  const ids = [...new Set(sellerIds.filter((id): id is string => Boolean(id && UUID.test(id))))];
  const found = new Map<string, SellerClassification>();
  if (!ids.length) return found;
  const db = supabaseAdmin();
  const profiles = await db.from("seller_profiles").select("seller_id,seller_business,business_legal_name,business_address,business_contact").in("seller_id", ids);
  const listings = await db.from("products").select("seller_id,seller_business,business_legal_name,business_address,business_contact").in("seller_id", ids).eq("active", true).limit(5000);
  const profileById = new Map<string, ProfileRow>();
  if (!profiles.error) {
    for (const row of (profiles.data ?? []) as ProfileRow[]) profileById.set(row.seller_id, row);
  }
  const listingsById = new Map<string, ListingRow[]>();
  if (!listings.error) {
    for (const row of (listings.data ?? []) as ListingRow[]) {
      if (!row.seller_id) continue;
      const list = listingsById.get(row.seller_id) ?? [];
      list.push(row);
      listingsById.set(row.seller_id, list);
    }
  }
  for (const id of ids) {
    const profile = profileById.get(id);
    const rows = listingsById.get(id) ?? [];
    found.set(id, classifySeller({
      profileBusiness: profile ? profile.seller_business === true : null,
      listingFlags: rows.map((row) => row.seller_business === true),
      profileIdentity: profile ? identityOf(profile) : null,
      listingIdentities: rows.filter((row) => row.seller_business === true).map(identityOf)
    }));
  }
  return found;
}

export async function loadSellerClassification(sellerId: string | null | undefined) {
  if (!sellerId) return classifySeller({ profileBusiness: null, listingFlags: [] });
  const found = await loadSellerClassifications([sellerId]);
  return found.get(sellerId) ?? classifySeller({ profileBusiness: null, listingFlags: [] });
}

export async function listingTypeAllowed(sellerId: string, listingBusiness: boolean) {
  const classification = await loadSellerClassification(sellerId);
  if (!listingMatchesShop(classification.kind, listingBusiness)) {
    return { ok: false as const, classification, error: LISTING_CLASSIFICATION_CONFLICT };
  }
  return { ok: true as const, classification };
}

export async function listingUpdateAllowed(sellerId: string, currentBusiness: boolean, requestedBusiness: boolean | undefined) {
  if (requestedBusiness === undefined || requestedBusiness === currentBusiness) {
    return { ok: true as const, classification: await loadSellerClassification(sellerId) };
  }
  return listingTypeAllowed(sellerId, requestedBusiness);
}

export async function listClassificationConflicts() {
  const db = supabaseAdmin();
  const profiles = await db.from("seller_profiles").select("seller_id,seller_business").limit(5000);
  const listings = await db.from("products").select("seller_id,seller_business").eq("active", true).limit(5000);
  const ids = new Set<string>();
  if (!profiles.error) {
    for (const row of profiles.data ?? []) if (row.seller_id) ids.add(row.seller_id);
  }
  if (!listings.error) {
    for (const row of listings.data ?? []) if (row.seller_id) ids.add(row.seller_id);
  }
  const classified = await loadSellerClassifications([...ids]);
  const listingCount = new Map<string, number>();
  if (!listings.error) {
    for (const row of listings.data ?? []) {
      if (!row.seller_id) continue;
      listingCount.set(row.seller_id, (listingCount.get(row.seller_id) ?? 0) + 1);
    }
  }
  return [...classified.entries()]
    .filter(([, classification]) => classification.conflict)
    .map(([sellerId, classification]) => ({
      sellerId,
      kind: classification.kind,
      source: classification.source,
      conflict: true as const,
      listingCount: listingCount.get(sellerId) ?? 0
    }));
}

export async function overlayCheckoutClassification<T extends { seller_id?: string | null; seller_business?: boolean | null }>(rows: T[]) {
  const classified = await loadSellerClassifications(rows.map((row) => row.seller_id));
  return rows.map((row) => {
    if (!row?.seller_id) return row;
    const classification = classified.get(row.seller_id);
    if (!classification) return row;
    return {
      ...row,
      seller_business: checkoutSellerBusiness(classification.kind)
    };
  });
}

export async function applySellerClassification<T extends { seller_id?: string | null; seller_business?: boolean | null; seller_kind?: string | null }>(rows: T[]) {
  const classified = await loadSellerClassifications(rows.map((row) => row.seller_id));
  return rows.map((row) => {
    if (!row?.seller_id) return row;
    const classification = classified.get(row.seller_id);
    if (!classification) return row;
    return {
      ...row,
      seller_kind: classification.kind,
      seller_business: classification.kind === "business"
    };
  });
}

export async function classifyMarketGroups<T extends { product?: { seller_id?: string | null } | null; offers?: Array<{ seller_id?: string | null }> }>(groups: T[]) {
  const rows = groups.flatMap((group) => [group.product, ...(group.offers ?? [])].filter((row): row is NonNullable<typeof row> => Boolean(row)));
  const classified = await applySellerClassification(rows);
  let index = 0;
  return groups.map((group) => {
    const product = group.product ? classified[index++] : group.product;
    const offers = (group.offers ?? []).map(() => classified[index++]);
    return { ...group, product, offers };
  });
}

export async function classifyHomeRails<T extends { recent?: unknown[]; underFive?: unknown[]; sealed?: unknown[] }>(rails: T | null) {
  if (!rails) return rails;
  const recent = Array.isArray(rails.recent) ? rails.recent as Array<{ seller_id?: string | null }> : [];
  const underFive = Array.isArray(rails.underFive) ? rails.underFive as Array<{ seller_id?: string | null }> : [];
  const sealed = Array.isArray(rails.sealed) ? rails.sealed as Array<{ seller_id?: string | null }> : [];
  const classified = await applySellerClassification([...recent, ...underFive, ...sealed]);
  return {
    ...rails,
    recent: classified.slice(0, recent.length),
    underFive: classified.slice(recent.length, recent.length + underFive.length),
    sealed: classified.slice(recent.length + underFive.length)
  };
}
