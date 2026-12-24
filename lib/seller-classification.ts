export type SellerKind = "private" | "business" | "unresolved";

export type SellerIdentity = {
  legalName: string | null;
  address: string | null;
  contact: string | null;
};

export type SellerClassification = {
  kind: SellerKind;
  business: boolean;
  source: "profile" | "listings" | "none";
  conflict: boolean;
  legalName: string | null;
  address: string | null;
  contact: string | null;
};

export type SellerClassificationInput = {
  profileBusiness: boolean | null;
  listingFlags: boolean[];
  profileIdentity?: SellerIdentity | null;
  listingIdentities?: SellerIdentity[];
};

function clean(value: string | null | undefined) {
  const text = String(value ?? "").trim();
  return text ? text : null;
}

function agreed(values: Array<string | null | undefined>) {
  const present = [...new Set(values.map(clean).filter((value): value is string => Boolean(value)))];
  return present.length === 1 ? present[0] : null;
}

function listingKind(flags: boolean[]): SellerKind | null {
  if (flags.length === 0) return null;
  const business = flags.some(Boolean);
  const privateSale = flags.some((flag) => !flag);
  if (business && privateSale) return "unresolved";
  return business ? "business" : "private";
}

export function sellerKindLabel(kind: SellerKind | null | undefined, sellerName?: string | null) {
  if (!sellerName) return "Business seller";
  if (kind === "business") return "Business seller";
  if (kind === "private") return "Private seller";
  if (kind === "unresolved") return "Seller type not confirmed";
  return "Seller type not confirmed";
}

export function listingSellerPhrase(kind: SellerKind | null | undefined, sellerName?: string | null) {
  if (!sellerName) return "";
  if (kind === "business") return ", a business seller";
  if (kind === "private") return ", a private seller";
  return ", seller type not confirmed";
}

/** New checkouts use the public classification. Only a confirmed business shop is treated as business. */
export function checkoutSellerBusiness(kind: SellerKind | null | undefined) {
  return kind === "business";
}

export const LISTING_CLASSIFICATION_CONFLICT = "This listing must use the same seller type as the shop.";

/** A confirmed private or business shop cannot take a new listing of the other type. Unresolved shops can still choose. */
export function listingMatchesShop(kind: SellerKind, listingBusiness: boolean) {
  if (kind === "business") return listingBusiness === true;
  if (kind === "private") return listingBusiness === false;
  return true;
}

export function supportSellerType(kind: SellerKind, source: "profile" | "listings" | "none") {
  if (source === "none") return "No shop profile" as const;
  if (kind === "business") return "Business" as const;
  if (kind === "private") return "Private seller" as const;
  return "Seller type not confirmed" as const;
}

export function classifySeller(input: SellerClassificationInput): SellerClassification {
  const listingFlags = input.listingFlags.map((flag) => flag === true);
  const fromListings = listingKind(listingFlags);
  const profilePresent = input.profileBusiness === true || input.profileBusiness === false;
  const kind: SellerKind = profilePresent
    ? (input.profileBusiness ? "business" : "private")
    : (fromListings ?? "unresolved");
  const conflict = Boolean(
    (profilePresent && fromListings && fromListings !== kind)
    || fromListings === "unresolved"
  );
  const business = kind === "business";
  const profileIdentity = input.profileIdentity ?? { legalName: null, address: null, contact: null };
  const listingIdentities = input.listingIdentities ?? [];
  return {
    kind,
    business,
    source: profilePresent ? "profile" : fromListings ? "listings" : "none",
    conflict,
    legalName: business ? clean(profileIdentity.legalName) ?? agreed(listingIdentities.map((row) => row.legalName)) : null,
    address: business ? clean(profileIdentity.address) ?? agreed(listingIdentities.map((row) => row.address)) : null,
    contact: business ? clean(profileIdentity.contact) ?? agreed(listingIdentities.map((row) => row.contact)) : null
  };
}
