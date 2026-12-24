import { loadDirectoryStrict, readCatalogueCards, readSitemapListings } from "@/lib/public-market";
import { readSellerPaths } from "@/lib/seller-store";
import { planSitemaps, type SitemapPart } from "@/lib/sitemap-plan";
import { absoluteUrl, cardPath, isPrivatePath, listingPath, pageCount } from "@/lib/seo";
import { siteOrigin } from "@/lib/indexing";
import { readSealedPaths } from "@/lib/sealed-store";

type Item = { path: string; lastModified?: string | null };
export type SitemapModel = { header: Item[]; products: Item[]; parts: SitemapPart[] };

function missingConfig(error: unknown) {
  return error instanceof Error && error.message.includes("Supabase environment variables are not configured");
}

export async function loadSitemapModel(): Promise<SitemapModel> {
  const [directory, cards, listings, sellers] = await Promise.all([loadDirectoryStrict(), readCatalogueCards(), readSitemapListings(), readSellerPaths()]);
  const header: Item[] = ["/", "/terms", "/fees", "/privacy", "/contact", "/support"].map((path) => ({ path }));
  if (directory.games.length > 0) header.push({ path: "/games" });
  for (const game of directory.games) {
    header.push({ path: game.href, lastModified: game.lastModified });
    for (let page = 2; page <= Math.min(pageCount(game.count), 20); page += 1) header.push({ path: `${game.href}?page=${page}`, lastModified: game.lastModified });
    for (const set of game.sets) header.push({ path: set.href, lastModified: set.lastModified });
  }
  if (directory.graded > 0) header.push({ path: "/browse/graded" });
  if (directory.sealed > 0) header.push({ path: "/browse/sealed" });
  header.push({ path: "/sealed" });
  if (directory.sports > 0) header.push({ path: "/browse/sports" });
  header.push(...sellers);
  const homePages = pageCount(directory.games.reduce((sum, game) => sum + game.count, 0));
  for (let page = 2; page <= Math.min(homePages, 20); page += 1) header.push({ path: `/?page=${page}` });
  const sealed = await readSealedPaths();
  const products: Item[] = [
    ...cards.map((card) => ({ path: cardPath(card.slug), lastModified: card.created_at })),
    ...listings.filter((listing) => listing.indexable).map((listing) => ({ path: listingPath(listing.id), lastModified: listing.created_at })),
    ...sealed
  ];
  return { header, products, parts: planSitemaps(header.length, products.length) };
}

export function staticSitemapModel(): SitemapModel {
  const header = ["/", "/terms", "/fees", "/privacy", "/contact", "/support"].map((path) => ({ path }));
  return { header, products: [], parts: [{ id: 0, productFrom: 0, productTo: 0 }] };
}

export async function loadSitemapModelOrStatic() {
  try {
    return { model: await loadSitemapModel(), failed: false };
  } catch (error) {
    if (missingConfig(error)) return { model: staticSitemapModel(), failed: false };
    throw error;
  }
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function allowed(path: string) {
  const query = path.includes("?") ? path.slice(path.indexOf("?")) : "";
  return path.startsWith("/") && (!query || /^\?page=\d+$/.test(query)) && !isPrivatePath(path);
}

export function renderSitemapPart(model: SitemapModel, id: number) {
  const part = model.parts.find((item) => item.id === id);
  if (!part) return null;
  const paths = [
    ...(part.id === 0 ? model.header : []),
    ...model.products.slice(part.productFrom, part.productTo)
  ];
  const urls = paths.flatMap((item) => {
    if (!allowed(item.path)) return [];
    const url = absoluteUrl(item.path);
    if (!url.startsWith(siteOrigin())) return [];
    const lastmod = item.lastModified ? `<lastmod>${escapeXml(new Date(item.lastModified).toISOString())}</lastmod>` : "";
    const freq = item.path === "/" ? "daily" : "weekly";
    return [`<url><loc>${escapeXml(url)}</loc>${lastmod}<changefreq>${freq}</changefreq></url>`];
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

export function renderSitemapIndex(model: SitemapModel) {
  const origin = siteOrigin();
  const rows = model.parts.map((part) => `<sitemap><loc>${escapeXml(`${origin}/sitemap/${part.id}.xml`)}</loc></sitemap>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</sitemapindex>\n`;
}

export function sitemapResponse(body: string, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": status === 200 ? "public, s-maxage=3600, stale-while-revalidate=86400" : "no-store"
    }
  });
}
