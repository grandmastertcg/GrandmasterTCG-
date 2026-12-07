// Supabase API "Max Rows" defaults to 1,000. A larger .range() is cut off without an error,
// so a later offset would skip the missing rows. Stay on this page size and compare it with the count.
export const SUPABASE_MAX_ROWS = 1000;

// Google allows 50,000 URLs in one sitemap. Leave room for the header URLs in the first file.
export const SITEMAP_URL_LIMIT = 45000;

export type SitemapPart = { id: number; productFrom: number; productTo: number };

export function planSitemaps(headerCount: number, productCount: number): SitemapPart[] {
  if (headerCount < 0 || productCount < 0) throw new Error("Sitemap counts cannot be negative.");
  if (headerCount > SITEMAP_URL_LIMIT) throw new Error("Public game and information URLs exceed one sitemap.");
  if (headerCount + productCount <= SITEMAP_URL_LIMIT) return [{ id: 0, productFrom: 0, productTo: productCount }];
  const first = SITEMAP_URL_LIMIT - headerCount;
  const parts: SitemapPart[] = [{ id: 0, productFrom: 0, productTo: first }];
  for (let from = first; from < productCount; from += SITEMAP_URL_LIMIT) {
    parts.push({ id: parts.length, productFrom: from, productTo: Math.min(productCount, from + SITEMAP_URL_LIMIT) });
  }
  return parts;
}

export function pageAdvanced(returned: number, readSoFar: number, expected: number) {
  if (returned < 0 || returned > SUPABASE_MAX_ROWS) return "invalid" as const;
  const total = readSoFar + returned;
  if (returned === 0 || returned < SUPABASE_MAX_ROWS) return total === expected ? "done" as const : "short" as const;
  return total > expected ? "invalid" as const : "continue" as const;
}
