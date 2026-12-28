import { Suspense } from "react";
import type { Metadata } from "next";
import { FeaturedPreload } from "./featured-preload";
import HomeMarket, { type HomeInitial } from "./home-market";
import { JsonLd } from "@/components/json-ld";
import { type Product } from "@/lib/catalog";
import { filtersAreHome, readMarketFilters, type MarketGroup } from "@/lib/market-query";
import { loadFeaturedCards } from "@/lib/featured-cards";
import { loadDirectory, loadMarketPage } from "@/lib/public-market";
import { absoluteUrl, HOME_DESCRIPTION, HOME_TITLE, homeJsonLd, marketIndexDecision, needsOwnCanonicalLink, publishedCanonical, socialMetadata } from "@/lib/seo";
import { readMinimumOrder } from "@/lib/shop-settings";

export const dynamic = "force-dynamic";

function searchParamsToQuery(raw: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first) params.set(key, first);
  }
  return params;
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const params = searchParamsToQuery(await searchParams);
  const decision = marketIndexDecision(readMarketFilters(params), params);
  const directory = await loadDirectory();
  const canonicalPath = publishedCanonical(decision.canonicalPath, directory);
  const collapsed = canonicalPath !== decision.canonicalPath;
  return {
    title: decision.title,
    description: decision.description || HOME_DESCRIPTION,
    alternates: needsOwnCanonicalLink(canonicalPath) ? undefined : { canonical: canonicalPath },
    robots: { index: decision.index && !collapsed, follow: decision.follow },
    ...socialMetadata({ title: decision.title || HOME_TITLE, description: decision.description || HOME_DESCRIPTION, path: canonicalPath, image: "/icon.svg", imageAlt: "GrandmasterTCG" })
  };
}

function asProducts(value: unknown): Product[] {
  return Array.isArray(value) ? value as Product[] : [];
}

async function HomePage({ params }: { params: URLSearchParams }) {
  const filters = readMarketFilters(params);
  let initial: HomeInitial | null = null;
  let directory = null as Awaited<ReturnType<typeof loadDirectory>> | null;
  let minimumCardPence = 0;
  let featured: Awaited<ReturnType<typeof loadFeaturedCards>> = [];
  try {
    const [loaded, loadedDirectory, minimum, featuredCards] = await Promise.all([
      loadMarketPage(filters, { rails: filtersAreHome(filters) }),
      loadDirectory(),
      readMinimumOrder().catch(() => null),
      loadFeaturedCards().catch(() => [])
    ]);
    featured = featuredCards;
    directory = loadedDirectory;
    minimumCardPence = minimum?.enabled ? minimum.minimumPence : 0;
    if (loaded) {
      initial = {
        filters,
        groups: loaded.groups as MarketGroup[],
        totalGroups: loaded.totalGroups,
        totalListings: loaded.totalListings,
        rails: {
          recent: asProducts(loaded.rails?.recent),
          underFive: asProducts(loaded.rails?.underFive),
          sealed: asProducts(loaded.rails?.sealed),
          popularSets: Array.isArray(loaded.rails?.popularSets) ? loaded.rails.popularSets : []
        },
        browse: loadedDirectory.games.map((game) => ({ name: game.name, href: game.href, sets: game.sets.map((set) => ({ name: set.name, href: set.href })) }))
      };
    }
  } catch {
    initial = null;
  }
  const canonicalPath = publishedCanonical(marketIndexDecision(filters, params).canonicalPath, directory ?? await loadDirectory());
  return (
    <>
      {needsOwnCanonicalLink(canonicalPath) && <link rel="canonical" href={absoluteUrl(canonicalPath)} />}
      <JsonLd data={homeJsonLd()} />
      <HomeMarket initial={initial} minimumCardPence={minimumCardPence} featured={featured} />
    </>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = searchParamsToQuery(await searchParams);
  return (
    <>
      <Suspense fallback={null}>
        <FeaturedPreload />
      </Suspense>
      <Suspense fallback={null}>
        <HomePage params={params} />
      </Suspense>
    </>
  );
}
