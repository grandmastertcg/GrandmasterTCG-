"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { listingBelongsOnCard } from "@/lib/catalogue-language";
import { CONDITIONS, GAMES, POKEMON_NOTES, cardLanguage, conditionNote, gameHue, gameLabel, gbp, languagesFor, saleCondition, sameListingLanguage, setMatchesLanguage, type Product } from "@/lib/catalog";
import { DELIVERY_PAYOUT_DAYS, commissionOnBasket, MAX_CARD_PENCE } from "@/lib/commission";
import { PostageRates } from "@/components/postage-rates";
import { bundleSize, parcelQuote, type ParcelCard } from "@/lib/shipping";
import { supabase } from "@/lib/supabase-browser";

type SortKey = "price-asc" | "price-desc" | "name" | "stock";

const BASKET_KEY = "gmtcg-basket";
const FEATURED_GAMES = ["Pokémon", "One Piece", "Magic: The Gathering", "Yu-Gi-Oh!", "Lorcana"] as const;
const SPORTS_GAMES = new Set([
  "Football",
  "American Football",
  "Basketball",
  "Baseball",
  "Ice Hockey",
  "Formula 1",
  "UFC",
  "Wrestling",
  "Boxing",
  "Cricket",
  "Rugby",
  "Golf",
  "Tennis",
  "Australian Football",
  "Motorsport",
  "Multi-Sport"
]);

type Lane = "all" | "singles" | "graded" | "sealed" | "sports";

function isSealedListing(product: Product) {
  const text = `${product.name} ${product.description ?? ""}`.toLowerCase();
  return /\b(booster box|booster pack|elite trainer box|\betb\b|sealed box|sealed product|blister pack|display box|booster bundle)\b/.test(text);
}

