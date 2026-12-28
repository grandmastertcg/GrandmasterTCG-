import { SALE_GAMES } from "@/lib/catalog";
import { COMMERCIAL_TRADING_OPEN } from "@/lib/trading";
import { SPORTS_GAMES, defaultMarketFilters, filtersAreHome, sameCatalogueLanguage, type MarketFilters } from "@/lib/market-query";
import { COMPANY_LEGAL_NAME, COMPANY_NUMBER, COMPANY_SITE, COMPANY_STATEMENT } from "@/lib/company";
import { siteOrigin } from "@/lib/indexing";

export const HOME_TITLE = "GrandmasterTCG | UK Trading Card Market";
export const HOME_DESCRIPTION = "Search Pokémon, Magic, Yu-Gi-Oh!, One Piece and Lorcana singles, plus sports, graded and sealed cards. Compare condition and price in pounds. Commercial trading stays closed until a separate approval. The shop keeps 3.5% of the card prices, up to £150, and does not add that fee on top.";

const PRIVATE_PREFIXES = ["/account", "/admin", "/login", "/signup", "/reset-password"] as const;

export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function gameFromSlug(slug: string) {
  return SALE_GAMES.find((game) => slugify(game) === slug) ?? null;
}

export function gamePath(game: string) {
  return `/games/${slugify(game)}`;
}

export function setPath(game: string, setName: string) {
  return `${gamePath(game)}/${slugify(setName)}`;
}

export function listingPath(id: string) {
  return `/listing/${id}`;
}

export function sellerPath(slug: string) {
  return `/seller/${slug}`;
}

// The listing address stays available after a catalogue link. Search uses the card address.
export function listingCanonicalPath(listing: { id: string; catalogue_slug?: string | null; catalogue_language?: string | null; language?: string | null }) {
  if (listing.catalogue_slug && sameCatalogueLanguage(listing.catalogue_language, listing.language)) return cardPath(listing.catalogue_slug);
  return listingPath(listing.id);
}

export function cardPath(slug: string) {
  return `/card/${slug}`;
}

