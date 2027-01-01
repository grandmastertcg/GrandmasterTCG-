"use client";

import { useEffect, useState } from "react";
import { gbp, type Product } from "@/lib/catalog";
import { displayCardName, shownCardNumber } from "@/lib/card-display";
import { DisplayPhoto } from "@/components/display-photo";

export function SellerMates({ listingId }: { listingId: string }) {
  const [mates, setMates] = useState<Product[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/products?listing=${listingId}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        setMates(Array.isArray(data.mates) ? data.mates : []);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
      });
    return () => controller.abort();
  }, [listingId]);
  if (mates.length === 0) return null;
  return (
    <section className="mk-steps" aria-label="More from this seller">
      <h2>More from this seller</h2>
      <p>These are other cards this seller has listed at £5 or under. Buying stays closed until a separate approval. When buying opens, cards from the same seller can share one parcel, so postage is charged once for this seller.</p>
      <div className="mk-grid">
        {mates.map((product) => (
          <a key={product.id} href={`/listing/${product.id}`}>
            {product.image_url ? <DisplayPhoto src={product.image_url} alt="" className="mk-face" width={72} height={100} sizes="72px" loading="lazy" decoding="async" fetchPriority="low" /> : null}
            <strong>{displayCardName(product)}</strong>
            <span>{[product.set_name, shownCardNumber(product), product.condition].filter(Boolean).join(" · ")}</span>
            <b>{gbp(product.price_pence)}</b>
          </a>
        ))}
      </div>
    </section>
  );
}
