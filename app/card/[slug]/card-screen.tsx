"use client";

import { useEffect, useMemo, useState } from "react";
import { gbp, saleCondition, SALE_CONDITIONS, languagesFor, type Product } from "@/lib/catalog";
import { COMMERCIAL_TRADING_OPEN, purchaseBlocked, purchaseClosedMessage } from "@/lib/trading";
import { chartableBuckets, type CompletedSale } from "@/lib/price-history";
import { bundleSize, parcelQuote } from "@/lib/shipping";
import { PostageRates } from "@/components/postage-rates";
import { RarityBadge } from "@/components/rarity-control";
import { displayableImage, tcgdexImage } from "@/lib/tcgdex";
import { sellerKindLabel } from "@/lib/seller-classification";

type Offer = Product & { completed_parcels?: number };
type Sale = CompletedSale;
type SortKey = "price" | "condition" | "grade" | "seller" | "landed";

const BASKET_KEY = "gmtcg-basket";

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

export function CardScreen({ slug, initial = null }: { slug: string; initial?: { card: { name: string; game: string; set_name: string; set_code: string; card_number: string; rarity: string | null; finish: string; edition: string; language?: string | null; product_type: string; image_url: string | null; pictureWithheld?: boolean; release_date: string | null }; offers: Offer[]; sales: Sale[]; low: number | null; stock: number; sellers: number; totalOffers: number } | null }) {
  const [card, setCard] = useState(initial?.card ?? null);
  const [offers, setOffers] = useState<Offer[]>(initial?.offers ?? []);
  const [sales, setSales] = useState<Sale[]>(initial?.sales ?? []);
  const [low, setLow] = useState<number | null>(initial?.low ?? null);
  const [stock, setStock] = useState(initial?.stock ?? 0);
  const [sellers, setSellers] = useState(initial?.sellers ?? 0);
  const [sort, setSort] = useState<SortKey>("price");
  const [history, setHistory] = useState("");
  const [error, setError] = useState("");
  const [condition, setCondition] = useState("");
  const [language, setLanguage] = useState("");
  const [grader, setGrader] = useState("");
  const [grade, setGrade] = useState("");
  const [totalOffers, setTotalOffers] = useState(initial?.totalOffers ?? 0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  function offerQuery(nextPage: number) {
    const params = new URLSearchParams();
    params.set("page", String(nextPage));
    params.set("size", "24");
    params.set("sort", sort === "condition" || sort === "grade" ? sort : "price");
    if (condition) params.set("condition", condition);
    if (language) params.set("language", language);
    if (grader) params.set("grader", grader);
    if (grade) params.set("grade", grade);
    return params;
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/catalogue/${encodeURIComponent(slug)}?${offerQuery(1).toString()}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "That card could not be loaded.");
        setCard(body.card);
        setOffers(Array.isArray(body.listings) ? body.listings : []);
        setSales(Array.isArray(body.sales) ? body.sales : []);
        setLow(typeof body.lowPence === "number" ? body.lowPence : null);
        setStock(body.stock ?? 0);
        setSellers(body.sellers ?? 0);
        setTotalOffers(Number(body.totalOffers) || (Array.isArray(body.listings) ? body.listings.length : 0));
        setPage(1);
      })
      .catch((loadError) => {
        if (loadError instanceof DOMException && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : "That card could not be loaded.");
      });
    return () => controller.abort();
  }, [slug, condition, language, grader, grade, sort === "condition" || sort === "grade" ? sort : "price"]);

  function loadMoreOffers() {
    const nextPage = page + 1;
    setLoadingMore(true);
    fetch(`/api/catalogue/${encodeURIComponent(slug)}?${offerQuery(nextPage).toString()}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "More sellers could not be loaded.");
        const more = Array.isArray(body.listings) ? body.listings as Offer[] : [];
        setOffers((current) => {
          const seen = new Set(current.map((offer) => offer.id));
          return [...current, ...more.filter((offer) => !seen.has(offer.id))];
        });
        setPage(nextPage);
        setTotalOffers(Number(body.totalOffers) || totalOffers);
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "More sellers could not be loaded."))
      .finally(() => setLoadingMore(false));
  }

  const ordered = useMemo(() => {
    if (sort === "seller") return [...offers].sort((a, b) => (b.completed_parcels ?? 0) - (a.completed_parcels ?? 0) || a.price_pence - b.price_pence);
    if (sort === "landed") return [...offers].sort((a, b) => landed(a).pence - landed(b).pence);
    return offers;
  }, [offers, sort]);

  function add(offer: Offer) {
    if (purchaseBlocked(offer)) return;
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
    <>
        {error && <p className="mk-banner" role="alert">{error}</p>}
        {card && (
          <>
            <section className="mk-hero mk-card-hero">
              {displayableImage(card.image_url) ? <img className="mk-face is-large" src={card.image_url?.includes("assets.tcgdex.net") ? tcgdexImage(card.image_url, "high") ?? card.image_url : card.image_url!} alt={`${card.name}${card.set_name ? `, ${card.set_name}` : ""}${card.card_number ? `, ${card.card_number}` : ""}`} width={252} height={352} fetchPriority="high" decoding="sync" /> : <span className="mk-face is-large" aria-hidden>{card.game.slice(0, 2)}</span>}
              <div>
                <p className="mk-kicker">{card.game} · {card.product_type}</p>
                <h1>{card.name}</h1>
                <p>{[card.set_name, card.set_code, card.card_number, card.language, card.finish, card.edition].filter(Boolean).join(" · ")} <RarityBadge game={card.game} rarity={card.rarity} /></p>
                {card.release_date && <p>Released {card.release_date}</p>}
                {(card.pictureWithheld || card.image_url?.includes("assets.tcgdex.net")) && <p className="mk-fine">Card text: <a href="https://tcgdex.dev">TCGdex</a>, MIT Licence. Copyright (c) 2021 TCGdex. The picture is not shown. The MIT licence does not cover Pokémon artwork, and a hotlink is not permission to display it. Not affiliated with Nintendo or The Pokémon Company.</p>}
                <p>{low == null ? "No copies are listed." : `From ${gbp(low)} · ${sellers} seller${sellers === 1 ? "" : "s"} · ${stock} listed`}</p>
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
                  <p>Each row is one seller’s listing. {COMMERCIAL_TRADING_OPEN ? "Checkout still buys that listing." : "Buying stays closed until a separate approval."}</p>
                </div>
                <label>
                  <span className="sr">Sort sellers</span>
                  <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                    <option value="price">Price</option>
                    <option value="condition">Condition</option>
                    <option value="grade">Grade</option>
                    <option value="seller">Completed parcels</option>
                    <option value="landed">Price plus postage</option>
                  </select>
                </label>
              </div>
              <div className="mk-suggest">
                <label>
                  <span className="sr">Filter by condition</span>
                  <select value={condition} aria-label="Filter by condition" onChange={(event) => setCondition(event.target.value)}>
                    <option value="">Any condition</option>
                    {SALE_CONDITIONS.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <label>
                  <span className="sr">Filter by language</span>
                  <select value={language} aria-label="Filter by language" onChange={(event) => setLanguage(event.target.value)}>
                    <option value="">Any language</option>
                    {(card.language ? [card.language, ...languagesFor(card.game).filter((item) => item !== card.language)] : languagesFor(card.game)).map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <input value={grader} placeholder="Grading company" aria-label="Filter by grading company" onChange={(event) => setGrader(event.target.value)} />
                <input value={grade} placeholder="Grade" aria-label="Filter by grade" onChange={(event) => setGrade(event.target.value)} />
              </div>
              <p>{totalOffers} seller {totalOffers === 1 ? "offer" : "offers"} match. Showing {ordered.length}. Different conditions stay on separate rows. Finish and edition are shown only when they are recorded.</p>
              {ordered.length === 0 ? <p className="mk-empty">No copies are listed.</p> : (
                <div className="mk-compare-wrap">
                  <table className="mk-compare-table">
                    <thead>
                      <tr>
                        <th>Seller</th>
                        <th>Classification</th>
                        <th>Condition</th>
                        <th>Quantity</th>
                        <th>Language</th>
                        <th>Edition</th>
                        <th>Finish</th>
                        <th>Reputation</th>
                        <th>Asking price</th>
                        <th>Delivery</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {ordered.map((offer) => {
                        const quote = landed(offer);
                        const record = offer.completed_parcels ? `${offer.completed_parcels} completed parcel${offer.completed_parcels === 1 ? "" : "s"}` : "New seller";
                        return (
                          <tr key={offer.id}>
                            <td>{offer.seller_name || "GrandmasterTCG"}</td>
                            <td>{sellerKindLabel(offer.seller_kind ?? (offer.seller_business ? "business" : offer.seller_name ? "private" : "business"), offer.seller_name)}</td>
                            <td>{offer.condition || "Not listed"}</td>
                            <td>{offer.stock}</td>
                            <td>{offer.language || "Not recorded"}</td>
                            <td>{(offer.edition || card.edition || "").trim() || "Not recorded"}</td>
                            <td>{offer.finish || card.finish || "Not recorded"}</td>
                            <td>{record}</td>
                            <td>{gbp(offer.price_pence)}<small>{gbp(quote.pence)} with postage</small></td>
                            <td>{quote.label} {gbp(quote.postage)}</td>
                            <td>
                              <a href={`/listing/${offer.id}`}>View listing</a>
                              {purchaseBlocked(offer) ? <p>{purchaseClosedMessage(offer)}</p> : <button className="mk-add" type="button" aria-label={`Add ${card.name} from ${offer.seller_name || "GrandmasterTCG"} to the basket`} onClick={() => add(offer)}>Add to basket</button>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {ordered.length < totalOffers && <button type="button" onClick={loadMoreOffers} disabled={loadingMore}>{loadingMore ? "Loading sellers…" : "Load more sellers"}</button>}
              <PostageRates />
            </section>
          </>
        )}
    </>
  );
}
