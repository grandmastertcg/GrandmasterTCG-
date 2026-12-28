import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { JsonLd } from "@/components/json-ld";
import { gbp } from "@/lib/catalog";
import { displayCardName, shownCardNumber } from "@/lib/card-display";
import { loadSellerStore } from "@/lib/seller-store";
import { absoluteUrl, sellerPath, socialMetadata } from "@/lib/seo";
import { COMMERCIAL_TRADING_CLOSED_MESSAGE, COMMERCIAL_TRADING_OPEN } from "@/lib/trading";
import { ContactSeller } from "@/components/contact-seller";
import { SellerReputation } from "@/components/seller-reputation";
import { reputationSummary } from "@/lib/trust";
import { sellerKindLabel } from "@/lib/seller-classification";

export const dynamic = "force-dynamic";

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const shop = await loadSellerStore(slug, {}).catch(() => null);
  if (!shop) return { title: "Seller | GrandmasterTCG", robots: { index: false, follow: false } };
  const title = `${shop.name} | GrandmasterTCG`;
  const description = shop.description || `${shop.name} sells trading cards on GrandmasterTCG.`;
  return {
    title,
    description,
    alternates: { canonical: shop.path },
    robots: { index: true, follow: true },
    ...socialMetadata({ title, description, path: shop.path, image: shop.imageUrl, imageAlt: `${shop.name} shop` })
  };
}

export default async function SellerPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  const query = await searchParams;
  const page = Number(one(query.page) || "1");
  const shop = await loadSellerStore(slug, { q: one(query.q), game: one(query.game), page: Number.isInteger(page) ? page : 1 }).catch(() => null);
  if (!shop || shop.path !== sellerPath(slug)) notFound();
  const pages = Math.max(1, Math.ceil(shop.total / 24));
  const summary = shop.reputation ? reputationSummary(shop.reputation) : null;
  const data = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: shop.name,
    url: absoluteUrl(shop.path),
    description: shop.description || undefined,
    image: shop.imageUrl || undefined,
    ...(summary && summary.reviewCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: summary.average, reviewCount: summary.reviewCount, bestRating: 5, worstRating: 1 } } : {})
  };
  return (
    <ShopFrame>
      <JsonLd data={data} />
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: shop.name }]} />
      <article className="mk-hero">
        <div>
          <p className="mk-kicker">{sellerKindLabel(shop.kind, shop.name)}</p>
          <h1>{shop.name}</h1>
          {shop.imageUrl ? <img className="mk-face" src={shop.imageUrl} alt={`${shop.name} profile`} /> : null}
          {shop.description ? <p>{shop.description}</p> : null}
          <p>{shop.activeListings} listings {COMMERCIAL_TRADING_OPEN ? "can be bought when this shop is taking orders." : "can be browsed. Buying stays closed until a separate approval."} {shop.completedSales} paid card {shop.completedSales === 1 ? "sale is" : "sales are"} recorded and {shop.completedSales === 1 ? "has" : "have"} not been refunded. Parcel dispatch is counted separately below. GrandmasterTCG runs the marketplace and is not the seller.</p>
          {!COMMERCIAL_TRADING_OPEN ? <p className="mk-banner" role="status">{COMMERCIAL_TRADING_CLOSED_MESSAGE}</p> : null}
          {shop.vacation ? <p>This shop is not taking new orders. Listings that were already paused, removed or out of stock stay that way when the shop returns.</p> : null}
          {shop.kind === "business" ? <p>{[shop.legalName, shop.address, shop.contact].filter(Boolean).join(". ") || "This business seller has not saved a legal name, postal address and contact email."}</p> : null}
          <ContactSeller slug={slug} available={Boolean(shop.reputation)} label="Message this seller" />
        </div>
      </article>
      {shop.reputation ? <SellerReputation {...shop.reputation} /> : null}
      <form className="inventory-filters" action={shop.path}>
        <label>Search<input name="q" defaultValue={one(query.q)} /></label>
        <label>Game<input name="game" defaultValue={one(query.game)} /></label>
        <button type="submit">Search this shop</button>
      </form>
      {shop.listings.length === 0 ? <p>{shop.vacation ? "No cards are listed while this shop is away." : "No cards match."}</p> : shop.listings.map((listing) => (
        <article className="inventory-row" key={listing.id}>
          <a href={`/listing/${listing.id}`}>{displayCardName(listing)}</a>
          <span>{listing.game}{listing.set_name ? ` · ${listing.set_name}` : ""}{shownCardNumber(listing) ? ` · ${shownCardNumber(listing)}` : ""}{listing.language ? ` · ${listing.language}` : ""} · {listing.condition} · {listing.stock} in stock</span>
          <b>{gbp(listing.price_pence)}</b>
        </article>
      ))}
      {pages > 1 ? <p>{page > 1 ? <a href={`${shop.path}?page=${page - 1}`}>Previous</a> : null} Page {shop.page} of {pages} {shop.page < pages ? <a href={`${shop.path}?page=${shop.page + 1}`}>Next</a> : null}</p> : null}
    </ShopFrame>
  );
}
