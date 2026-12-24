import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { JsonLd } from "@/components/json-ld";
import { gbp } from "@/lib/catalog";
import { SEALED_TRADING_CLOSED_MESSAGE, SEALED_TRADING_OPEN } from "@/lib/sealed";
import { readSealedProduct } from "@/lib/sealed-store";
import { breadcrumbJsonLd } from "@/lib/seo";
import { SealedOffers } from "@/app/sealed/[slug]/sealed-offers";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const loaded = await readSealedProduct(slug).catch(() => ({ ready: false, product: null }));
  if (!loaded.product) return { title: "Sealed product | GrandmasterTCG", robots: { index: false, follow: false } };
  const product = loaded.product;
  return {
    title: `${product.name} ${product.kindLabel} | GrandmasterTCG`,
    description: SEALED_TRADING_OPEN
      ? `${product.name}, ${product.game}, ${product.setName}, ${product.language}. ${product.manufacturer}. Sealed product page. Prices are the sellers' prices in pounds.`
      : `${product.name}, ${product.game}, ${product.setName}, ${product.language}. ${product.manufacturer}. Sealed catalogue page. This product is not for sale while sealed trading stays closed.`,
    alternates: { canonical: `/sealed/${product.slug}` },
    robots: { index: true, follow: true }
  };
}

export default async function SealedProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loaded = await readSealedProduct(slug).catch(() => ({ ready: false, product: null }));
  if (!loaded.ready) {
    return (
      <ShopFrame>
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Sealed products", href: "/sealed" }, { name: "Unavailable" }]} />
        <h1>Sealed catalogue</h1>
        <p>The sealed catalogue is not installed on this database yet.</p>
      </ShopFrame>
    );
  }
  if (!loaded.product) notFound();
  const product = loaded.product;
  const edition = product.edition || "Not stated";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    category: product.kindLabel,
    brand: product.manufacturer,
    description: `${product.game} ${product.setName} ${product.kindLabel}. ${product.language}. Edition: ${edition}.`,
    ...(SEALED_TRADING_OPEN && product.offers.length ? {
      offers: product.offers.map((offer) => ({
        "@type": "Offer",
        priceCurrency: "GBP",
        price: (offer.pricePence / 100).toFixed(2),
        availability: offer.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        itemCondition: offer.condition === "Factory sealed" ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition",
        seller: { "@type": "Organization", name: offer.sellerName }
      }))
    } : {})
  };
  return (
    <ShopFrame>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Sealed products", path: "/sealed" }, { name: product.name, path: `/sealed/${product.slug}` }])} />
      <JsonLd data={jsonLd} />
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Sealed products", href: "/sealed" }, { name: product.name }]} />
      <h1>{product.name}</h1>
      <p>{product.kindLabel} · {product.game} · {product.setName}</p>
      {!SEALED_TRADING_OPEN ? <p className="mk-banner" role="status">{SEALED_TRADING_CLOSED_MESSAGE}</p> : null}
      <dl className="sealed-facts">
        <div><dt>Language</dt><dd>{product.language}</dd></div>
        <div><dt>Edition</dt><dd>{edition}</dd></div>
        <div><dt>Release date</dt><dd>{product.releaseDate || "Not stated"}</dd></div>
        <div><dt>Barcode</dt><dd>{product.barcode || "Not stated"}</dd></div>
        <div><dt>Manufacturer</dt><dd>{product.manufacturer}</dd></div>
        <div><dt>Package</dt><dd>{product.pack.lengthMm} × {product.pack.widthMm} × {product.pack.heightMm} mm, {product.pack.grams} g</dd></div>
      </dl>
      <h2>Sellers</h2>
      {product.offers.length === 0 ? <p>No seller has listed this product yet. Prices, stock and photographs are added by sellers. None are shown until then.</p> : (
        <SealedOffers name={product.name} offers={product.offers} />
      )}
      {SEALED_TRADING_OPEN ? <p className="mk-fine">Postage uses this package size and weight. It is not charged as a single card. The lowest listed price is {product.offers[0] ? gbp(product.offers[0].pricePence) : "not set"}.</p> : <p className="mk-fine">This catalogue page records the package size and weight. It is not an offer to sell.</p>}
    </ShopFrame>
  );
}
