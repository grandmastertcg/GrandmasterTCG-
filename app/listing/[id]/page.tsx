import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { BackToMarket } from "@/components/site-chrome";
import { SellerMates } from "@/components/seller-mates";
import { SellerComparison } from "@/components/seller-comparison";
import { WishlistSave } from "@/components/wishlist-save";
import { loadEquivalentOffers } from "@/lib/printing-offers";
import { JsonLd } from "@/components/json-ld";
import { conditionLabel, gbp, saleCondition } from "@/lib/catalog";
import { sealedPurchaseBlocked } from "@/lib/sealed";
import { COMMERCIAL_TRADING_OPEN, purchaseClosedMessage } from "@/lib/trading";
import { displayCardName, shownCardNumber } from "@/lib/card-display";
import { bundleSize, parcelQuote } from "@/lib/shipping";
import { ListingPurchase } from "@/components/listing-purchase";
import { RarityBadge } from "@/components/rarity-control";
import { loadListing } from "@/lib/public-market";
import { publicSellerHref } from "@/lib/seller-store";
import { listingSellerPhrase } from "@/lib/seller-classification";
import { MakeOffer } from "@/components/make-offer";
import { PhotoZoom } from "@/components/photo-zoom";
import { ContactSeller } from "@/components/contact-seller";
import { minimumBeforePurchase } from "@/lib/loss-prevention";
import { absoluteUrl, breadcrumbJsonLd, gamePath, listingCanonicalPath, listingDescription, listingPath, listingTitle, productJsonLd, setPath, socialMetadata } from "@/lib/seo";
import { readMinimumOrder } from "@/lib/shop-settings";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return { title: "Listing | GrandmasterTCG", robots: { index: false, follow: false } };
  const listing = await loadListing(id);
  if (!listing) return { title: "Listing | GrandmasterTCG", robots: { index: false, follow: false } };
  const shown = { ...listing, name: displayCardName(listing), card_number: shownCardNumber(listing) };
  const title = listingTitle(shown);
  const description = listingDescription(shown);
  const path = listingCanonicalPath(listing);
  const listed = listing.forSale !== false && listing.stock > 0 && !sealedPurchaseBlocked(listing);
  const index = listed && path === listingPath(listing.id);
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: { index, follow: true },
    ...socialMetadata({ title, description, path, image: listing.image_url, imageAlt: `${shown.name}${shown.set_name ? `, ${shown.set_name}` : ""}` })
  };
}

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [listing, minimumSetting] = await Promise.all([
    loadListing(id),
    readMinimumOrder().catch(() => null)
  ]);
  if (!listing) notFound();
  const comparison = await loadEquivalentOffers(listing);
  const path = listingPath(listing.id);
  const sealedClosed = sealedPurchaseBlocked(listing);
  const listed = listing.forSale !== false && listing.stock > 0 && !sealedClosed;
  const forSale = listed && COMMERCIAL_TRADING_OPEN;
  const closedNote = purchaseClosedMessage(listing);
  const canonical = listingCanonicalPath(listing);
  const card = canonical === path ? null : canonical;
  const shownName = displayCardName(listing);
  const shownNumber = shownCardNumber(listing);
  const crumbs = [
    { name: "Home", href: "/" },
    { name: listing.game, href: gamePath(listing.game) },
    ...(listing.set_name ? [{ name: listing.set_name, href: setPath(listing.game, listing.set_name) }] : []),
    { name: shownName }
  ];
  const minimumNotice = minimumSetting?.enabled ? minimumBeforePurchase(minimumSetting.minimumPence) : "";
  const seller = listing.seller_name?.trim() || "";
  const sellerHref = await publicSellerHref(listing.sellerId, seller);
  const postage = parcelQuote([{
    postageSize: listing.postage_size,
    quantity: 1,
    unitPricePence: listing.price_pence,
    graded: saleCondition(listing.condition) == null,
    cardsInListing: bundleSize(listing.bundle_size)
  }]);
  return (
    <ShopFrame>
      <JsonLd data={breadcrumbJsonLd(crumbs.map((item) => ({ name: item.name, path: item.href ?? canonical })))} />
      <JsonLd data={productJsonLd({
        name: shownName,
        description: listingDescription({ ...listing, name: shownName, card_number: shownNumber }),
        url: absoluteUrl(path),
        image: listing.image_url,
        game: listing.game,
        setName: listing.set_name,
        number: shownNumber,
        offers: listed && COMMERCIAL_TRADING_OPEN ? [{ pricePence: listing.price_pence, stock: listing.stock, url: absoluteUrl(path), sellerName: listing.seller_name }] : []
      })} />
      <Breadcrumbs items={crumbs} />
      <article className="mk-listing">
        <div className={listing.image_url && listing.back_image_url ? "mk-gallery is-pair" : "mk-gallery"}>
          {listing.image_url ? <PhotoZoom src={listing.image_url} alt={`${shownName}${listing.set_name ? ` from ${listing.set_name}` : ""}${shownNumber ? `, ${shownNumber}` : ""}`} caption="Front" priority /> : null}
          {listing.back_image_url ? <PhotoZoom src={listing.back_image_url} alt={`${shownName} back`} caption="Back" large={false} /> : null}
        </div>
        <div>
          <p className="mk-kicker">{listing.game}</p>
          <h1>{shownName}</h1>
          <dl className="mk-facts">
            <div><dt>Set</dt><dd>{listing.set_name || "Not listed"}</dd></div>
            <div><dt>Number</dt><dd>{shownNumber || "Not listed"}</dd></div>
            <div><dt>Rarity</dt><dd>{listing.rarity ? <RarityBadge game={listing.game} rarity={listing.rarity} /> : "Not listed"}</dd></div>
            <div><dt>Edition</dt><dd>{listing.edition?.trim() ? listing.edition : "Not recorded"}</dd></div>
            <div><dt>Finish</dt><dd>{listing.finish?.trim() ? listing.finish : "Not recorded"}</dd></div>
            <div><dt className="mk-keep">Language</dt><dd className="mk-keep">{listing.language || "Not listed"}</dd></div>
            <div><dt className="mk-keep">Condition</dt><dd className="mk-keep">{conditionLabel(listing.condition)}</dd></div>
            <div><dt>Stock</dt><dd className={listed ? (listing.stock === 1 ? "mk-stock-low" : "mk-stock-ok") : "mk-stock-off"}>{listed ? (listing.stock === 1 ? "Only 1 in stock" : `${listing.stock} listed`) : "None listed"}</dd></div>
          </dl>
          <section className="mk-purchase" aria-label="Listing price">
          <p className="mk-price">{listed ? gbp(listing.price_pence) : listing.saleNote || "This listing is no longer in stock."}</p>
          {!forSale && closedNote ? <p className="mk-banner" role="status">{closedNote}</p> : null}
          <p>{seller ? <>Sold by {sellerHref ? <a href={sellerHref}>{seller}</a> : seller}{listingSellerPhrase(listing.seller_kind ?? (listing.seller_business ? "business" : "private"), seller)}.</> : "This listing does not name its seller."} GrandmasterTCG runs the marketplace{seller === "GrandmasterTCG" ? " and is the seller named here." : " and is not the seller of this card."} GrandmasterTCG does not authenticate cards and does not guarantee this seller.</p>
          <p>{(listing.completed_parcels ?? 0) > 0 ? `${listing.completed_parcels} completed parcel${listing.completed_parcels === 1 ? "" : "s"} for this seller.` : "This seller has no completed parcels recorded yet."}</p>
          {listing.seller_kind === "business" ? <p>{[listing.seller_legal_name, listing.seller_address, listing.seller_contact].filter(Boolean).join(". ") || "This business seller has not saved a legal name, postal address and contact email."}</p> : null}
          <ListingPurchase
            id={listing.id}
            name={shownName}
            stock={listing.stock}
            forSale={forSale}
            saleNote={closedNote || listing.saleNote || ""}
            sellerId={listing.sellerId ?? null}
            postageLabel={postage.label}
            postagePence={postage.pence}
          />
          <WishlistSave
            catalogueId={listing.catalogue_id}
            game={listing.game}
            name={shownName}
            setName={listing.set_name || ""}
            cardNumber={shownNumber || ""}
            language={listing.language || ""}
            edition={listing.edition || ""}
            finish={listing.finish || ""}
            rarity={listing.rarity || ""}
            condition={listing.condition}
          />
          <p className="mk-fine">Buyer protection: tracking within 5 days, or you are refunded. A business sale can be cancelled for 14 days after the parcel arrives. A private sale does not have that cancellation right. The card still has to match the listing.</p>
          </section>
          {forSale ? <MakeOffer listingId={listing.id} askingLabel={gbp(listing.price_pence)} minimumNotice={minimumNotice} /> : null}
          <ContactSeller listingId={listing.id} />
          <p><BackToMarket /></p>
          {card ? <p>This listing is also grouped on its <a href={card}>catalogue card</a>.</p> : null}
          {listing.description ? <p>{listing.description}</p> : null}
          {listing.cert_number ? <p>Certificate {listing.cert_number}</p> : null}
        </div>
      </article>
      <SellerComparison offers={comparison.offers} reason={comparison.reason} comparable={comparison.comparable} />
      <SellerMates listingId={listing.id} />
      <section className="mk-steps">
        <h2>Completed sales</h2>
        {listing.sales.length === 0 ? <p>No completed sales are recorded for this listing.</p> : (
          <ul>
            {listing.sales.map((sale) => <li key={`${sale.paidAt}-${sale.pricePence}`}>{gbp(sale.pricePence)} · {sale.quantity} · {sale.paidAt.slice(0, 10)}</li>)}
          </ul>
        )}
      </section>
    </ShopFrame>
  );
}
