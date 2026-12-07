import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InventoryList } from "@/components/inventory-list";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { JsonLd } from "@/components/json-ld";
import { defaultMarketFilters } from "@/lib/market-query";
import { loadDirectory, loadMarketPage } from "@/lib/public-market";
import { breadcrumbJsonLd, gameFromSlug, gamePath, pageCount, setDescription, setPath, setTitle, socialMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

function pageNumber(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value ?? "1");
  return Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1;
}

async function findSet(gameSlug: string, setSlug: string) {
  const game = gameFromSlug(gameSlug);
  if (!game) return null;
  const directory = await loadDirectory();
  const known = directory.games.find((item) => item.name === game);
  const set = known?.sets.find((item) => item.slug === setSlug);
  if (!known || !set) return null;
  return { game, set };
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ game: string; set: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const { game: gameSlug, set: setSlug } = await params;
  const found = await findSet(gameSlug, setSlug);
  if (!found) return { title: "Set | GrandmasterTCG", robots: { index: false, follow: false } };
  const page = pageNumber((await searchParams).page);
  const title = page > 1 ? `Page ${page} | ${setTitle(found.set.name, found.game)}` : setTitle(found.set.name, found.game);
  const description = setDescription(found.set.name, found.game, found.set.count);
  const path = page > 1 ? `${found.set.href}?page=${page}` : found.set.href;
  return { title, description, alternates: { canonical: path }, robots: { index: true, follow: true }, ...socialMetadata({ title, description, path }) };
}

export default async function SetPage({ params, searchParams }: { params: Promise<{ game: string; set: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { game: gameSlug, set: setSlug } = await params;
  const found = await findSet(gameSlug, setSlug);
  if (!found) notFound();
  const page = pageNumber((await searchParams).page);
  const loaded = await loadMarketPage({ ...defaultMarketFilters(), game: found.game, setName: found.set.name, page });
  if (!loaded || loaded.totalListings === 0) notFound();
  if (page > pageCount(loaded.totalGroups)) notFound();
  return (
    <ShopFrame>
      <JsonLd data={breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Games", path: "/games" },
        { name: found.game, path: gamePath(found.game) },
        { name: found.set.name, path: setPath(found.game, found.set.name) }
      ])} />
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Games", href: "/games" }, { name: found.game, href: gamePath(found.game) }, { name: found.set.name }]} />
      <h1>{found.set.name}</h1>
      <p>{setDescription(found.set.name, found.game, loaded.totalListings)}</p>
      <InventoryList groups={loaded.groups} page={page} total={loaded.totalGroups} path={found.set.href} />
    </ShopFrame>
  );
}
