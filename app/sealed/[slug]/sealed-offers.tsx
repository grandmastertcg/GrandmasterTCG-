"use client";

import { useState } from "react";
import { ListingPurchase } from "@/components/listing-purchase";
import { gbp } from "@/lib/catalog";
import { SEALED_TRADING_CLOSED_MESSAGE, SEALED_TRADING_OPEN } from "@/lib/sealed";
import type { SealedOffer } from "@/lib/sealed-store";

export function SealedOffers({ name, offers }: { name: string; offers: SealedOffer[] }) {
  const [photo, setPhoto] = useState<string | null>(null);

  return (
    <>
      <ul className="sealed-offers">
        {offers.map((offer) => (
          <li key={offer.id}>
            {offer.imageUrl ? (
              <button type="button" className="sealed-photo" onClick={() => setPhoto(offer.imageUrl)}>
                <img src={offer.imageUrl} alt={`${name} photographed by ${offer.sellerName}`} />
                <span>Enlarge photograph</span>
              </button>
            ) : <p>This seller has not added a photograph.</p>}
            <p><strong>{offer.sellerName}</strong> · {offer.condition}</p>
            <p>{gbp(offer.pricePence)} · {offer.stock} in stock</p>
            {SEALED_TRADING_OPEN ? (
              <ListingPurchase
                id={offer.id}
                name={name}
                stock={offer.stock}
                forSale={offer.stock > 0}
                saleNote="This listing is no longer in stock."
                sellerId={offer.sellerId}
                postageLabel={offer.postageLabel}
                postagePence={offer.postagePence}
                postageNoun="package"
              />
            ) : <p>{SEALED_TRADING_CLOSED_MESSAGE}</p>}
          </li>
        ))}
      </ul>
      {photo ? (
        <dialog className="sealed-zoom" open>
          <button type="button" onClick={() => setPhoto(null)}>Close</button>
          <img src={photo} alt={`${name} enlarged`} />
        </dialog>
      ) : null}
    </>
  );
}
