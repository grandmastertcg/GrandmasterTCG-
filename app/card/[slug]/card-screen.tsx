"use client";

import { useEffect, useMemo, useState } from "react";
import { gbp, saleCondition, type Product } from "@/lib/catalog";
import { chartableBuckets, type CompletedSale } from "@/lib/price-history";
import { bundleSize, parcelQuote } from "@/lib/shipping";
import { PostageRates } from "@/components/postage-rates";
import { tcgdexImage } from "@/lib/tcgdex";

type Offer = Product & { completed_parcels?: number };
type Sale = CompletedSale;
type SortKey = "price" | "condition" | "seller" | "landed";

const BASKET_KEY = "gmtcg-basket";
const CONDITION_RANK = ["Near Mint (NM)", "Lightly Played (LP)", "Moderately Played (MP)", "Heavily Played (HP)", "Damaged (DMG)"];

function landed(offer: Offer) {
  const quote = parcelQuote([{
    postageSize: offer.postage_size,
    quantity: 1,
    unitPricePence: offer.price_pence,
    graded: saleCondition(offer.condition) == null,
    cardsInListing: bundleSize(offer.bundle_size)
  }]);
  return { pence: offer.price_pence + quote.pence, label: quote.label, postage: quote.pence };
}

function readBasket() {
  try {
    const saved = JSON.parse(localStorage.getItem(BASKET_KEY) || "{}") as Record<string, unknown>;
    const next: Record<string, number> = {};
    for (const [id, qty] of Object.entries(saved)) {
      if (typeof qty === "number" && qty > 0 && qty < 100) next[id] = Math.floor(qty);
    }
    return next;
  } catch {
    return {};
  }
}

