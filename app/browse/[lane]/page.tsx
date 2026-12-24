import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InventoryList } from "@/components/inventory-list";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { JsonLd } from "@/components/json-ld";
import { defaultMarketFilters, type MarketLane } from "@/lib/market-query";
import { loadDirectory, loadMarketPage } from "@/lib/public-market";
import { breadcrumbJsonLd, pageCount, socialMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

const LANES = {
  graded: { lane: "graded" as MarketLane, title: "Graded cards listed in the UK | GrandmasterTCG", heading: "Graded cards", description: "Graded trading cards currently listed on GrandmasterTCG. Compare the grade, seller and price in pounds. Buying stays closed until a separate approval." },
  sealed: { lane: "sealed" as MarketLane, title: "Sealed trading card catalogue | GrandmasterTCG", heading: "Sealed products", description: "Browse sealed trading card products on GrandmasterTCG. Sealed products are not for sale while sealed trading stays closed." },
  sports: { lane: "sports" as MarketLane, title: "Sports cards listed in the UK | GrandmasterTCG", heading: "Sports cards", description: "Sports cards currently listed on GrandmasterTCG. Compare condition, seller and price in pounds. Buying stays closed until a separate approval." }
};

function pageNumber(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value ?? "1");
  return Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1;
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ lane: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const { lane } = await params;
  const spec = LANES[lane as keyof typeof LANES];
  if (!spec) return { title: "Browse | GrandmasterTCG", robots: { index: false, follow: false } };
  const directory = await loadDirectory();
  const count = lane === "graded" ? directory.graded : lane === "sealed" ? directory.sealed : directory.sports;
  if (count === 0) return { title: spec.title, robots: { index: false, follow: false } };
  const page = pageNumber((await searchParams).page);
  const path = page > 1 ? `/browse/${lane}?page=${page}` : `/browse/${lane}`;
  const title = page > 1 ? `Page ${page} | ${spec.title}` : spec.title;
  return { title, description: spec.description, alternates: { canonical: path }, robots: { index: true, follow: true }, ...socialMetadata({ title, description: spec.description, path }) };
}

export default async function BrowsePage({ params, searchParams }: { params: Promise<{ lane: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { lane } = await params;
  const spec = LANES[lane as keyof typeof LANES];
  if (!spec) notFound();
  const directory = await loadDirectory();
  const count = lane === "graded" ? directory.graded : lane === "sealed" ? directory.sealed : directory.sports;
  if (count === 0) notFound();
  const page = pageNumber((await searchParams).page);
  const loaded = await loadMarketPage({ ...defaultMarketFilters(), lane: spec.lane, page });
  if (!loaded || loaded.totalListings === 0) notFound();
  if (page > pageCount(loaded.totalGroups)) notFound();
  const path = `/browse/${lane}`;
  return (
    <ShopFrame>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Games", path: "/games" }, { name: spec.heading, path }])} />
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Games", href: "/games" }, { name: spec.heading }]} />
      <h1>{spec.heading}</h1>
      <p>{spec.description}</p>
      <InventoryList groups={loaded.groups} page={page} total={loaded.totalGroups} path={path} />
    </ShopFrame>
  );
}
