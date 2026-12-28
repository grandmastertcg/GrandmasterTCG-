import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { loadCatalogueCard } from "@/lib/public-market";
import { absoluteUrl, breadcrumbJsonLd, cardPath, gamePath, listingDescription, listingPath, productJsonLd, setPath, socialMetadata } from "@/lib/seo";
import { COMMERCIAL_TRADING_OPEN } from "@/lib/trading";
import { CardScreen } from "./card-screen";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const loaded = await loadCatalogueCard(slug);
  if (!loaded) return { title: "Card | GrandmasterTCG", robots: { index: false, follow: false } };
  const card = loaded.card;
  const title = `${card.name}${card.set_name ? ` ${card.set_name}` : ""}${card.card_number ? ` ${card.card_number}` : ""} | GrandmasterTCG`;
  const description = listingDescription({ ...card, condition: null, seller_name: null });
  const path = cardPath(slug);
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    ...socialMetadata({ title, description, path, image: card.image_url, imageAlt: `${card.name}${card.set_name ? `, ${card.set_name}` : ""}` })
  };
}

export default async function CardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loaded = await loadCatalogueCard(slug);
  if (!loaded) notFound();
  const card = loaded.card;
  const path = cardPath(slug);
  const crumbs = [
    { name: "Home", href: "/" },
    { name: card.game, href: gamePath(card.game) },
    ...(card.set_name ? [{ name: card.set_name, href: setPath(card.game, card.set_name) }] : []),
    { name: card.name }
  ];
  return (
    <ShopFrame>
      <JsonLd data={breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: card.game, path: gamePath(card.game) },
        ...(card.set_name ? [{ name: card.set_name, path: setPath(card.game, card.set_name) }] : []),
        { name: card.name, path }
      ])} />
      <Breadcrumbs items={crumbs} />
      <JsonLd data={productJsonLd({
        name: card.name,
        description: listingDescription({ ...card, condition: null, seller_name: null }),
        url: absoluteUrl(path),
        image: card.image_url,
        game: card.game,
        setName: card.set_name,
        number: card.card_number,
        offers: COMMERCIAL_TRADING_OPEN ? loaded.offers.filter((offer) => offer.stock > 0).map((offer) => ({
          pricePence: offer.price_pence,
          stock: offer.stock,
          url: absoluteUrl(listingPath(offer.id)),
          sellerName: offer.seller_name
        })) : []
      })} />
      <CardScreen slug={slug} initial={{
        card,
        offers: loaded.offers,
        sales: [],
        low: loaded.low,
        stock: loaded.stock,
        sellers: loaded.sellers,
        totalOffers: loaded.totalOffers
      }} />
    </ShopFrame>
  );
}
