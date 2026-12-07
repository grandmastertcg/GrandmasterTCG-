import { fold, providerLanguage } from "./catalogue";
import { normaliseLanguage } from "./language-normalise";

export type CatalogueLanguageRow = {
  id: string;
  identity_key: string;
  source: string | null;
  source_id: string | null;
  language: string | null;
  slug: string;
};

export type PlannedCatalogueRow = CatalogueLanguageRow & {
  identity_key_before: string;
};

/** The same rules as supabase/catalogue-language.sql. Existing slugs are copied through unchanged. */
export function planCatalogueLanguageMigration(rows: CatalogueLanguageRow[]) {
  const planned: PlannedCatalogueRow[] = rows.map((row) => {
    const language = row.language ?? providerLanguage(row.source, row.source_id);
    return {
      ...row,
      language,
      slug: row.slug,
      identity_key_before: row.identity_key,
      identity_key: `${row.identity_key}|${fold(language)}`
    };
  });
  const seen = new Map<string, string>();
  const collisions: string[] = [];
  for (const row of planned) {
    const previous = seen.get(row.identity_key);
    if (previous) collisions.push(`${previous} and ${row.id}`);
    else seen.set(row.identity_key, row.id);
  }
  return { rows: planned, collisions };
}

export function languageReviewReason(cardLanguage: string | null, listingLanguage: string | null) {
  const card = normaliseLanguage(cardLanguage);
  const listing = normaliseLanguage(listingLanguage);
  if (card && listing && card !== listing) {
    return "The listing language does not match the catalogue card. The listing was kept, and it was removed from that catalogue card.";
  }
  if (!card) return "The catalogue card has no language, so it was not treated as English.";
  if (!listing) return "The listing has no language, so it was not treated as the catalogue language.";
  return null;
}

/** A buyer sees a listing on a catalogue card only when both languages were recorded and they are the same. */
export function listingBelongsOnCard(cardLanguage: string | null | undefined, listingLanguage: string | null | undefined) {
  const card = normaliseLanguage(cardLanguage);
  const listing = normaliseLanguage(listingLanguage);
  if (!card || !listing) return false;
  return card === listing;
}
