import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InventoryList } from "@/components/inventory-list";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { JsonLd } from "@/components/json-ld";
import { defaultMarketFilters } from "@/lib/market-query";
import { loadDirectory, loadMarketPage } from "@/lib/public-market";
import { breadcrumbJsonLd, gameDescription, gameFromSlug, gamePath, gameTitle, pageCount, socialMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

function pageNumber(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value ?? "1");
  return Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1;
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ game: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const { game: slug } = await params;
  const game = gameFromSlug(slug);
  if (!game) return { title: "Game | GrandmasterTCG", robots: { index: false, follow: false } };
  const page = pageNumber((await searchParams).page);
  const loaded = await loadMarketPage({ ...defaultMarketFilters(), game, page });
  if (!loaded || loaded.totalListings === 0) return { title: gameTitle(game), robots: { index: false, follow: false } };
  const title = page > 1 ? `Page ${page} | ${gameTitle(game)}` : gameTitle(game);
  const description = gameDescription(game, loaded.totalListings);
  const path = page > 1 ? `${gamePath(game)}?page=${page}` : gamePath(game);
  return { title, description, alternates: { canonical: path }, robots: { index: true, follow: true }, ...socialMetadata({ title, description, path }) };
}

export default async function GamePage({ params, searchParams }: { params: Promise<{ game: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { game: slug } = await params;
  const game = gameFromSlug(slug);
  if (!game) notFound();
  const page = pageNumber((await searchParams).page);
  const [loaded, directory] = await Promise.all([
    loadMarketPage({ ...defaultMarketFilters(), game, page }),
    loadDirectory()
  ]);
  const known = directory.games.find((item) => item.name === game);
  if (!loaded || loaded.totalListings === 0 || !known) notFound();
  if (page > pageCount(loaded.totalGroups)) notFound();
  const path = gamePath(game);
  return (
    <ShopFrame>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Games", path: "/games" }, { name: game, path }])} />
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Games", href: "/games" }, { name: game }]} />
      <h1>{game} cards</h1>
      <p>{gameDescription(game, loaded.totalListings)} Prices are in pounds. Each row is one seller’s listing.</p>
      {known.sets.length > 0 && (
        <nav aria-label="Sets">
          <ul>
            {known.sets.map((set) => <li key={set.slug}><a href={set.href}>{set.name}</a> · {set.count}</li>)}
          </ul>
        </nav>
      )}
      <InventoryList groups={loaded.groups} page={page} total={loaded.totalGroups} path={path} />
    </ShopFrame>
  );
}
