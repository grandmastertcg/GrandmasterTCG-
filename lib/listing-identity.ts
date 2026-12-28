export type ListingIdentity = {
  id?: string;
  catalogueId?: string | null;
  game: string;
  name: string;
  setName: string;
  cardNumber: string;
  language: string;
  rarity: string;
  condition: string;
  grader?: string | null;
  grade?: string | null;
  finish?: string | null;
  edition?: string | null;
};

function fold(value: string | null | undefined) {
  return String(value ?? "").trim().toLowerCase();
}

function present(value: string | null | undefined) {
  return fold(value).length > 0;
}

/** A listing identity is complete only when the printing facts needed to tell copies apart are present. Missing facts are not guessed. */
export function listingIdentityKey(listing: ListingIdentity) {
  const grade = [listing.grader, listing.grade].map(fold).filter(Boolean).join(":");
  if (listing.catalogueId) {
    return `cat:${listing.catalogueId}|${fold(listing.language)}|${fold(listing.condition)}|${grade}|${fold(listing.rarity)}|${fold(listing.finish)}|${fold(listing.edition)}`;
  }
  const fields = [listing.game, listing.name, listing.setName, listing.cardNumber, listing.language, listing.condition];
  if (fields.some((field) => !present(field))) return listing.id ? `row:${listing.id}` : "";
  return `manual:${fields.map(fold).join("|")}|${fold(listing.rarity)}|${grade}|${fold(listing.finish)}|${fold(listing.edition)}`;
}

export function sameListingIdentity(left: ListingIdentity, right: ListingIdentity) {
  const a = listingIdentityKey(left);
  const b = listingIdentityKey(right);
  if (!a || !b || a.startsWith("row:") || b.startsWith("row:")) return false;
  return a === b;
}

export function duplicateListingMessage(count: number) {
  if (count <= 0) return "";
  return count === 1
    ? "You already have a listing for this printing, language, condition and grade. A different finish, edition, language or condition stays a separate listing."
    : `You already have ${count} listings for this printing, language, condition and grade. A different finish, edition, language or condition stays a separate listing.`;
}