function readBasket() {
  try {
    const saved = localStorage.getItem(BASKET_KEY);
    if (!saved) return {};
    const parsed = JSON.parse(saved) as Record<string, unknown>;
    const next: Record<string, number> = {};
    for (const [id, qty] of Object.entries(parsed)) {
      if (typeof qty === "number" && qty > 0 && qty < 100) next[id] = Math.floor(qty);
    }
    return next;
  } catch {
    return {};
  }
}

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [source, setSource] = useState<"loading" | "live" | "unavailable">("loading");
  const [q, setQ] = useState("");
  const [game, setGame] = useState<string>("All games");
  const [lane, setLane] = useState<Lane>("all");
  const [productType, setProductType] = useState("Any type");
  const [navOpen, setNavOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [language, setLanguage] = useState("Any language");
  const [condition, setCondition] = useState<string>("Any condition");
  const [rarity, setRarity] = useState("Any rarity");
  const [setName, setSetName] = useState("Any set");
  const [maxPounds, setMaxPounds] = useState("");
  const [sort, setSort] = useState<SortKey>("price-asc");
  const [view, setView] = useState<"list" | "grid">("list");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartReady, setCartReady] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [accountLabel, setAccountLabel] = useState("Sign in");
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") setNotice("Payment received. A receipt is on its way by email.");
    if (params.get("checkout") === "cancelled") setNotice("Checkout was cancelled. Your basket is unchanged.");
    if (params.get("basket") === "saved") setNotice("You are signed in. Your basket is still here.");
    if (params.get("added") === "1") setNotice("Added to your basket.");
    setCart(readBasket());
    setCartReady(true);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setAccountLabel(accountLabelFor(data.session?.user));
      setUserId(data.session?.user.id ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccountLabel(accountLabelFor(session?.user));
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    fetch("/api/products")
      .then(async (response) => {
        if (!response.ok) {
          setSource("unavailable");
          return;
        }
        const data = await response.json();
        if (!Array.isArray(data.products)) {
          setSource("unavailable");
          return;
        }
        setProducts(data.products);
        setSource("live");
      })
      .catch(() => setSource("unavailable"));
  }, []);

  useEffect(() => {
    setCheckoutError("");
  }, [cart]);

  useEffect(() => {
    if (!cartReady) return;
    if (source !== "live") {
      localStorage.setItem(BASKET_KEY, JSON.stringify(cart));
      return;
    }
    const next: Record<string, number> = {};
    for (const [id, qty] of Object.entries(cart)) {
      const product = products.find((item) => item.id === id);
      if (!product || product.stock <= 0) continue;
      next[id] = Math.min(qty, product.stock);
    }
    const same = Object.keys(next).length === Object.keys(cart).length && Object.entries(next).every(([id, qty]) => cart[id] === qty);
    if (!same) {
      setCart(next);
      return;
    }
    localStorage.setItem(BASKET_KEY, JSON.stringify(next));
  }, [cart, cartReady, source, products]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedId(null);
        setBasketOpen(false);
        setFiltersOpen(false);
        setNavOpen(false);
        setGamesOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [setsReady, setSetsReady] = useState(false);
  const [knownSets, setKnownSets] = useState<string[]>([]);
  const [sellerFacts, setSellerFacts] = useState<Record<string, { legalName: string; address: string; contact: string } | null>>({});
  const sellerLoads = useRef(new Set<string>());
  useEffect(() => {
    if (game === "All games") {
      setKnownSets([]);
      setSetsReady(true);
      return;
    }
    let active = true;
    setSetsReady(false);
    fetch(`/api/sets?game=${encodeURIComponent(game)}`)
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        setKnownSets(Array.isArray(data.sets) ? data.sets.filter((set: unknown) => typeof set === "string") : []);
        setSetsReady(true);
      })
      .catch(() => {
        if (!active) return;
        setKnownSets([]);
        setSetsReady(true);
      });
    return () => { active = false; };
  }, [game]);

  useEffect(() => {
    const wanted = new Set<string>();
    if (selectedId) wanted.add(selectedId);
    if (basketOpen) {
      for (const [id, qty] of Object.entries(cart)) if (qty > 0) wanted.add(id);
    }
    for (const id of wanted) {
      const product = products.find((item) => item.id === id);
      if (!product || !product.seller_name || !product.seller_business || sellerLoads.current.has(id)) continue;
      sellerLoads.current.add(id);
      fetch(`/api/products/${id}`)
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "The seller details could not be loaded.");
          setSellerFacts((current) => ({ ...current, [id]: data.seller ?? null }));
        })
        .catch(() => {
          setSellerFacts((current) => ({ ...current, [id]: null }));
        });
    }
  }, [selectedId, basketOpen, cart, products]);

  const sets = useMemo(() => {
    const languages = languagesFor(game);
    const known = (setsReady ? knownSets : []).filter((name) => setMatchesLanguage(name, language, languages));
    const listed = products.filter((product) => {
      if (game !== "All games" && product.game !== game) return false;
      if (languages.length > 1 && language !== "Any language" && cardLanguage(game, product.language) !== language) return false;
      return Boolean(product.set_name);
    }).map((product) => product.set_name);
    const values = new Set([...known, ...listed].filter((value): value is string => Boolean(value)));
    return ["Any set", ...Array.from(values).sort((a, b) => a.localeCompare(b, "en"))];
  }, [products, game, language, setsReady, knownSets]);

  const rarities = useMemo(() => {
    const values = new Set(products.map((product) => product.rarity).filter((value): value is string => Boolean(value)));
    return ["Any rarity", ...Array.from(values).sort()];
  }, [products]);

  const visible = useMemo(() => {
    const query = q.trim().toLowerCase();
    const maxPence = maxPounds.trim() === "" || Number.isNaN(Number(maxPounds))
      ? Infinity
      : Math.round(Number(maxPounds) * 100);

    const list = products.filter((product) => {
      if (product.stock <= 0) return false;
      if (lane === "graded" && !product.grader) return false;
      if (lane === "sealed" && !isSealedListing(product)) return false;
      if (lane === "singles" && (Boolean(product.grader) || isSealedListing(product))) return false;
      if (lane === "sports" && !SPORTS_GAMES.has(product.game)) return false;
      if (productType === "Graded" && !product.grader) return false;
      if (productType === "Sealed" && product.product_type !== "sealed" && !isSealedListing(product)) return false;
      if (productType === "Bundle" && (product.bundle_size ?? 1) <= 1 && product.product_type !== "bundle") return false;
      if (productType === "Single" && (Boolean(product.grader) || isSealedListing(product) || (product.bundle_size ?? 1) > 1 || product.product_type === "sealed" || product.product_type === "bundle")) return false;
      if (game !== "All games" && product.game !== game) return false;
      if (languagesFor(game).length > 1 && language !== "Any language" && cardLanguage(game, product.language) !== language) return false;
      if (condition === "Graded" && !product.grader) return false;
      if (condition !== "Any condition" && condition !== "Graded" && product.condition !== condition && conditionNote(product.condition) !== condition) return false;
      if (rarity !== "Any rarity" && (product.rarity || "Unspecified") !== rarity) return false;
      if (setName !== "Any set" && product.set_name !== setName) return false;
      if (product.price_pence > maxPence) return false;
      if (!query) return true;
      const haystack = [product.name, product.set_name, product.card_number, product.rarity, product.game, product.language, product.finish]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    return list.sort((a, b) => {
      if (sort === "price-desc") return b.price_pence - a.price_pence;
      if (sort === "name") return a.name.localeCompare(b.name) || a.price_pence - b.price_pence;
      if (sort === "stock") return b.stock - a.stock;
      return a.price_pence - b.price_pence;
    });
  }, [products, q, game, lane, productType, language, condition, rarity, setName, maxPounds, sort]);

  const groups = useMemo(() => {
    const grouped = new Map<string, Product[]>();
    for (const product of visible) {
      const catalogueLanguage = "catalogue_language" in product ? product.catalogue_language : undefined;
      const key = product.catalogue_id && (catalogueLanguage === undefined || listingBelongsOnCard(catalogueLanguage, product.language))
        ? product.catalogue_id
        : `listing:${product.id}`;
      const rows = grouped.get(key) ?? [];
      rows.push(product);
      grouped.set(key, rows);
    }
    return [...grouped.values()].map((rows) => {
      const sorted = [...rows].sort((a, b) => a.price_pence - b.price_pence);
      const cheapest = sorted[0];
      const sellers = new Set(rows.map((product) => product.seller_id || "shop")).size;
      return {
        key: cheapest.catalogue_id || cheapest.id,
        slug: cheapest.catalogue_slug || null,
        product: cheapest.catalogue_slug && cheapest.image_url ? cheapest : { ...cheapest, image_url: cheapest.image_url },
        sellers,
        stock: rows.reduce((sum, product) => sum + product.stock, 0),
        low: cheapest.price_pence
      };
    }).sort((a, b) => {
      if (sort === "price-desc") return b.low - a.low;
      if (sort === "name") return a.product.name.localeCompare(b.product.name, "en");
      if (sort === "stock") return b.stock - a.stock;
      return a.low - b.low;
    });
  }, [visible, sort]);

  function openGroup(group: { slug: string | null; product: Product }) {
    if (group.slug) {
      window.location.href = `/card/${group.slug}`;
      return;
    }
    openListing(group.product.id);
  }

  const selected = products.find((product) => product.id === selectedId) ?? null;
  const cheapMates = selected && selected.price_pence <= 500 && saleCondition(selected.condition) != null
    ? products
        .filter((product) => product.id !== selected.id && product.stock > 0 && (product.seller_id || "shop") === (selected.seller_id || "shop") && product.price_pence <= 500 && saleCondition(product.condition) != null)
        .sort((a, b) => a.price_pence - b.price_pence)
        .slice(0, 6)
    : [];
  const postageNote = selected && selected.price_pence <= 500 && saleCondition(selected.condition) != null ? postageForSeller(products, cart, selected) : null;
  const copies = selected
    ? products
        .filter((product) => product.stock > 0 && product.name === selected.name && product.game === selected.game && sameListingLanguage(product.game, product.language, selected.language))
        .sort((a, b) => a.price_pence - b.price_pence)
    : [];

  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const total = products.reduce((sum, product) => sum + (cart[product.id] || 0) * product.price_pence, 0);
  const sellersReady = products.filter((product) => cart[product.id] && product.seller_name && product.seller_business).every((product) => sellerFacts[product.id] !== undefined);
  function sellerLine(product: Product) {
    return describeSeller(product, sellerFacts[product.id]);
  }
  const postageGroups = [...products.filter((product) => cart[product.id]).reduce((groups, product) => {
    const key = product.seller_id || "shop";
    const current = groups.get(key) ?? { name: product.seller_name || "GrandmasterTCG", cards: [] as ParcelCard[] };
    current.cards.push({
      postageSize: product.postage_size,
      quantity: cart[product.id] || 0,
      unitPricePence: product.price_pence,
      graded: saleCondition(product.condition) == null,
      cardsInListing: bundleSize(product.bundle_size)
    });
    groups.set(key, current);
    return groups;
  }, new Map<string, { name: string; cards: ParcelCard[] }>()).values()].map((group) => {
    const quote = parcelQuote(group.cards);
    return { name: group.name, label: quote.label, pence: quote.pence };
  });
  const postage = postageGroups.reduce((sum, group) => sum + group.pence, 0);
  const overCover = [...products.filter((product) => cart[product.id]).reduce((groups, product) => {
    const key = product.seller_id || "shop";
    groups.set(key, (groups.get(key) ?? 0) + product.price_pence * (cart[product.id] || 0));
    return groups;
  }, new Map<string, number>()).values()].some((pence) => pence > MAX_CARD_PENCE);
  const fee = commissionOnBasket(products.reduce((sum, product) => sum + product.price_pence * (cart[product.id] || 0), 0));
  const ownInBasket = products.filter((product) => cart[product.id] && userId && product.seller_id === userId);
  const recent = products.filter((product) => product.stock > 0).slice(0, 8);
  const sealedListings = products.filter((product) => product.stock > 0 && isSealedListing(product));
  const underFive = products
    .filter((product) => product.stock > 0 && product.price_pence <= 500)
    .sort((a, b) => a.price_pence - b.price_pence)
    .slice(0, 8);
  const popularSets = useMemo(() => {
    const counts = new Map<string, { name: string; game: string; count: number }>();
    for (const product of products) {
      if (product.stock <= 0 || !product.set_name) continue;
      const key = `${product.game}\u0000${product.set_name}`;
      const current = counts.get(key) ?? { name: product.set_name, game: product.game, count: 0 };
      current.count += 1;
      counts.set(key, current);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "en")).slice(0, 8);
  }, [products]);
  const homeBrowse = source === "live" && lane === "all" && game === "All games" && !q.trim() && language === "Any language" && condition === "Any condition" && rarity === "Any rarity" && setName === "Any set" && maxPounds.trim() === "";
  const otherGames = GAMES.filter((item) => item !== "All games" && !FEATURED_GAMES.includes(item as (typeof FEATURED_GAMES)[number]));

  function otherCopies(product: Product) {
    return products.filter((item) => item.id !== product.id && item.stock > 0 && item.name === product.name && item.game === product.game && sameListingLanguage(product.game, item.language, product.language)).length;
  }

  function add(product: Product) {
    setCart((current) => ({
      ...current,
      [product.id]: Math.min((current[product.id] || 0) + 1, product.stock)
    }));
    setNotice(`${product.name} added to basket`);
  }

  function setQty(product: Product, quantity: number) {
    setCart((current) => {
      const next = { ...current };
      if (quantity <= 0) delete next[product.id];
      else next[product.id] = Math.min(quantity, product.stock);
      return next;
    });
  }

  function chooseGame(item: string) {
    setGame(item);
    setSetName("Any set");
    setGamesOpen(false);
    setNavOpen(false);
    if (item !== "All games") setLane("all");
    if (language !== "Any language" && !languagesFor(item).includes(language)) setLanguage("Any language");
    if ((POKEMON_NOTES as readonly string[]).includes(condition) && item !== "Pokémon" && item !== "All games") setCondition("Any condition");
  }

  function chooseLane(next: Lane) {
    setLane(next);
    setNavOpen(false);
    if (next === "sports" && game !== "All games" && !SPORTS_GAMES.has(game)) chooseGame("All games");
  }

  function openListing(id: string) {
    setSelectedId(id);
    setBasketOpen(false);
  }

  function resetFilters() {
    setQ("");
    setLane("all");
    setProductType("Any type");
    setGame("All games");
    setLanguage("Any language");
    setCondition("Any condition");
    setRarity("Any rarity");
    setSetName("Any set");
    setMaxPounds("");
    setSort("price-asc");
  }

  async function checkout() {
    setBusy(true);
    setNotice("");
    setCheckoutError("");
    try {
      const session = (await supabase.auth.getSession()).data.session;
      if (!session) {
        window.location.href = "/login?next=/";
        return;
      }
      const items = Object.entries(cart)
        .filter(([, quantity]) => quantity > 0)
        .map(([product_id, quantity]) => ({ product_id, quantity }));
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ items })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Checkout could not be started.");
      if (data.url) window.location.href = data.url;
      else throw new Error("Payment service is not configured yet.");
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "Checkout could not be started.");
    } finally {
      setBusy(false);
    }
  }

  const marketTitle = lane === "sports" ? "Sports cards" : lane === "graded" ? "Graded cards" : lane === "sealed" ? "Sealed products" : lane === "singles" ? "Singles" : game === "All games" ? "All listings" : game;

  return (
    <div className="market">
      <header className={navOpen ? "mk-top is-open" : "mk-top"}>
        <div className="mk-shell mk-nav">
          <a className="mk-logo" href="/">
            <span>G</span>
            Grandmaster<b>TCG</b>
          </a>
          <button className="mk-menu-btn" type="button" aria-expanded={navOpen} aria-controls="market-menu" onClick={() => setNavOpen((open) => !open)}>
            {navOpen ? "Close" : "Menu"}
          </button>
          <nav id="market-menu" className="mk-links" aria-label="Marketplace">
            <button type="button" className={lane === "singles" ? "is-on" : ""} aria-pressed={lane === "singles"} onClick={() => chooseLane("singles")}>Singles</button>
            <button type="button" className={lane === "graded" ? "is-on" : ""} aria-pressed={lane === "graded"} onClick={() => chooseLane("graded")}>Graded cards</button>
            {sealedListings.length > 0 && <button type="button" className={lane === "sealed" ? "is-on" : ""} aria-pressed={lane === "sealed"} onClick={() => chooseLane("sealed")}>Sealed products</button>}
            <button type="button" className={lane === "sports" ? "is-on" : ""} aria-pressed={lane === "sports"} onClick={() => chooseLane("sports")}>Sports cards</button>
          </nav>
          <label className="mk-search">
            <span className="sr">Search cards, sets or collector numbers</span>
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search cards, sets or collector numbers"
            />
          </label>
          <div className="mk-nav-actions">
            <a className="mk-account" href={accountLabel === "Sign in" ? "/login" : "/account"}>{accountLabel}</a>
            <button className="mk-basket-btn" onClick={() => { setBasketOpen(true); setSelectedId(null); }}>
              Basket
              <strong>{count}</strong>
            </button>
          </div>
        </div>
        <div className="mk-shell mk-subnav">
          <div className="mk-games" role="group" aria-label="Games">
            {FEATURED_GAMES.map((item) => (
              <button key={item} type="button" className={game === item ? "is-on" : ""} aria-pressed={game === item} onClick={() => chooseGame(item)}>
                {gameLabel(item)}
              </button>
            ))}
            <div className="mk-all">
              <button type="button" aria-expanded={gamesOpen} aria-controls="all-games-menu" onClick={() => setGamesOpen((open) => !open)}>
                All games
              </button>
              {gamesOpen && (
                <div id="all-games-menu" className="mk-all-menu" role="group" aria-label="All games">
                  <button type="button" className={game === "All games" ? "is-on" : ""} onClick={() => chooseGame("All games")}>All games</button>
                  {otherGames.map((item) => (
                    <button key={item} type="button" className={game === item ? "is-on" : ""} onClick={() => chooseGame(item)}>
                      {gameLabel(item)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mk-shell mk-main">
        {source === "loading" && <p className="mk-banner">Loading the market.</p>}
        {source === "unavailable" && <p className="mk-banner">The market could not be loaded. Refresh the page to try again.</p>}
        {notice && <p className="mk-notice" role="status">{notice}</p>}

        <section className="mk-hero">
          <p className="mk-kicker">UK trading card marketplace</p>
          <h1>Collect More. Sell Smarter.</h1>
          <p>Compare a real listing’s condition, price and seller, then check out in pounds. A free account is enough to buy or list a card.</p>
          <label className="mk-search mk-search-hero">
            <span className="sr">Search cards, sets or collector numbers</span>
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search cards, sets or collector numbers"
            />
          </label>
          <div className="mk-hero-actions">
            <a className="mk-cta" href="#market">Buy cards</a>
            <a className="mk-cta mk-cta-gold" href={userId ? "/account" : "/signup"}>Start selling</a>
          </div>
          <ul className="mk-trust">
            <li>
              <strong>Buyer protection</strong>
              <span>The seller has 5 days to add tracking, or you are refunded. A business sale can be cancelled for 14 days after the parcel arrives. A private sale still has to match the listing.</span>
            </li>
            <li>
              <strong>UK marketplace</strong>
              <span>Prices are in pounds. Checkout collects a UK shipping address, and postage is charged once for each seller.</span>
            </li>
            <li>
              <strong>3.5% seller fee</strong>
              <span>The shop keeps 3.5% of the card prices, and never more than £150. That fee is not added on top of the price you pay.</span>
            </li>
          </ul>
        </section>

        {homeBrowse && recent.length > 0 && (
          <section className="mk-rail" aria-label="Recently listed">
            <h2>Recently listed</h2>
            <div className="mk-rail-row">
              {recent.map((product) => (
                <button key={product.id} type="button" onClick={() => openListing(product.id)}>
                  <CardFace product={product} />
                  <strong>{product.name}</strong>
                  <span>{[product.set_name, gameLabel(product.game)].filter(Boolean).join(" · ")}</span>
                  <b>{gbp(product.price_pence)}</b>
                </button>
              ))}
            </div>
          </section>
        )}

        {homeBrowse && popularSets.length > 0 && (
          <section className="mk-rail" aria-label="Popular sets">
            <h2>Popular sets</h2>
            <div className="mk-rail-row">
              {popularSets.map((item) => (
                <button key={`${item.game}-${item.name}`} type="button" onClick={() => { chooseGame(item.game); setSetName(item.name); }}>
                  <strong>{item.name}</strong>
                  <span>{gameLabel(item.game)}</span>
                  <b>{item.count} listing{item.count === 1 ? "" : "s"}</b>
                </button>
              ))}
            </div>
          </section>
        )}

        {homeBrowse && underFive.length > 0 && (
          <section className="mk-rail" aria-label="Cards under five pounds">
            <h2>Under £5</h2>
            <div className="mk-rail-row">
              {underFive.map((product) => (
                <button key={product.id} type="button" onClick={() => openListing(product.id)}>
                  <CardFace product={product} />
                  <strong>{product.name}</strong>
                  <span>{product.condition}</span>
                  <b>{gbp(product.price_pence)}</b>
                </button>
              ))}
            </div>
          </section>
        )}

        {homeBrowse && sealedListings.length > 0 && (
          <section className="mk-rail" aria-label="Sealed products">
            <h2>Sealed products</h2>
            <div className="mk-rail-row">
              {sealedListings.slice(0, 8).map((product) => (
                <button key={product.id} type="button" onClick={() => openListing(product.id)}>
                  <CardFace product={product} />
                  <strong>{product.name}</strong>
                  <span>{[product.set_name, gameLabel(product.game)].filter(Boolean).join(" · ")}</span>
                  <b>{gbp(product.price_pence)}</b>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="mk-layout">
          <aside className={filtersOpen ? "mk-filters is-open" : "mk-filters"}>
            <div className="mk-filter-head">
              <h2>Filters</h2>
              <button onClick={resetFilters}>Reset</button>
            </div>
            {languagesFor(game).length > 1 && (
              <label>
                Language
                <select value={language} onChange={(event) => {
                  const next = event.target.value;
                  setLanguage(next);
                  if (setName !== "Any set" && !setMatchesLanguage(setName, next, languagesFor(game))) setSetName("Any set");
                }}>
                  <option>Any language</option>
                  {languagesFor(game).map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
            )}
            <label>
              Condition
              <select value={condition} onChange={(event) => setCondition(event.target.value)}>
                {(game === "Pokémon" || game === "All games" ? [...CONDITIONS, ...POKEMON_NOTES] : CONDITIONS).map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>
              Set
              <select value={sets.includes(setName) ? setName : "Any set"} onChange={(event) => setSetName(event.target.value)}>
                {sets.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>
              Rarity
              <select value={rarity} onChange={(event) => setRarity(event.target.value)}>
                {rarities.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>
              Product type
              <select value={productType} onChange={(event) => setProductType(event.target.value)}>
                {["Any type", "Single", "Graded", "Sealed", "Bundle"].map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>
              Max price (£)
              <input
                inputMode="decimal"
                value={maxPounds}
                placeholder="Any"
                onChange={(event) => setMaxPounds(event.target.value)}
              />
            </label>
            <ul className="mk-promise">
              <li>Condition written in full, not a code</li>
              <li>Price is the price. No seller fees to decode</li>
              <li>UK delivery at checkout</li>
            </ul>
          </aside>

          <section className="mk-results" id="market">
            <div className="mk-toolbar">
              <div>
                <h2>{marketTitle}</h2>
                <p>{groups.length} card{groups.length === 1 ? "" : "s"} · {visible.length} listing{visible.length === 1 ? "" : "s"}</p>
              </div>
              <div className="mk-toolbar-actions">
                <button className="mk-text-btn" onClick={() => setFiltersOpen((open) => !open)}>
                  {filtersOpen ? "Hide filters" : "Filters"}
                </button>
                <label>
                  <span className="sr">Sort</span>
                  <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                    <option value="price-asc">Price: low to high</option>
                    <option value="price-desc">Price: high to low</option>
                    <option value="name">Name</option>
                    <option value="stock">Most in stock</option>
                  </select>
                </label>
                <div className="mk-view" role="group" aria-label="Layout">
                  <button className={view === "list" ? "is-on" : ""} onClick={() => setView("list")}>List</button>
                  <button className={view === "grid" ? "is-on" : ""} onClick={() => setView("grid")}>Cards</button>
                </div>
              </div>
            </div>

            {source !== "live" ? null : visible.length === 0 ? (
              <div className="mk-empty">
                <p>{homeBrowse ? "No cards are listed right now." : "No listings match those filters."}</p>
                <button onClick={resetFilters}>Clear filters</button>
              </div>
            ) : view === "list" ? (
              <div className="mk-table" role="table">
                <div className="mk-row mk-head" role="row">
                  <span>Card</span><span>Set</span><span>Sellers</span><span>Stock</span><span>From</span><span />
                </div>
                {groups.map((group) => (
                  <article
                    key={group.key}
                    className="mk-row"
                    tabIndex={0}
                    onClick={() => openGroup(group)}
                    onKeyDown={(event) => { if (event.key === "Enter") openGroup(group); }}
                  >
                    <div className="mk-identity">
                      <CardFace product={group.product} />
                      <div>
                        <strong>{group.product.name}</strong>
                        <small className="mk-sub">{[group.product.rarity, group.product.finish, group.product.edition].filter(Boolean).join(" · ") || group.product.game}</small>
                        <small>{group.sellers} seller{group.sellers === 1 ? "" : "s"}</small>
                      </div>
                    </div>
                    <div className="mk-set">
                      <span>{group.product.set_name || "Set not listed"}</span>
                      <small>{[group.product.set_code, group.product.card_number].filter(Boolean).join(" · ") || group.product.game}</small>
                    </div>
                    <div>{group.sellers}</div>
                    <div>{group.stock}</div>
                    <div className="mk-price">{gbp(group.low)}</div>
                    <button
                      className="mk-add"
                      onClick={(event) => {
                        event.stopPropagation();
                        if (group.sellers === 1 && !group.slug) add(group.product);
                        else openGroup(group);
                      }}
                    >
                      {group.sellers === 1 && !group.slug ? "Add" : "View"}
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mk-grid">
                {groups.map((group) => (
                  <article key={group.key} className="mk-card" tabIndex={0} onClick={() => openGroup(group)} onKeyDown={(event) => { if (event.key === "Enter") openGroup(group); }}>
                    <CardFace product={group.product} large />
                    <p className="mk-game">{group.product.game}</p>
                    <h3>{group.product.name}</h3>
                    <p>{group.product.set_name || "Set not listed"}{group.product.card_number ? ` · ${group.product.card_number}` : ""} · {group.sellers} seller{group.sellers === 1 ? "" : "s"}</p>
                    <div>
                      <strong>{gbp(group.low)}</strong>
                      <button className="mk-add" onClick={(event) => { event.stopPropagation(); if (group.sellers === 1 && !group.slug) add(group.product); else openGroup(group); }}>{group.sellers === 1 && !group.slug ? "Add" : "View"}</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="mk-steps">
          <h2>How buying works</h2>
          <ol>
            <li><strong>Search the card.</strong> Filter by game, set, condition, rarity and the most you want to pay.</li>
            <li><strong>Read the copy.</strong> Each row is one listing, so a played copy never hides behind a near mint price.</li>
            <li><strong>Check out in GBP.</strong> Stripe takes payment and collects a UK shipping address.</li>
          </ol>
        </section>
      </main>

      <footer className="mk-foot">
        <div className="mk-shell">
          <div>
            <strong>GrandmasterTCG</strong>
            <span>UK trading-card marketplace. Game names and card names are trademarks of their owners.</span>
            <span>Pokémon card data is from <a href="https://tcgdex.dev">TCGdex</a> under the MIT Licence. Copyright (c) 2021 TCGdex. GrandmasterTCG is not produced, endorsed, or affiliated with Nintendo, The Pokémon Company, or TCGdex.</span>
          </div>
          <nav aria-label="Shop">
            <a href="#market">Buy cards</a>
            <a href={userId ? "/account" : "/signup"}>Start selling</a>
            <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>
          </nav>
          <nav aria-label="Legal">
            <a href="/terms">Terms and conditions</a>
            <a href="/privacy">Privacy notice</a>
          </nav>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </footer>

      {selected && (
        <div className="mk-scrim" onClick={() => setSelectedId(null)}>
          <aside className="mk-drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={selected.name}>
            <button className="mk-close" onClick={() => setSelectedId(null)}>Close</button>
            <CardSides product={selected} />
            <p className="mk-game">{selected.game}</p>
            <h2>{selected.name}</h2>
            <p className="mk-meta">
              {[selected.set_name, selected.card_number, selected.rarity, selected.finish].filter(Boolean).join(" · ")}
            </p>
            <p className="mk-meta">Sold by {selected.seller_name || "GrandmasterTCG"} · {!selected.seller_name || selected.seller_business ? "Business seller" : "Private seller"}{sellerRecord(selected.completed_parcels)}{languagesFor(selected.game).length > 1 ? ` · ${cardLanguage(selected.game, selected.language) ?? "Language not recorded"}` : ""}{bundleSize(selected.bundle_size) > 1 ? ` · bundle of ${bundleSize(selected.bundle_size)} cards` : ""}</p>
            {sellerLine(selected) && <p className="mk-meta">{sellerLine(selected)}</p>}
            <p className="mk-fine">This card on its own is {parcelQuote([{ postageSize: selected.postage_size, quantity: 1, unitPricePence: selected.price_pence, graded: saleCondition(selected.condition) == null, cardsInListing: bundleSize(selected.bundle_size) }]).label}, {gbp(parcelQuote([{ postageSize: selected.postage_size, quantity: 1, unitPricePence: selected.price_pence, graded: saleCondition(selected.condition) == null, cardsInListing: bundleSize(selected.bundle_size) }]).pence)}. Up to 7 raw cards from the same seller stay a Large Letter. An 8th raw card, a 3rd graded card, or a thicker mix moves the parcel to a Small Parcel, still charged once. Cards from that seller over £75 are sent Special Delivery by 1pm, with cover up to £750. The seller has 5 days to add a tracking number. If they do not, you are refunded. If the card sells out before payment finishes, you are refunded. {!selected.seller_name || selected.seller_business ? "You can cancel for 14 days after the parcel arrives. You pay the return postage unless the card was not as listed." : "This is a private sale, so there is no 14-day cancellation. The card still has to match the listing."}</p>
            <PostageRates />
            {selected.description && <p>{selected.description}</p>}
            {postageNote && (
              <div className="mk-copies">
                <h3>More cards from this seller</h3>
                <p className="mk-fine">Postage from {selected.seller_name || "GrandmasterTCG"} is {gbp(postageNote.now.pence)}, {postageNote.now.label}. {postageNote.another.pence === postageNote.now.pence ? "Another raw card from this seller does not change that postage." : `Another raw card from this seller changes it to ${gbp(postageNote.another.pence)}, ${postageNote.another.label}.`}</p>
                {cheapMates.map((product) => (
                  <button key={product.id} onClick={() => add(product)}>
                    <span>{product.name}{bundleSize(product.bundle_size) > 1 ? ` · ${bundleSize(product.bundle_size)} cards` : ""}</span>
                    <b>{gbp(product.price_pence)}</b>
                  </button>
                ))}
              </div>
            )}
            <div className="mk-offer">
              <div>
                <span>{selected.condition}{selected.cert_number ? ` · Cert ${selected.cert_number}` : ""}</span>
                <strong>{gbp(selected.price_pence)}</strong>
                <small>{selected.stock === 1 ? "Only 1 in stock" : `${selected.stock} available`}</small>
              </div>
              <button className="mk-add" onClick={() => add(selected)}>Add to basket</button>
            </div>
            {copies.length > 1 && (
              <div className="mk-copies">
                <h3>All copies of this card</h3>
                {copies.map((copy) => (
                  <button key={copy.id} className={copy.id === selected.id ? "is-on" : ""} onClick={() => setSelectedId(copy.id)}>
                    <span>{copy.condition}</span>
                    <span>{copy.stock} in stock</span>
                    <b>{gbp(copy.price_pence)}</b>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {basketOpen && (
        <div className="mk-scrim" onClick={() => setBasketOpen(false)}>
          <aside className="mk-drawer mk-basket" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Basket">
            <button className="mk-close" onClick={() => setBasketOpen(false)}>Close</button>
            <h2>Basket</h2>
            {count === 0 ? (
              <p>Your basket is empty. Add a listing to get started.</p>
            ) : (
              <>
                <ul>
                  {products.filter((product) => cart[product.id]).map((product) => (
                    <li key={product.id}>
                      <div>
                        <strong>{product.name}{bundleSize(product.bundle_size) > 1 ? ` · ${bundleSize(product.bundle_size)} cards` : ""}</strong>
                        <small>{product.condition} · {gbp(product.price_pence)}</small>
                        {userId && product.seller_id === userId && <small className="mk-yours">Your listing</small>}
                        {sellerLine(product) && <small>{sellerLine(product)}</small>}
                      </div>
                      <div className="mk-qty">
                        <button onClick={() => setQty(product, (cart[product.id] || 0) - 1)} aria-label={`Remove one ${product.name}`}>−</button>
                        <span>{cart[product.id]}</span>
                        <button onClick={() => setQty(product, (cart[product.id] || 0) + 1)} aria-label={`Add another ${product.name}`}>+</button>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mk-total"><span>Cards</span><strong>{gbp(total)}</strong></p>
                {postageGroups.map((group, index) => (
                  <p className="mk-total" key={`${group.name}-${index}`}><span>Postage from {group.name} · {group.label}</span><strong>{gbp(group.pence)}</strong></p>
                ))}
                <p className="mk-total"><span>You pay</span><strong>{gbp(total + postage)}</strong></p>
                <PostageRates />
                <p className="mk-fine">Each seller is one parcel, charged once. Up to 7 raw cards stay a Large Letter. An 8th raw card, a 3rd graded card, or a thicker mix moves the parcel to a Small Parcel. A seller’s cards over £75 are sent Special Delivery by 1pm instead, with cover up to £750. GrandmasterTCG keeps {gbp(fee)} from the cards. That is 3.5% of the basket, once, and never more than £150. The seller also pays the card processing fee. The seller must add tracking within 5 days. Sellers are paid an hour after you confirm the tracked parcel arrived, or {DELIVERY_PAYOUT_DAYS} days after the courier shows it delivered, unless you dispute or request a refund. A member can be bought only after Stripe has confirmed their identity and bank account. A seller’s cards over £500 in one parcel also need the shop to approve that payout, and approval still waits for the same timer. One seller’s cards cannot add up to more than £2,500, because that is the most the postage cover pays. A missing delivery scan does not pay the seller. You can undo that confirmation for an hour.</p>
                {(checkoutError || ownInBasket.length > 0) && (
                  <p className="mk-checkout-error" role="alert">
                    {checkoutError || (ownInBasket.length === 1
                      ? `You cannot buy a card you listed: ${ownInBasket[0].name}.`
                      : `You cannot buy these cards you listed: ${ownInBasket.map((product) => product.name).join("; ")}.`)}
                  </p>
                )}
                <button className="mk-checkout" disabled={busy || !sellersReady || overCover} onClick={checkout}>
                  {busy ? "Starting checkout…" : overCover ? "Over the £2,500 cover" : sellersReady ? "Secure checkout" : "Loading seller details…"}
                </button>
                <p className="mk-fine">Sign in to check out. Stripe collects the UK shipping address. A business seller, including GrandmasterTCG, can be cancelled for 14 days after the parcel arrives. A private seller is not covered by that right. The card still has to match the listing. Paying the seller does not remove a legal right. Email orders@grandmastertcg.co.uk after a payout.</p>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function describeSeller(product: Product, facts?: { legalName: string; address: string; contact: string } | null) {
  if (product.seller_name && !product.seller_business) return "";
  if (!product.seller_name) return "GrandmasterTCG · orders@grandmastertcg.co.uk";
  if (facts === undefined) return "";
  if (facts === null) return "The seller's legal details could not be loaded. Refresh the page before paying.";
  const line = [facts.legalName, facts.address, facts.contact].filter(Boolean).join(" · ");
  return line || "This business seller has not saved a legal name and address.";
}

function sellerRecord(count: number | undefined) {
  if (count == null) return "";
  if (count === 0) return " · New seller";
  if (count === 1) return " · 1 completed parcel";
  return ` · ${count} completed parcels`;
}

function asParcel(product: Product, quantity: number): ParcelCard {
  return {
    postageSize: product.postage_size,
    quantity,
    unitPricePence: product.price_pence,
    graded: saleCondition(product.condition) == null,
    cardsInListing: bundleSize(product.bundle_size)
  };
}

function postageForSeller(products: Product[], cart: Record<string, number>, selected: Product) {
  const key = selected.seller_id || "shop";
  const cards: ParcelCard[] = [];
  let seen = false;
  for (const product of products) {
    if ((product.seller_id || "shop") !== key) continue;
    let quantity = cart[product.id] || 0;
    if (product.id === selected.id) {
      quantity = Math.max(quantity, 1);
      seen = true;
    }
    if (quantity > 0) cards.push(asParcel(product, quantity));
  }
  if (!seen) cards.push(asParcel(selected, 1));
  return {
    now: parcelQuote(cards),
    another: parcelQuote([...cards, { quantity: 1, unitPricePence: 100, graded: false, cardsInListing: 1 }])
  };
}

function accountLabelFor(user?: { email?: string | null; user_metadata?: { display_name?: string } }) {
  const name = user?.user_metadata?.display_name?.trim();
  if (name) return name;
  if (user?.email) return user.email.split("@")[0];
  return "Sign in";
}

function CardSides({ product }: { product: Product }) {
  if (!product.image_url && !product.back_image_url) return <CardFace product={product} large />;
  return (
    <div className="mk-sides">
      <figure>
        {product.image_url ? <img className="mk-face is-large" src={product.image_url} alt={`${product.name} front`} /> : <CardFace product={product} large />}
        <figcaption>Front</figcaption>
      </figure>
      {product.back_image_url && (
        <figure>
          <img className="mk-face is-large" src={product.back_image_url} alt={`${product.name} back`} />
          <figcaption>Back</figcaption>
        </figure>
      )}
    </div>
  );
}

function CardFace({ product, large = false }: { product: Product; large?: boolean }) {
  if (product.image_url) {
    return <img className={large ? "mk-face is-large" : "mk-face"} src={product.image_url} alt={product.name} />;
  }
  return (
    <span className={`mk-face is-${gameHue(product.game)}${large ? " is-large" : ""}`} aria-hidden>
      <i>{product.game.slice(0, 2)}</i>
      <b>{product.card_number || "Single"}</b>
    </span>
  );
}