export function CardScreen({ slug }: { slug: string }) {
  const [card, setCard] = useState<{ name: string; game: string; set_name: string; set_code: string; card_number: string; rarity: string | null; finish: string; edition: string; language?: string | null; product_type: string; image_url: string | null; release_date: string | null } | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [low, setLow] = useState<number | null>(null);
  const [stock, setStock] = useState(0);
  const [sellers, setSellers] = useState(0);
  const [sort, setSort] = useState<SortKey>("price");
  const [history, setHistory] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/catalogue/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "That card could not be loaded.");
        setCard(body.card);
        setOffers(Array.isArray(body.listings) ? body.listings : []);
        setSales(Array.isArray(body.sales) ? body.sales : []);
        setLow(typeof body.lowPence === "number" ? body.lowPence : null);
        setStock(body.stock ?? 0);
        setSellers(body.sellers ?? 0);
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "That card could not be loaded."));
  }, [slug]);

  const ordered = useMemo(() => {
    return [...offers].sort((a, b) => {
      if (sort === "condition") return (CONDITION_RANK.indexOf(a.condition) + 1 || 9) - (CONDITION_RANK.indexOf(b.condition) + 1 || 9) || a.price_pence - b.price_pence;
      if (sort === "seller") return (b.completed_parcels ?? 0) - (a.completed_parcels ?? 0) || a.price_pence - b.price_pence;
      if (sort === "landed") return landed(a).pence - landed(b).pence;
      return a.price_pence - b.price_pence;
    });
  }, [offers, sort]);

  function add(offer: Offer) {
    const basket = readBasket();
    basket[offer.id] = Math.min((basket[offer.id] || 0) + 1, offer.stock);
    localStorage.setItem(BASKET_KEY, JSON.stringify(basket));
    window.location.href = "/?added=1";
  }

  const histories = useMemo(() => chartableBuckets(sales), [sales]);
  const selectedHistory = histories.find((bucket) => bucket.label === history) ?? histories[0];
  const chart = selectedHistory?.sales ?? [];
  const maxPrice = chart.reduce((highest, sale) => Math.max(highest, sale.pricePence), 0);

  return (
    <div className="market">
      <header className="mk-top">
        <div className="mk-shell mk-nav">
          <a className="mk-logo" href="/"><span>G</span>Grandmaster<b>TCG</b></a>
          <a className="mk-account" href="/">Back to the market</a>
        </div>
      </header>
      <main className="mk-shell mk-main">
        {error && <p className="mk-banner" role="alert">{error}</p>}
        {card && (
          <>
            <section className="mk-hero mk-card-hero">
              {card.image_url ? <img className="mk-face is-large" src={card.image_url.includes("assets.tcgdex.net") ? tcgdexImage(card.image_url, "high") ?? card.image_url : card.image_url} alt={`${card.name} card`} /> : <span className="mk-face is-large" aria-hidden>{card.game.slice(0, 2)}</span>}
              <div>
                <p className="mk-kicker">{card.game} · {card.product_type}</p>
                <h1>{card.name}</h1>
                <p>{[card.set_name, card.set_code, card.card_number, card.rarity, card.language, card.finish, card.edition].filter(Boolean).join(" · ")}</p>
                {card.release_date && <p>Released {card.release_date}</p>}
                {card.image_url?.includes("assets.tcgdex.net") && <p className="mk-fine">Card data and this picture: <a href="https://tcgdex.dev">TCGdex</a>, MIT Licence. Copyright (c) 2021 TCGdex. Not affiliated with Nintendo or The Pokémon Company.</p>}
                <p>{low == null ? "No copies are for sale." : `From ${gbp(low)} · ${sellers} seller${sellers === 1 ? "" : "s"} · ${stock} in stock`}</p>
              </div>
            </section>

            <section className="mk-steps">
              <h2>Price history</h2>
              {chart.length < 3 ? (
                <p>Not enough completed sales to show a price history.</p>
              ) : (
                <>
                  {histories.length > 1 && (
                    <label>
                      <span className="sr">Price history</span>
                      <select value={selectedHistory?.label ?? ""} onChange={(event) => setHistory(event.target.value)}>
                        {histories.map((bucket) => <option key={bucket.label} value={bucket.label}>{bucket.label}</option>)}
                      </select>
                    </label>
                  )}
                  <p>{chart.length} completed sales of {selectedHistory?.label}. Lowest {gbp(Math.min(...chart.map((sale) => sale.pricePence)))}. Highest {gbp(maxPrice)}. Latest {gbp(chart[chart.length - 1].pricePence)}. Other conditions, languages, and grades are not included.</p>
                  <svg className="mk-chart" viewBox="0 0 320 120" role="img" aria-label={`Completed sale prices for ${selectedHistory?.label}`}>
                    {chart.map((sale, index) => {
                      const x = chart.length === 1 ? 160 : 16 + (index * 288) / (chart.length - 1);
                      const y = 100 - (sale.pricePence / maxPrice) * 80;
                      return <circle key={`${sale.paidAt}-${index}`} cx={x} cy={y} r="4" />;
                    })}
                  </svg>
                </>
              )}
            </section>

            <section className="mk-results">
              <div className="mk-toolbar">
                <div>
                  <h2>Sellers</h2>
                  <p>Each row is one seller’s listing. Checkout still buys that listing.</p>
                </div>
                <label>
                  <span className="sr">Sort sellers</span>
                  <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                    <option value="price">Price</option>
                    <option value="condition">Condition</option>
                    <option value="seller">Completed parcels</option>
                    <option value="landed">Price plus postage</option>
                  </select>
                </label>
              </div>
              {ordered.length === 0 ? <p className="mk-empty">No copies are for sale.</p> : ordered.map((offer) => {
                const quote = landed(offer);
                const record = offer.completed_parcels ? `${offer.completed_parcels} completed parcel${offer.completed_parcels === 1 ? "" : "s"}` : "New seller";
                return (
                  <article className="mk-offer-row" key={offer.id}>
                    <div className="mk-identity">
                      {offer.image_url ? <img className="mk-face" src={offer.image_url} alt={`Photograph of ${card.name} from ${offer.seller_name || "GrandmasterTCG"}`} /> : <span className="mk-face" aria-hidden />}
                      <div>
                        <strong>{offer.seller_name || "GrandmasterTCG"}</strong>
                        <small>{offer.seller_name && !offer.seller_business ? "Private seller" : "Business seller"} · {record}</small>
                        <small>{offer.condition}{offer.language ? ` · ${offer.language}` : ""}{offer.cert_number ? ` · Cert ${offer.cert_number}` : ""}</small>
                        <small>{quote.label} {gbp(quote.postage)} · {offer.stock} available</small>
                      </div>
                    </div>
                    <div className="mk-price">{gbp(offer.price_pence)}<small>{gbp(quote.pence)} with postage</small></div>
                    <button className="mk-add" type="button" onClick={() => add(offer)}>Add to basket</button>
                  </article>
                );
              })}
              <PostageRates />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
