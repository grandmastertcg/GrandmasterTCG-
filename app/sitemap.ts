// Rebuilt at most once an hour. Listing and card ids are read 1,000 at a time, matching Supabase Max Rows.
import type { MetadataRoute } from "next";
import { loadDirectoryStrict, readCatalogueCards, readSitemapListings } from "@/lib/public-market";
import { planSitemaps, type SitemapPart } from "@/lib/sitemap-plan";
import { absoluteUrl, cardPath, isPrivatePath, listingPath, pageCount } from "@/lib/seo";
import { siteOrigin } from "@/lib/indexing";

export const revalidate = 3600;

type Item = { path: string; lastModified?: string | null };

function entry(path: string, lastModified?: string | null): MetadataRoute.Sitemap[number] | null {
  const query = path.includes("?") ? path.slice(path.indexOf("?")) : "";
  if (!path.startsWith("/") || (query && !/^\?page=\d+$/.test(query)) || isPrivatePath(path)) return null;
  return { url: absoluteUrl(path), lastModified: lastModified ? new Date(lastModified) : undefined, changeFrequency: path === "/" ? "daily" : "weekly" };
}

function missingConfig(error: unknown) {
  return error instanceof Error && error.message.includes("Supabase environment variables are not configured");
}

async function model(): Promise<{ header: Item[]; products: Item[]; parts: SitemapPart[] }> {
  const [directory, cards, listings] = await Promise.all([loadDirectoryStrict(), readCatalogueCards(), readSitemapListings()]);
  const header: Item[] = ["/", "/terms", "/privacy"].map((path) => ({ path }));
  if (directory.games.length > 0) header.push({ path: "/games" });
  for (const game of directory.games) {
    header.push({ path: game.href, lastModified: game.lastModified });
    for (let page = 2; page <= Math.min(pageCount(game.count), 20); page += 1) header.push({ path: `${game.href}?page=${page}`, lastModified: game.lastModified });
    for (const set of game.sets) header.push({ path: set.href, lastModified: set.lastModified });
  }
  if (directory.graded > 0) header.push({ path: "/browse/graded" });
  if (directory.sealed > 0) header.push({ path: "/browse/sealed" });
  if (directory.sports > 0) header.push({ path: "/browse/sports" });
  const homePages = pageCount(directory.games.reduce((sum, game) => sum + game.count, 0));
  for (let page = 2; page <= Math.min(homePages, 20); page += 1) header.push({ path: `/?page=${page}` });
  const products: Item[] = [
    ...cards.map((card) => ({ path: cardPath(card.slug), lastModified: card.created_at })),
    ...listings.filter((listing) => listing.indexable).map((listing) => ({ path: listingPath(listing.id), lastModified: listing.created_at }))
  ];
  return { header, products, parts: planSitemaps(header.length, products.length) };
}

function staticHeader(): Item[] {
  return ["/", "/terms", "/privacy"].map((path) => ({ path }));
}

export async function generateSitemaps() {
  try {
    const loaded = await model();
    return loaded.parts.map((part) => ({ id: part.id }));
  } catch (error) {
    if (missingConfig(error)) return [{ id: 0 }];
    throw error;
  }
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const id = Number(await props.id);
  try {
    const loaded = await model();
    const part = loaded.parts.find((item) => item.id === id) ?? loaded.parts[0];
    const paths = [
      ...(part?.id === 0 ? loaded.header : []),
      ...loaded.products.slice(part?.productFrom ?? 0, part?.productTo ?? 0)
    ];
    return paths.flatMap((item) => {
      const row = entry(item.path, item.lastModified);
      return row && row.url.startsWith(siteOrigin()) ? [row] : [];
    });
  } catch (error) {
    if (missingConfig(error)) return staticHeader().flatMap((item) => {
      const row = entry(item.path);
      return row ? [row] : [];
    });
    throw error;
  }
}