export function absoluteUrl(path: string) {
  if (path.startsWith("https://")) return path;
  const origin = siteOrigin();
  return path === "/" ? `${origin}/` : `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

export function isPrivatePath(path: string) {
  const clean = path.split("?")[0] || "/";
  return PRIVATE_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

export function isSportsGame(game: string) {
  return SPORTS_GAMES.includes(game as (typeof SPORTS_GAMES)[number]);
}

export type IndexDecision = {
  index: boolean;
  follow: boolean;
  canonicalPath: string;
  title: string;
  description: string;
};

function cleanFilters(filters: MarketFilters) {
  const base = defaultMarketFilters();
  return filters.q === base.q
    && filters.lane === base.lane
    && filters.productType === base.productType
    && filters.language === base.language
    && filters.condition === base.condition
    && filters.rarity === base.rarity
    && !filters.finish && !filters.edition && !filters.grader && !filters.grade
    && !filters.minPounds && !filters.maxPounds
    && filters.sort === base.sort
    && filters.pageSize === base.pageSize;
}

export function marketIndexDecision(filters: MarketFilters, raw: URLSearchParams): IndexDecision {
  const home = { title: HOME_TITLE, description: HOME_DESCRIPTION };
  if (raw.get("checkout") || raw.get("basket") || raw.get("added")) {
    return { index: false, follow: false, canonicalPath: "/", ...home };
  }
  if (filtersAreHome(filters) && filters.sort === defaultMarketFilters().sort && filters.pageSize === defaultMarketFilters().pageSize) {
    return { index: true, follow: true, canonicalPath: "/", ...home };
  }
  if (cleanFilters({ ...filters, page: 1, game: "All games", setName: "Any set" }) && filters.game === "All games" && filters.setName === "Any set" && filters.page > 1 && filters.lane === "all") {
    return { index: true, follow: true, canonicalPath: `/?page=${filters.page}`, title: `Page ${filters.page} | ${HOME_TITLE}`, description: HOME_DESCRIPTION };
  }
  if (filters.lane === "graded" && cleanFilters({ ...filters, lane: "all", game: "All games", setName: "Any set", page: 1 }) && filters.game === "All games" && filters.setName === "Any set") {
    const path = filters.page > 1 ? `/browse/graded?page=${filters.page}` : "/browse/graded";
    return { index: false, follow: true, canonicalPath: path, ...home };
  }
  if (filters.lane === "sealed" && cleanFilters({ ...filters, lane: "all", game: "All games", setName: "Any set", page: 1 }) && filters.game === "All games" && filters.setName === "Any set") {
    const path = filters.page > 1 ? `/browse/sealed?page=${filters.page}` : "/browse/sealed";
    return { index: false, follow: true, canonicalPath: path, ...home };
  }
  if (filters.lane === "sports" && cleanFilters({ ...filters, lane: "all", game: "All games", setName: "Any set", page: 1 }) && filters.game === "All games" && filters.setName === "Any set") {
    const path = filters.page > 1 ? `/browse/sports?page=${filters.page}` : "/browse/sports";
    return { index: false, follow: true, canonicalPath: path, ...home };
  }
  if (cleanFilters(filters) && filters.game !== "All games" && filters.setName === "Any set") {
    const path = filters.page > 1 ? `${gamePath(filters.game)}?page=${filters.page}` : gamePath(filters.game);
    return { index: false, follow: true, canonicalPath: path, ...home };
  }
  if (cleanFilters(filters) && filters.game !== "All games" && filters.setName !== "Any set") {
    const path = filters.page > 1 ? `${setPath(filters.game, filters.setName)}?page=${filters.page}` : setPath(filters.game, filters.setName);
    return { index: false, follow: true, canonicalPath: path, ...home };
  }
  return { index: false, follow: true, canonicalPath: "/", ...home };
}

// Next.js drops a query string when the canonical path is only "/".
// Homepage pagination therefore needs its own link element.
export function needsOwnCanonicalLink(path: string) {
  return path.startsWith("/?");
}

export function publishedCanonical(path: string, stock: { games: { href: string; count: number; sets: { href: string; count: number }[] }[]; graded: number; sealed: number; sports: number }) {
  const [base, query] = path.split("?");
  const page = query?.match(/^page=(\d+)$/)?.[1];
  const laneCount = base === "/browse/graded" ? stock.graded : base === "/browse/sealed" ? stock.sealed : base === "/browse/sports" ? stock.sports : null;
  if (laneCount !== null) return laneCount > 0 ? paged(base, laneCount, page) : "/";
  if (base.startsWith("/games/")) {
    const game = stock.games.find((item) => base === item.href || base.startsWith(`${item.href}/`));
    if (!game) return "/";
    if (base === game.href) return paged(base, game.count, page);
    const set = game.sets.find((item) => item.href === base);
    return set ? paged(base, set.count, page) : "/";
  }
  if (base === "/") return paged("/", stock.games.reduce((sum, game) => sum + game.count, 0), page);
  return path;
}

function paged(href: string, count: number, page: string | undefined) {
  const number = Number(page);
  if (!page || number <= 1 || number > pageCount(count)) return href;
  return `${href}?page=${number}`;
}

export function listingTitle(product: { name: string; set_name?: string | null; card_number?: string | null; game: string }) {
  const detail = [product.set_name, product.card_number].filter(Boolean).join(" ");
  return detail ? `${product.name} ${detail} | GrandmasterTCG` : `${product.name} ${product.game} card | GrandmasterTCG`;
}

export function listingDescription(product: { name: string; game: string; set_name?: string | null; card_number?: string | null; condition?: string | null; language?: string | null; finish?: string | null; edition?: string | null; rarity?: string | null; seller_name?: string | null }) {
  const place = [product.set_name, product.card_number].filter(Boolean).join(" ");
  const facts = [product.language, product.finish, product.edition, product.rarity, product.condition].filter(Boolean).join(", ");
  const seller = product.seller_name?.trim() || "an independent seller";
  return `${product.game} card ${product.name}${place ? ` from ${place}` : ""}${facts ? `. ${facts}` : ""}. ${COMMERCIAL_TRADING_OPEN ? "Sold" : "Listed"} by ${seller} on GrandmasterTCG, a UK trading card marketplace.`;
}

export function gameTitle(game: string) {
  return COMMERCIAL_TRADING_OPEN
    ? `${game} cards for sale in the UK | GrandmasterTCG`
    : `${game} cards listed in the UK | GrandmasterTCG`;
}

export function gameDescription(game: string, listings: number) {
  return COMMERCIAL_TRADING_OPEN
    ? `${listings} ${game} ${listings === 1 ? "listing is" : "listings are"} for sale on GrandmasterTCG. Compare condition, seller and price in pounds.`
    : `${listings} ${game} ${listings === 1 ? "listing is" : "listings are"} listed on GrandmasterTCG. Compare condition, seller and price in pounds. Buying stays closed until a separate approval.`;
}

export function setTitle(setName: string, game: string) {
  return `${setName} ${game} cards | GrandmasterTCG`;
}

export function setDescription(setName: string, game: string, listings: number) {
  return COMMERCIAL_TRADING_OPEN
    ? `${listings} ${setName} ${game} ${listings === 1 ? "listing is" : "listings are"} for sale on GrandmasterTCG. Compare condition, seller and price in pounds.`
    : `${listings} ${setName} ${game} ${listings === 1 ? "listing is" : "listings are"} listed on GrandmasterTCG. Compare condition, seller and price in pounds. Buying stays closed until a separate approval.`;
}

type OfferInput = {
  pricePence: number;
  stock: number;
  url: string;
  sellerName?: string | null;
};

export function productJsonLd(input: {
  name: string;
  description: string;
  url: string;
  image?: string | null;
  game: string;
  setName?: string | null;
  number?: string | null;
  offers: OfferInput[];
}) {
  const priced = input.offers.filter((offer) => Number.isInteger(offer.pricePence) && offer.pricePence >= 0 && offer.stock > 0);
  const product: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    description: input.description,
    url: input.url,
    category: input.game
  };
  if (input.image) product.image = input.image;
  if (input.setName || input.number) {
    product.additionalProperty = [
      input.setName ? { "@type": "PropertyValue", name: "Set", value: input.setName } : null,
      input.number ? { "@type": "PropertyValue", name: "Collector number", value: input.number } : null
    ].filter(Boolean);
  }
  if (COMMERCIAL_TRADING_OPEN && priced.length === 1) {
    product.offers = offerJsonLd(priced[0]);
  } else if (COMMERCIAL_TRADING_OPEN && priced.length > 1) {
    const prices = priced.map((offer) => offer.pricePence);
    product.offers = {
      "@type": "AggregateOffer",
      priceCurrency: "GBP",
      lowPrice: pounds(Math.min(...prices)),
      highPrice: pounds(Math.max(...prices)),
      offerCount: priced.length,
      url: input.url,
      availability: "https://schema.org/InStock",
      offers: priced.slice(0, 8).map(offerJsonLd)
    };
  }
  return product;
}

function pounds(pence: number) {
  return Number((pence / 100).toFixed(2));
}

function offerJsonLd(offer: OfferInput) {
  const seller = offer.sellerName?.trim();
  return {
    "@type": "Offer",
    priceCurrency: "GBP",
    price: pounds(offer.pricePence),
    availability: offer.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    url: offer.url,
    ...(seller ? { seller: { "@type": "Organization", name: seller } } : {})
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path)
    }))
  };
}

export function homeJsonLd() {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: COMPANY_LEGAL_NAME,
        alternateName: "GrandmasterTCG",
        legalName: COMPANY_LEGAL_NAME,
        identifier: COMPANY_NUMBER,
        url: COMPANY_SITE,
        description: COMPANY_STATEMENT,
        foundingDate: "2026-12-06",
        address: {
          "@type": "PostalAddress",
          streetAddress: "66 Paul Street",
          addressLocality: "London",
          addressRegion: "England",
          postalCode: "EC2A 4NA",
          addressCountry: "GB"
        }
      },
      {
        "@type": "WebSite",
        name: "GrandmasterTCG",
        url: `${origin}/`,
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${origin}/?q={search_term_string}`
          },
          "query-input": "required name=search_term_string"
        }
      }
    ]
  };
}

export function socialMetadata(input: { title: string; description: string; path: string; image?: string | null; imageAlt?: string }) {
  const image = input.image?.trim() || "/icon.svg";
  const images = [{ url: image, alt: input.imageAlt || input.title }];
  return {
    openGraph: {
      title: input.title,
      description: input.description,
      url: absoluteUrl(input.path),
      siteName: "GrandmasterTCG",
      locale: "en_GB",
      type: "website" as const,
      images
    },
    twitter: {
      card: "summary_large_image" as const,
      title: input.title,
      description: input.description,
      images: images.map((item) => item.url)
    }
  };
}

export function pageCount(total: number, size = 24) {
  return Math.max(1, Math.ceil(total / size));
}
