"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CONDITIONS, GAMES, POKEMON_NOTES, SALE_CONDITIONS, cardLanguage, gameHue, gameLabel, gbp, languagesFor, marketLanguages, saleCondition, setMatchesLanguage, type Product } from "@/lib/catalog";
import { COMMERCIAL_TRADING_CLOSED_MESSAGE, COMMERCIAL_TRADING_OPEN, purchaseBlocked, purchaseClosedMessage } from "@/lib/trading";
import { LoadingBlock } from "@/components/loading-block";
import { SkipLink } from "@/components/skip-link";
import { displayCardName, shownCardNumber } from "@/lib/card-display";
import { COMPANY_STATEMENT, REGISTERED_OFFICE_NOTE } from "@/lib/company";
import { RarityBadge } from "@/components/rarity-control";
import { PhotoZoom } from "@/components/photo-zoom";
import { featuredPhotoSources } from "@/lib/featured-photo";
import { RARITY_LIMIT, rarityOptions } from "@/lib/rarities";
import { DELIVERY_PAYOUT_DAYS, commissionOnBasket, MAX_CARD_PENCE } from "@/lib/commission";
import { CommissionNotice } from "@/components/commission-notice";
import { PostageRates } from "@/components/postage-rates";
import {
  PAGE_SIZES,
  SPORTS_GAMES,
  defaultMarketFilters,
  filtersAreHome,
  laneLabel,
  readMarketFilters,
  writeMarketFilters,
  type MarketFilters,
  type MarketGroup,
  type MarketSort
} from "@/lib/market-query";
import { minimumBeforePurchase } from "@/lib/loss-prevention";
import { bundleSize, parcelQuote, type ParcelCard } from "@/lib/shipping";
import { supabase } from "@/lib/supabase-browser";
import { sellerKindLabel } from "@/lib/seller-classification";
import { FeaturedCards } from "@/components/featured-cards";
import type { FeaturedCard } from "@/lib/featured-cards";
import { BottomNav, rememberMarket, ThemeToggle } from "@/components/site-chrome";
import type { MarketSuggestion } from "@/lib/market-suggest";
import { savedSearchLabel } from "@/lib/saved-searches";

const BASKET_KEY = "gmtcg-basket";
const RECENT_KEY = "gmtcg-recent";
const SAVED_KEY = "gmtcg-saved-searches";
const VIEW_KEY = "gmtcg-view";

type RecentCard = { id: string; name: string; setName: string; number: string; pricePence: number; image: string | null; href: string };
type SavedSearch = { label: string; href: string };

function readStored<T>(key: string): T[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]") as unknown;
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [];
  }
}

export type HomeInitial = {
  filters: MarketFilters;
  groups: MarketGroup[];
  totalGroups: number;
  totalListings: number;
  rails: { recent: Product[]; underFive: Product[]; sealed: Product[]; popularSets: { name: string; game: string; count: number }[] };
  browse: { name: string; href: string; sets: { name: string; href: string }[] }[];
};
const FEATURED_GAMES = ["Pokémon", "One Piece", "Magic: The Gathering", "Yu-Gi-Oh!", "Lorcana"] as const;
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

function listingHref(group: MarketGroup) {
  return group.slug ? `/card/${group.slug}` : `/listing/${group.product.id}`;
}

export default function HomeMarket({ initial = null, minimumCardPence = 0, featured = [] }: { initial?: HomeInitial | null; minimumCardPence?: number; featured?: FeaturedCard[] }) {
  const [filters, setFilters] = useState<MarketFilters>(initial?.filters ?? defaultMarketFilters);
  const [qInput, setQInput] = useState(initial?.filters.q ?? "");
  const [groups, setGroups] = useState<MarketGroup[]>(initial?.groups ?? []);
  const [totalGroups, setTotalGroups] = useState(initial?.totalGroups ?? 0);
  const [totalListings, setTotalListings] = useState(initial?.totalListings ?? 0);
  const [countsPending, setCountsPending] = useState(false);
  const [countsUnavailable, setCountsUnavailable] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [suggestions, setSuggestions] = useState<MarketSuggestion[]>([]);
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [basketChange, setBasketChange] = useState("");
  const [rails, setRails] = useState(initial?.rails ?? { recent: [], underFive: [], sealed: [], popularSets: [] });
  const [facetRarities, setFacetRarities] = useState<string[]>([]);
  const [facetSets, setFacetSets] = useState<string[]>([]);
  const [basketItems, setBasketItems] = useState<Product[]>([]);
  const [mates, setMates] = useState<Product[]>([]);
  const [offerPage, setOfferPage] = useState(1);
  const [offersTotal, setOffersTotal] = useState(0);
  const [source, setSource] = useState<"loading" | "live" | "unavailable">(initial ? "live" : "loading");
  const [searching, setSearching] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [view, setView] = useState<"list" | "grid">("grid");
  const [recentCards, setRecentCards] = useState<RecentCard[]>([]);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [rarityOpen, setRarityOpen] = useState(false);
  const [rarityQuery, setRarityQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartReady, setCartReady] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [optimising, setOptimising] = useState(false);
  const [notice, setNotice] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [optimiseError, setOptimiseError] = useState("");
  const [plan, setPlan] = useState<BasketPlan | null>(null);
  const [optimiseGoal, setOptimiseGoal] = useState<"cost" | "deliveries">("cost");
  const [minimumCondition, setMinimumCondition] = useState("");
  const [preferredSellers, setPreferredSellers] = useState<string[]>([]);
  const [accountLabel, setAccountLabel] = useState("Sign in");
  const [userId, setUserId] = useState<string | null>(null);
  const [urlReady, setUrlReady] = useState(false);
  const searchRequest = useRef(0);
  const optimiseRequest = useRef(0);
  const historyMode = useRef<"replace" | "push">("replace");
  const facetGame = useRef("");
  const q = filters.q;
  const game = filters.game;
  const lane = filters.lane;
  const productType = filters.productType;
  const language = filters.language;
  const condition = filters.condition;
  const setName = filters.setName;
  const maxPounds = filters.maxPounds;
  const minPounds = filters.minPounds;
  const sort = filters.sort;

  function patchFilters(partial: Partial<MarketFilters>, resetPage = true) {
    setFilters((current) => ({ ...current, ...partial, page: resetPage ? 1 : (partial.page ?? current.page) }));
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") setNotice("Payment received. A receipt is on its way by email.");
    if (params.get("checkout") === "cancelled") setNotice("Checkout was cancelled. Your basket is unchanged.");
    if (params.get("basket") === "saved") setNotice("You are signed in. Your basket is still here.");
    if (params.get("added") === "1") setNotice("Added to your basket.");
    const next = readMarketFilters(params);
    setFilters(next);
    setQInput(next.q);
    setCart(readBasket());
    setCartReady(true);
    setUrlReady(true);
    const storedView = localStorage.getItem(VIEW_KEY);
    if (storedView === "list" || storedView === "grid") setView(storedView);
    setRecentCards(readStored<RecentCard>(RECENT_KEY).filter((item) => item && typeof item.id === "string" && typeof item.href === "string"));
    setSavedSearches(readStored<SavedSearch>(SAVED_KEY).filter((item) => item && typeof item.href === "string" && item.href.startsWith("/")));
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
    const timer = window.setTimeout(() => {
      setFilters((current) => current.q === qInput ? current : { ...current, q: qInput, page: 1 });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [qInput]);

  useEffect(() => {
    const query = qInput.trim();
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/products?suggest=1&q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) return;
          const data = await response.json();
          setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
        });
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [qInput]);

  useEffect(() => {
    if (!userId) return;
    void supabase.auth.getSession().then(async ({ data }) => {
      const token = data.session?.access_token;
      if (!token) return;
      const response = await fetch("/api/account/saved-searches", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (!response.ok) return;
      const body = await response.json().catch(() => ({}));
      const items = Array.isArray(body.items) ? body.items as { label: string; href: string }[] : [];
      if (items.length) setSavedSearches(items.map((item) => ({ label: item.label, href: item.href })));
    });
  }, [userId]);

  useEffect(() => {
    if (!urlReady || filtersAreHome(filters)) return;
    document.getElementById("market")?.scrollIntoView({ block: "start" });
  }, [filters.q, urlReady]);

  useEffect(() => {
    if (!urlReady) return;
    const params = writeMarketFilters(filters, new URLSearchParams(window.location.search));
    const query = params.toString();
    const next = `${window.location.pathname}${query ? `?${query}` : ""}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (next === current) return;
    window.history[historyMode.current === "replace" ? "replaceState" : "pushState"](null, "", next);
    historyMode.current = "push";
    rememberMarket(next);
  }, [filters, urlReady]);

  useEffect(() => {
    function onPop() {
      historyMode.current = "replace";
      const next = readMarketFilters(new URLSearchParams(window.location.search));
      setFilters(next);
      setQInput(next.q);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const requestId = ++searchRequest.current;
    const controller = new AbortController();
    let started = false;
    const start = () => {
      if (started || controller.signal.aborted) return;
      started = true;
      loadMarket(requestId, controller);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      controller.abort();
      window.removeEventListener("load", start);
    };
  }, [filters, urlReady]);

  function loadMarket(requestId: number, controller: AbortController) {
    setSearching(true);
    setCountsPending(true);
    setCountsUnavailable(false);
    setSearchMessage("");
    const params = writeMarketFilters(filters);
    if (filtersAreHome(filters)) params.set("rails", "1");
    if (facetGame.current !== filters.game) {
      params.set("facets", "1");
      facetGame.current = filters.game;
    }
    const pageParams = new URLSearchParams(params);
    pageParams.set("deferCounts", "1");
    fetch(`/api/products?${pageParams.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (requestId !== searchRequest.current) return;
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data.groups)) {
          setSource("unavailable");
          setSearchMessage(typeof data.error === "string" ? data.error : "Results are unavailable.");
          setCountsPending(false);
          setSearching(false);
          return;
        }
        setGroups(data.groups);
        if (data.rails) setRails({
          recent: Array.isArray(data.rails.recent) ? data.rails.recent : [],
          underFive: Array.isArray(data.rails.underFive) ? data.rails.underFive : [],
          sealed: Array.isArray(data.rails.sealed) ? data.rails.sealed : [],
          popularSets: Array.isArray(data.rails.popularSets) ? data.rails.popularSets : []
        });
        if (data.facets) {
          setFacetRarities(Array.isArray(data.facets.rarities) ? data.facets.rarities : []);
          setFacetSets(Array.isArray(data.facets.sets) ? data.facets.sets : []);
        }
        setSource("live");
        setSearching(false);
        if (data.countsPending !== true && Number.isFinite(Number(data.totalGroups)) && Number.isFinite(Number(data.totalListings))) {
          setTotalGroups(Number(data.totalGroups));
          setTotalListings(Number(data.totalListings));
          setCountsPending(false);
          return;
        }
        const countParams = new URLSearchParams(params);
        countParams.set("countsOnly", "1");
        const counted = await fetch(`/api/products?${countParams.toString()}`, { signal: controller.signal });
        if (requestId !== searchRequest.current) return;
        const countBody = await counted.json().catch(() => ({}));
        if (!counted.ok || countBody.countsPending === true || !Number.isFinite(Number(countBody.totalGroups)) || !Number.isFinite(Number(countBody.totalListings))) {
          setCountsUnavailable(true);
          setCountsPending(false);
          return;
        }
        setTotalGroups(Number(countBody.totalGroups));
        setTotalListings(Number(countBody.totalListings));
        setCountsPending(false);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (requestId !== searchRequest.current) return;
        setSource("unavailable");
        setSearchMessage("Results are unavailable.");
        setCountsPending(false);
        setSearching(false);
      });
  }

  useEffect(() => {
    optimiseRequest.current += 1;
    setCheckoutError("");
    setOptimiseError("");
    setPlan(null);
  }, [cart]);

  useEffect(() => {
    if (!cartReady) return;
    const ids = Object.entries(cart).filter(([, qty]) => qty > 0).map(([id]) => id);
    if (ids.length === 0) {
      setBasketItems([]);
      localStorage.setItem(BASKET_KEY, JSON.stringify(cart));
      return;
    }
    const controller = new AbortController();
    fetch(`/api/products?ids=${ids.join(",")}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        const rows = Array.isArray(data.products) ? data.products as Product[] : [];
        setBasketItems(rows);
        const next: Record<string, number> = {};
        for (const [id, qty] of Object.entries(cart)) {
          const product = rows.find((item) => item.id === id);
          if (!product || product.stock <= 0) continue;
          next[id] = Math.min(qty, product.stock);
        }
        const same = Object.keys(next).length === Object.keys(cart).length && Object.entries(next).every(([id, qty]) => cart[id] === qty);
        if (!same) {
          setCart(next);
          setBasketChange("Some basket quantities changed because a listing is no longer available in that quantity.");
        } else {
          localStorage.setItem(BASKET_KEY, JSON.stringify(next));
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
      });
    return () => controller.abort();
  }, [cart, cartReady]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("basket") === "open") setBasketOpen(true);
  }, []);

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

  useEffect(() => {
    if (!filtersOpen) return;
    const close = document.querySelector<HTMLButtonElement>(".mk-filters.is-open .mk-filter-head button");
    close?.focus();
  }, [filtersOpen]);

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
      const product = basketItems.find((item) => item.id === id) ?? groups.flatMap((group) => group.offers ?? [group.product]).find((item) => item.id === id) ?? rails.recent.find((item) => item.id === id);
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
  }, [selectedId, basketOpen, cart, basketItems, groups, rails.recent]);

  useEffect(() => {
    if (!selectedId) {
      setMates([]);
      return;
    }
    const controller = new AbortController();
    setOfferPage(1);
    fetch(`/api/products?listing=${selectedId}&offerPage=1`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        setMates(Array.isArray(data.mates) ? data.mates : []);
        if (data.group?.offers) {
          setOffersTotal(Number(data.group.offersTotal) || data.group.offers.length);
          setGroups((current) => current.map((group) => group.product.id === selectedId || group.offers?.some((offer) => offer.id === selectedId) ? { ...group, offers: data.group.offers } : group));
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
      });
    return () => controller.abort();
  }, [selectedId]);

  const sets = useMemo(() => {
    const languages = marketLanguages(game);
    const known = (setsReady ? knownSets : []).filter((name) => setMatchesLanguage(name, language, languages));
    const values = new Set([...known, ...facetSets].filter((value): value is string => Boolean(value)));
    return ["Any set", ...Array.from(values).sort((a, b) => a.localeCompare(b, "en"))];
  }, [game, language, setsReady, knownSets, facetSets]);

  const rarityChoices = useMemo(() => {
    const official = game === "All games" ? [] : rarityOptions(game);
    const extras = facetRarities.filter((item) => item && !official.includes(item));
    return [...official, ...extras];
  }, [game, facetRarities]);
  const chosenRarities = filters.rarity === "Any rarity" ? [] : filters.rarity.split("|");

  function rememberViewed(product: Product, href: string) {
    const entry: RecentCard = {
      id: product.id,
      name: displayCardName(product),
      setName: product.set_name || "",
      number: shownCardNumber(product) || "",
      pricePence: product.price_pence,
      image: product.image_url,
      href
    };
    const next = [entry, ...recentCards.filter((item) => item.id !== entry.id)].slice(0, 8);
    setRecentCards(next);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  }

  function openGroup(group: { slug: string | null; product: Product }) {
    const href = group.slug ? `/card/${group.slug}` : `/listing/${group.product.id}`;
    rememberViewed(group.product, href);
    if (group.slug) {
      window.location.href = href;
      return;
    }
    openListing(group.product.id);
  }

  const catalogue = [...groups.flatMap((group) => group.offers?.length ? group.offers : [group.product]), ...rails.recent, ...rails.underFive, ...rails.sealed, ...basketItems];
  const selected = catalogue.find((product) => product.id === selectedId) ?? null;
  const cheapMates = mates;
  const postageNote = selected && selected.price_pence <= 500 && saleCondition(selected.condition) != null ? postageForSeller(basketItems, cart, selected) : null;
  const copies = selected
    ? (groups.find((group) => group.product.id === selected.id || group.offers?.some((offer) => offer.id === selected.id))?.offers ?? [selected])
    : [];

  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const total = basketItems.reduce((sum, product) => sum + (cart[product.id] || 0) * product.price_pence, 0);
  const sellersReady = basketItems.filter((product) => cart[product.id] && product.seller_name && product.seller_business).every((product) => sellerFacts[product.id] !== undefined);
  function sellerLine(product: Product) {
    return describeSeller(product, sellerFacts[product.id]);
  }
  const postageGroups = [...basketItems.filter((product) => cart[product.id]).reduce((groups, product) => {
    const key = product.seller_id || "shop";
    const current = groups.get(key) ?? { name: product.seller_name || "GrandmasterTCG", cards: [] as ParcelCard[], cardPence: 0 };
    current.cardPence += product.price_pence * (cart[product.id] || 0);
    current.cards.push({
      postageSize: product.postage_size,
      quantity: cart[product.id] || 0,
      unitPricePence: product.price_pence,
      graded: saleCondition(product.condition) == null,
      cardsInListing: bundleSize(product.bundle_size)
    });
    groups.set(key, current);
    return groups;
  }, new Map<string, { name: string; cards: ParcelCard[]; cardPence: number }>()).values()].map((group) => {
    const quote = parcelQuote(group.cards);
    return { name: group.name, label: quote.label, pence: quote.pence, cardPence: group.cardPence };
  });
  const belowMinimum = minimumCardPence > 0 ? postageGroups.filter((group) => group.cardPence < minimumCardPence) : [];
  const postage = postageGroups.reduce((sum, group) => sum + group.pence, 0);
  const overCover = [...basketItems.filter((product) => cart[product.id]).reduce((groups, product) => {
    const key = product.seller_id || "shop";
    groups.set(key, (groups.get(key) ?? 0) + product.price_pence * (cart[product.id] || 0));
    return groups;
  }, new Map<string, number>()).values()].some((pence) => pence > MAX_CARD_PENCE);
  const [fee, setFee] = useState(() => commissionOnBasket(basketItems.reduce((sum, product) => sum + product.price_pence * (cart[product.id] || 0), 0)));
  useEffect(() => {
    const items = basketItems.filter((product) => cart[product.id]).map((product) => ({ product_id: product.id, quantity: cart[product.id] || 0 }));
    const fallback = commissionOnBasket(basketItems.reduce((sum, product) => sum + product.price_pence * (cart[product.id] || 0), 0));
    if (!items.length) {
      setFee(0);
      return;
    }
    fetch("/api/commission", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items })
    }).then(async (response) => {
      const body = await response.json();
      setFee(response.ok && Number.isInteger(body.commissionPence) ? body.commissionPence : fallback);
    }).catch(() => setFee(fallback));
  }, [basketItems, cart]);
  const ownInBasket = basketItems.filter((product) => cart[product.id] && userId && product.seller_id === userId);
  const basketSellers = [...basketItems.filter((product) => cart[product.id] && product.seller_id).reduce((sellers, product) => {
    if (product.seller_id) sellers.set(product.seller_id, product.seller_name || "Seller");
    return sellers;
  }, new Map<string, string>())];
  const recent = rails.recent;
  const sealedListings = rails.sealed;
  const underFive = rails.underFive;
  const popularSets = rails.popularSets;
  const homeBrowse = source === "live" && filtersAreHome(filters);
  const otherGames = GAMES.filter((item) => item !== "All games" && !FEATURED_GAMES.includes(item as (typeof FEATURED_GAMES)[number]));

  function otherCopies(product: Product) {
    const group = groups.find((item) => item.product.id === product.id || item.offers?.some((offer) => offer.id === product.id));
    return group ? Math.max(0, group.listings - 1) : 0;
  }

  function add(product: Product) {
    if (purchaseBlocked(product)) {
      setNotice(purchaseClosedMessage(product) || COMMERCIAL_TRADING_CLOSED_MESSAGE);
      return;
    }
    setCart((current) => ({
      ...current,
      [product.id]: Math.min((current[product.id] || 0) + 1, product.stock)
    }));
    setNotice(`${displayCardName(product)} added to basket`);
  }

  function setQty(product: Product, quantity: number) {
    setCart((current) => {
      const next = { ...current };
      if (quantity <= 0) delete next[product.id];
      else next[product.id] = Math.min(quantity, product.stock);
      return next;
    });
    setBasketChange("");
    setNotice(quantity <= 0 ? `${displayCardName(product)} removed from the basket` : `${displayCardName(product)} quantity updated`);
  }

  function chooseView(next: "list" | "grid") {
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  }

  function saveSearch() {
    const href = `${window.location.pathname}${window.location.search}`;
    if (!href.startsWith("/")) return;
    const label = savedSearchLabel(filters);
    const next = [{ label, href }, ...savedSearches.filter((item) => item.href !== href)].slice(0, 8);
    setSavedSearches(next);
    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    if (!userId) {
      setNotice("Search saved on this device. Sign in to keep it with your account.");
      return;
    }
    void supabase.auth.getSession().then(async ({ data }) => {
      const token = data.session?.access_token;
      if (!token) {
        setNotice("Search saved on this device. Sign in to keep it with your account.");
        return;
      }
      const response = await fetch("/api/account/saved-searches", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", label, href, filters, notifyEnabled: false })
      });
      const body = await response.json().catch(() => ({}));
      setNotice(response.ok ? "Search saved to your account. Matching-listing alerts stay off until you turn them on. Email is not sent." : body.error || "The search was saved on this device only.");
    });
  }

  function chooseSuggestion(item: MarketSuggestion) {
    setQInput(item.query);
    setFilters((current) => ({ ...current, q: item.query, page: 1 }));
    setSuggestions([]);
    setSuggestIndex(-1);
    setSuggestOpen(false);
  }

  function chooseGame(item: string) {
    patchFilters({
      game: item,
      setName: "Any set",
      lane: item === "All games" ? lane : "all",
      language: language !== "Any language" && !languagesFor(item).includes(language) ? "Any language" : language,
      condition: (POKEMON_NOTES as readonly string[]).includes(condition) && item !== "Pokémon" && item !== "All games" ? "Any condition" : condition,
      rarity: "Any rarity"
    });
    setGamesOpen(false);
    setNavOpen(false);
  }

  function chooseLane(next: MarketFilters["lane"]) {
    setNavOpen(false);
    if (next === "sports" && game !== "All games" && !SPORTS_GAMES.includes(game as (typeof SPORTS_GAMES)[number])) {
      patchFilters({ lane: next, game: "All games" });
      return;
    }
    patchFilters({ lane: next });
  }

  function openListing(id: string) {
    const product = [...groups.flatMap((group) => group.offers?.length ? group.offers : [group.product]), ...rails.recent, ...rails.underFive, ...rails.sealed].find((item) => item.id === id);
    if (product) rememberViewed(product, `/listing/${product.id}`);
    setSelectedId(id);
    setBasketOpen(false);
  }

  function resetFilters() {
    setQInput("");
    setSuggestions([]);
    setSuggestIndex(-1);
    setSuggestOpen(false);
    setFilters(defaultMarketFilters());
  }

  const pageCount = countsPending || countsUnavailable ? Math.max(filters.page, groups.length === filters.pageSize ? filters.page + 1 : filters.page) : Math.max(1, Math.ceil(totalGroups / filters.pageSize));
  const pageNumbers = countsPending || countsUnavailable ? [filters.page] : [...new Set([1, pageCount, filters.page - 2, filters.page - 1, filters.page, filters.page + 1, filters.page + 2])].filter((number) => number >= 1 && number <= pageCount).sort((a, b) => a - b);

  async function optimiseBasket() {
    const requestId = optimiseRequest.current + 1;
    optimiseRequest.current = requestId;
    setOptimising(true);
    setOptimiseError("");
    setPlan(null);
    try {
      const session = (await supabase.auth.getSession()).data.session;
      const items = Object.entries(cart)
        .filter(([, quantity]) => quantity > 0)
        .map(([product_id, quantity]) => ({ product_id, quantity }));
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      const response = await fetch("/api/basket/optimise", {
        method: "POST",
        headers,
        body: JSON.stringify({
          items,
          preferences: {
            goal: optimiseGoal,
            minimumCondition: minimumCondition || null,
            preferredSellerIds: preferredSellers
          }
        })
      });
      const data = await response.json();
      if (requestId !== optimiseRequest.current) return;
      if (!response.ok) throw new Error(data.error || "The basket could not be optimised.");
      setPlan(readBasketPlan(data, items));
    } catch (error) {
      if (requestId !== optimiseRequest.current) return;
      setOptimiseError(error instanceof Error ? error.message : "The basket could not be optimised.");
    } finally {
      if (requestId === optimiseRequest.current) setOptimising(false);
    }
  }

  async function useOptimisedBasket() {
    if (!plan || plan.same) return;
    setOptimising(true);
    setOptimiseError("");
    try {
      const session = (await supabase.auth.getSession()).data.session;
      const items = Object.entries(cart)
        .filter(([, quantity]) => quantity > 0)
        .map(([product_id, quantity]) => ({ product_id, quantity }));
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      const response = await fetch("/api/basket/optimise", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "accept",
          basis: plan.basis,
          items,
          seen: plan.seen,
          preferences: {
            goal: optimiseGoal,
            minimumCondition: minimumCondition || null,
            preferredSellerIds: preferredSellers
          }
        })
      });
      const data = await response.json();
      if (data.stale === "listings") {
        setPlan(readBasketPlan(data, plan.basis));
        setOptimiseError(data.error || "A listing changed. Review the revised basket.");
        return;
      }
      if (!response.ok || data.accepted !== true) throw new Error(data.error || "The basket could not be updated.");
      const next: Record<string, number> = {};
      for (const item of plan.items) {
        if (!item.productId || item.quantity < 1) continue;
        next[item.productId] = (next[item.productId] ?? 0) + item.quantity;
      }
      setCart(next);
      setNotice("Basket updated. Checkout still checks every listing before payment.");
    } catch (error) {
      setOptimiseError(error instanceof Error ? error.message : "The basket could not be updated.");
    } finally {
      setOptimising(false);
    }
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

  function pageHref(page: number) {
    const params = writeMarketFilters({ ...filters, page });
    const query = params.toString();
    return query ? `/?${query}` : "/";
  }

  return (
    <div className={filtersAreHome(filters) ? "market" : "market is-searching"}>
      <SkipLink />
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
            <a href="/games">Games</a>
            <a href="/sealed">Sealed</a>
            {sealedListings.length > 0 && <button type="button" className={lane === "sealed" ? "is-on" : ""} aria-pressed={lane === "sealed"} onClick={() => chooseLane("sealed")}>Sealed products</button>}
            <button type="button" className={lane === "sports" ? "is-on" : ""} aria-pressed={lane === "sports"} onClick={() => chooseLane("sports")}>Sports cards</button>
            <a href={userId ? "/account" : "/signup"}>Sell</a>
            <a href="/account/collection">Collection</a>
            <details className="mk-more">
              <summary>More</summary>
              <div>
                <a href="/account/scan">Scan a card</a>
                <a href="/account/collection?tab=Wishlist">Wishlist</a>
                <a href="/account/messages">Messages</a>
                <a href="/account/offers">Offers</a>
              </div>
            </details>
          </nav>
          <div className="mk-search">
            <label>
              <span className="sr">Search cards, sets or collector numbers</span>
              <input
                value={qInput}
                onChange={(event) => { setQInput(event.target.value); setSuggestIndex(-1); setSuggestOpen(true); }}
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => { window.setTimeout(() => setSuggestOpen(false), 120); }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setSuggestions([]);
                    setSuggestIndex(-1);
                    setSuggestOpen(false);
                    return;
                  }
                  if (!suggestions.length || qInput.trim().length < 2) return;
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setSuggestOpen(true);
                    setSuggestIndex((current) => (current + 1) % suggestions.length);
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setSuggestOpen(true);
                    setSuggestIndex((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
                  } else if (event.key === "Enter" && suggestIndex >= 0) {
                    event.preventDefault();
                    chooseSuggestion(suggestions[suggestIndex]);
                  } else if (event.key === "Enter") {
                    setSuggestOpen(false);
                    setSuggestions([]);
                    setSuggestIndex(-1);
                  }
                }}
                placeholder="Search cards, sets or numbers"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={suggestOpen && suggestions.length > 0 && qInput.trim().length >= 2}
                aria-controls={suggestOpen && suggestions.length > 0 && qInput.trim().length >= 2 ? "search-suggestions" : undefined}
                aria-activedescendant={suggestIndex >= 0 ? `search-suggestion-${suggestIndex}` : undefined}
              />
            </label>
            {suggestOpen && suggestions.length > 0 && qInput.trim().length >= 2 && (
              <ul id="search-suggestions" className="mk-suggest-list" role="listbox" aria-label="Search suggestions">
                {suggestions.map((item, index) => (
                    <li key={`${item.kind}-${item.query}`} id={`search-suggestion-${index}`} role="option" aria-selected={index === suggestIndex}>
                      <button type="button" className={index === suggestIndex ? "is-on" : ""} onClick={() => chooseSuggestion(item)}>
                        {item.image ? <picture>{featuredPhotoSources(item.image).srcSet ? <source type="image/avif" srcSet={featuredPhotoSources(item.image).srcSet} sizes="36px" /> : null}<img src={featuredPhotoSources(item.image).src} alt="" width={36} height={50} loading="lazy" decoding="async" /></picture> : <span className="mk-suggest-blank" aria-hidden="true" />}
                        <span>
                          <strong>{item.label}</strong>
                          <small>{item.kind === "set" ? "Set" : [item.kind === "number" ? "Collector number" : "Card", item.detail].filter(Boolean).join(" · ")}</small>
                        </span>
                      </button>
                    </li>
                ))}
              </ul>
            )}
          </div>
          <div className="mk-nav-actions">
            <ThemeToggle />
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
              <button type="button" aria-expanded={gamesOpen} aria-controls={gamesOpen ? "all-games-menu" : undefined} onClick={() => setGamesOpen((open) => !open)}>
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

      <main className="mk-shell mk-main" id="content" tabIndex={-1}>
        {source === "loading" && <LoadingBlock label="Loading the market." />}
        {source === "unavailable" && <p className="mk-banner" role="alert">The market could not be loaded. Refresh the page to try again.</p>}
        {!COMMERCIAL_TRADING_OPEN ? <p className="mk-banner" role="status">{COMMERCIAL_TRADING_CLOSED_MESSAGE}</p> : null}
        {notice && <p className="mk-notice" role="status">{notice}</p>}

        <section className={filtersAreHome(filters) ? "mk-hero" : "mk-hero is-compact"}>
          <div className={featured.length ? "mk-hero-grid" : "mk-hero-grid is-plain"}>
            <div>
              <p className="mk-kicker">UK trading card marketplace</p>
              <h1>Collect More. Sell Smarter.</h1>
              <p>{COMMERCIAL_TRADING_OPEN ? "Compare a real listing’s condition, price and seller, then check out in pounds." : "Compare a real listing’s condition, price and seller. Buying stays closed until a separate approval."}</p>
              <div className="mk-hero-actions">
                <a className="mk-cta" href="#market">{COMMERCIAL_TRADING_OPEN ? "Buy cards" : "Browse cards"}</a>
                <a className="mk-cta mk-cta-gold" href={userId ? "/account" : "/signup"}>Start selling</a>
              </div>
            </div>
            <FeaturedCards cards={featured} />
          </div>
          {homeBrowse && (
            <nav className="mk-categories" aria-label="Card games">
              {FEATURED_GAMES.map((item) => (
                <button key={item} type="button" onClick={() => chooseGame(item)}>
                  <i className={`mk-cat-mark is-${gameHue(item)}`} aria-hidden="true" />
                  <strong>{gameLabel(item)}</strong>
                  <span>{(() => { const found = initial?.browse.find((entry) => entry.name === item); return found ? (found.sets.length === 1 ? "1 set listed" : `${found.sets.length} sets listed`) : "Open listings"; })()}</span>
                </button>
              ))}
              <button type="button" onClick={() => chooseLane("sports")}>
                <i className="mk-cat-mark" aria-hidden="true" />
                <strong>Sports cards</strong>
                <span>Open listings</span>
              </button>
              <button type="button" onClick={() => chooseLane("graded")}>
                <i className="mk-cat-mark" aria-hidden="true" />
                <strong>Graded cards</strong>
                <span>Open listings</span>
              </button>
              <a href="/sealed">
                <i className="mk-cat-mark" aria-hidden="true" />
                <strong>Sealed products</strong>
                <span>{sealedListings.length === 0 ? "Catalogue" : sealedListings.length === 1 ? "1 listing" : `${sealedListings.length} listings`}</span>
              </a>
              {sealedListings.length > 0 && (
                <button type="button" onClick={() => chooseLane("sealed")}>
                  <i className="mk-cat-mark" aria-hidden="true" />
                  <strong>Sealed in this search</strong>
                  <span>{sealedListings.length === 1 ? "1 listing" : `${sealedListings.length} listings`}</span>
                </button>
              )}
            </nav>
          )}
          <ul className="mk-trust">
            <li>
              <strong>Buyer protection</strong>
              <span>Tracking within 5 days, or you are refunded. A business sale can be cancelled for 14 days after the parcel arrives.</span>
            </li>
            <li>
              <strong>UK marketplace</strong>
              <span>Prices in pounds. Postage is charged once for each seller.</span>
            </li>
            <li>
              <CommissionNotice kind="headline" />
              <span><CommissionNotice kind="summary" /></span>
            </li>
          </ul>
          {initial?.browse.length ? (
            <nav className="mk-browse" aria-label="Games in stock">
              {initial.browse.map((entry) => <a key={entry.href} href={entry.href}>{entry.name}</a>)}
            </nav>
          ) : null}
        </section>

        {recentCards.length > 0 && (
          <Rail title="Recently viewed">
            {recentCards.map((product) => (
              <a key={product.id} href={product.href}>
                {product.image ? <picture>{featuredPhotoSources(product.image).srcSet ? <source type="image/avif" srcSet={featuredPhotoSources(product.image).srcSet} sizes="72px" /> : null}<img className="mk-face" src={featuredPhotoSources(product.image).src} alt="" width={72} height={100} loading="lazy" decoding="async" /></picture> : null}
                <strong>{product.name}</strong>
                <span>{[product.setName, product.number].filter(Boolean).join(" · ")}</span>
                <b>{gbp(product.pricePence)}</b>
              </a>
            ))}
          </Rail>
        )}

        {homeBrowse && recent.filter((product) => !groups.some((group) => group.product.id === product.id)).length > 0 && (
          <Rail title="Recently listed">
            {recent.filter((product) => !groups.some((group) => group.product.id === product.id)).map((product) => (
              <button key={product.id} type="button" onClick={() => openListing(product.id)}>
                <CardFace product={product} />
                <strong>{displayCardName(product)}</strong>
                <span>{[product.set_name, gameLabel(product.game)].filter(Boolean).join(" · ")}</span>
                <b>{gbp(product.price_pence)}</b>
              </button>
            ))}
          </Rail>
        )}

        {homeBrowse && popularSets.length > 0 && (
          <Rail title="Popular sets">
            {popularSets.map((item) => (
              <button key={`${item.game}-${item.name}`} type="button" onClick={() => patchFilters({ game: item.game, setName: item.name, lane: "all" })}>
                <strong>{item.name}</strong>
                <span>{gameLabel(item.game)}</span>
                <b>{item.count === 1 ? "1 listing" : `${item.count} listings`}</b>
              </button>
            ))}
          </Rail>
        )}

        {homeBrowse && underFive.filter((product) => !groups.some((group) => group.product.id === product.id)).length > 0 && (
          <Rail title="Under £5">
            {underFive.filter((product) => !groups.some((group) => group.product.id === product.id)).map((product) => (
              <button key={product.id} type="button" onClick={() => openListing(product.id)}>
                <CardFace product={product} />
                <strong>{displayCardName(product)}</strong>
                <span>{product.condition}</span>
                <b>{gbp(product.price_pence)}</b>
              </button>
            ))}
          </Rail>
        )}

        {homeBrowse && sealedListings.filter((product) => !groups.some((group) => group.product.id === product.id)).length > 0 && (
          <Rail title="Sealed products">
            {sealedListings.filter((product) => !groups.some((group) => group.product.id === product.id)).slice(0, 8).map((product) => (
              <button key={product.id} type="button" onClick={() => openListing(product.id)}>
                <CardFace product={product} />
                <strong>{displayCardName(product)}</strong>
                <span>{[product.set_name, gameLabel(product.game)].filter(Boolean).join(" · ")}</span>
                <b>{gbp(product.price_pence)}</b>
              </button>
            ))}
          </Rail>
        )}

        <div className="mk-layout">
          {filtersOpen ? <button type="button" className="mk-filter-scrim" aria-label="Close filters" onClick={() => setFiltersOpen(false)} /> : null}
          <aside className={filtersOpen ? "mk-filters is-open" : "mk-filters"}>
            <div className="mk-filter-head">
              <h2>Filters</h2>
              <button type="button" onClick={() => setFiltersOpen(false)}>Close</button>
              <button onClick={resetFilters}>Reset</button>
            </div>
            {marketLanguages(game).length > 0 && (
              <label>
                Language
                <select value={language} onChange={(event) => {
                  const next = event.target.value;
                  patchFilters({
                    language: next,
                    setName: setName !== "Any set" && !setMatchesLanguage(setName, next, marketLanguages(game)) ? "Any set" : setName
                  });
                }}>
                  <option>Any language</option>
                  {marketLanguages(game).map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
            )}
            <label>
              Condition
              <select value={condition} onChange={(event) => patchFilters({ condition: event.target.value })}>
                {(game === "Pokémon" || game === "All games" ? [...CONDITIONS, ...POKEMON_NOTES] : CONDITIONS).map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>
              Set
              <select value={sets.includes(setName) ? setName : "Any set"} onChange={(event) => patchFilters({ setName: event.target.value })}>
                {sets.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <div className="rarity-picker rarity-filter">
              <button type="button" aria-expanded={rarityOpen} onClick={() => setRarityOpen((open) => !open)}>
                Rarity{chosenRarities.length ? ` (${chosenRarities.length})` : ""}
              </button>
              {rarityOpen ? (
                <>
                  <input type="search" value={rarityQuery} placeholder="Search rarities" aria-label="Search rarities" onChange={(event) => setRarityQuery(event.target.value)} />
                  <div className="rarity-options">
                    {(() => {
                      const query = rarityQuery.trim().toLowerCase();
                      const matched = rarityChoices.filter((item) => item.toLowerCase().includes(query));
                      return [...matched.filter((item) => chosenRarities.includes(item)), ...matched.filter((item) => !chosenRarities.includes(item))].slice(0, 12);
                    })().map((item) => (
                      <label key={item}>
                        <input
                          type="checkbox"
                          checked={chosenRarities.includes(item)}
                          onChange={() => {
                            const next = chosenRarities.includes(item) ? chosenRarities.filter((value) => value !== item) : [...chosenRarities, item].slice(0, RARITY_LIMIT);
                            patchFilters({ rarity: next.length ? next.join("|") : "Any rarity" });
                          }}
                        />
                        <span>{item}</span>
                      </label>
                    ))}
                  </div>
                  <p className="mk-fine">Choose up to {RARITY_LIMIT}. {rarityChoices.length} rarities match this game.</p>
                </>
              ) : null}
            </div>
            <label>
              Product type
              <select value={productType} onChange={(event) => patchFilters({ productType: event.target.value })}>
                {["Any type", "Single", "Graded", "Sealed", "Bundle"].map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>
              Min price (£)
              <input inputMode="decimal" value={minPounds} placeholder="Any" onChange={(event) => patchFilters({ minPounds: event.target.value })} />
            </label>
            <label>
              Max price (£)
              <input
                inputMode="decimal"
                value={maxPounds}
                placeholder="Any"
                onChange={(event) => patchFilters({ maxPounds: event.target.value })}
              />
            </label>
            <label>
              Finish
              <input value={filters.finish} placeholder="Any" onChange={(event) => patchFilters({ finish: event.target.value })} />
            </label>
            <label>
              Edition
              <input value={filters.edition} placeholder="Any" onChange={(event) => patchFilters({ edition: event.target.value })} />
            </label>
            <label>
              Grading company
              <input value={filters.grader} placeholder="Any" onChange={(event) => patchFilters({ grader: event.target.value })} />
            </label>
            <label>
              Grade
              <input value={filters.grade} placeholder="Any" onChange={(event) => patchFilters({ grade: event.target.value })} />
            </label>
            <ul className="mk-promise">
              <li>Condition written in full, not a code</li>
              <li>Price is the price. No seller fees to decode</li>
              <li>UK delivery at checkout</li>
            </ul>
          </aside>

          <section className="mk-results" id="market" aria-busy={searching}>
            <div className="mk-toolbar">
              <div>
                <h2>{marketTitle}</h2>
                <p>{source === "loading" || (searching && groups.length === 0) ? "Loading results." : source !== "live" ? (searchMessage || "Results are unavailable.") : countsPending ? "Counting results." : countsUnavailable ? "The exact count is not available yet." : `${totalGroups} card${totalGroups === 1 ? "" : "s"} · ${totalListings} listing${totalListings === 1 ? "" : "s"}`}</p>
              </div>
              <div className="mk-toolbar-actions">
                <button className="mk-text-btn" onClick={() => setFiltersOpen((open) => !open)}>
                  {filtersOpen ? "Hide filters" : "Filters"}
                </button>
                <label>
                  <span className="sr">Sort</span>
                  <select value={sort} onChange={(event) => patchFilters({ sort: event.target.value as MarketSort })}>
                    <option value="relevance">Relevance</option>
                    <option value="price-asc">Price: low to high</option>
                    <option value="price-desc">Price: high to low</option>
                    <option value="newest">Recently listed</option>
                    <option value="name">Name</option>
                    <option value="stock">Most in stock</option>
                  </select>
                </label>
                <label>
                  <span className="sr">Results per page</span>
                  <select value={String(filters.pageSize)} onChange={(event) => patchFilters({ pageSize: Number(event.target.value) })}>
                    {PAGE_SIZES.map((size) => <option key={size} value={size}>{size} per page</option>)}
                  </select>
                </label>
                <div className="mk-view" role="group" aria-label="Layout">
                  <button className={view === "grid" ? "is-on" : ""} onClick={() => chooseView("grid")}>Cards</button>
                  <button className={view === "list" ? "is-on" : ""} onClick={() => chooseView("list")}>List</button>
                </div>
              </div>
            </div>
            {savedSearches.length > 0 && (
              <div className="mk-chips" aria-label="Saved searches">
                {savedSearches.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}
              </div>
            )}
            {!filtersAreHome(filters) && (
              <div className="mk-chips" aria-label="Active filters">
                {filters.q ? <button type="button" onClick={() => { setQInput(""); patchFilters({ q: "" }); }}>Search: {filters.q} ×</button> : null}
                {filters.game !== "All games" ? <button type="button" onClick={() => patchFilters({ game: "All games" })}>{filters.game} ×</button> : null}
                {filters.lane !== "all" ? <button type="button" onClick={() => patchFilters({ lane: "all" })}>{laneLabel(filters.lane)} ×</button> : null}
                {filters.productType !== "Any type" ? <button type="button" onClick={() => patchFilters({ productType: "Any type" })}>{filters.productType} ×</button> : null}
                {filters.language !== "Any language" ? <button type="button" onClick={() => patchFilters({ language: "Any language" })}>{filters.language} ×</button> : null}
                {filters.condition !== "Any condition" ? <button type="button" onClick={() => patchFilters({ condition: "Any condition" })}>{filters.condition} ×</button> : null}
                {filters.setName !== "Any set" ? <button type="button" onClick={() => patchFilters({ setName: "Any set" })}>{filters.setName} ×</button> : null}
                {filters.finish ? <button type="button" onClick={() => patchFilters({ finish: "" })}>Finish: {filters.finish} ×</button> : null}
                {filters.edition ? <button type="button" onClick={() => patchFilters({ edition: "" })}>Edition: {filters.edition} ×</button> : null}
                {filters.grader ? <button type="button" onClick={() => patchFilters({ grader: "" })}>Grading company: {filters.grader} ×</button> : null}
                {filters.grade ? <button type="button" onClick={() => patchFilters({ grade: "" })}>Grade: {filters.grade} ×</button> : null}
                {filters.minPounds ? <button type="button" onClick={() => patchFilters({ minPounds: "" })}>From £{filters.minPounds} ×</button> : null}
                {filters.maxPounds ? <button type="button" onClick={() => patchFilters({ maxPounds: "" })}>Up to £{filters.maxPounds} ×</button> : null}
                {chosenRarities.map((item) => <button type="button" key={item} onClick={() => { const next = chosenRarities.filter((value) => value !== item); patchFilters({ rarity: next.length ? next.join("|") : "Any rarity" }); }}>{item} ×</button>)}
                <button type="button" onClick={resetFilters}>Clear filters</button>
                <button type="button" onClick={saveSearch}>Save this search</button>
                <a href="/account/collection?tab=Alerts">Stock alerts</a>
              </div>
            )}

            {source === "loading" || (searching && groups.length === 0) ? <LoadingBlock label="Loading results." /> : source !== "live" ? null : countsPending && groups.length === 0 ? <LoadingBlock label="Counting results." /> : !countsPending && !countsUnavailable && totalGroups === 0 ? (
              <div className="mk-empty">
                <p>{homeBrowse ? "No cards are listed right now." : "No listings match those filters."}</p>
                {!homeBrowse ? <p>Try a card name, set or collector number, or clear the filters to see the full market.</p> : null}
                <button onClick={resetFilters}>Clear filters</button>
                <button type="button" className="mk-text-btn" onClick={resetFilters}>Reset search</button>
                <p><a href="/account/collection?tab=Alerts">Stock alerts live with your collection.</a> A saved search can watch for matching listings after you turn that alert on. Email is not sent.</p>
              </div>
            ) : view === "list" ? (
              <div className="mk-table">
                <div className="mk-row mk-head">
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
                        <strong><a href={listingHref(group)} onClick={(event) => event.stopPropagation()}>{displayCardName(group.product)}</a></strong>
                        <small className="mk-sub"><RarityBadge game={group.product.game} rarity={group.product.rarity} /> {[group.product.finish, group.product.edition].filter(Boolean).join(" · ") || (!group.product.rarity ? group.product.game : "")}</small>
                        <small>{group.sellers} seller{group.sellers === 1 ? "" : "s"}</small>
                      </div>
                    </div>
                    <div className="mk-set">
                      <span>{group.product.set_name || "Set not listed"}</span>
                      <small>{[group.product.set_code, shownCardNumber(group.product)].filter(Boolean).join(" · ") || group.product.game}</small>
                    </div>
                    <div>{group.sellers}</div>
                    <div className={group.stock === 1 ? "mk-stock-low" : "mk-stock-ok"}>{group.stock === 1 ? "Only 1" : group.stock}</div>
                    <div className="mk-price">{gbp(group.low)}</div>
                    <button
                      className="mk-add"
                      aria-label={group.sellers === 1 && !group.slug && !purchaseBlocked(group.product) ? `Add ${displayCardName(group.product)} to the basket` : `View ${displayCardName(group.product)}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (group.sellers === 1 && !group.slug && !purchaseBlocked(group.product)) add(group.product);
                        else openGroup(group);
                      }}
                    >
                      {group.sellers === 1 && !group.slug && !purchaseBlocked(group.product) ? "Add" : "View"}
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
                    <h3><a href={listingHref(group)} onClick={(event) => event.stopPropagation()}>{displayCardName(group.product)}</a></h3>
                    <ListingFacts product={group.product} />
                    <p>{group.sellers} seller{group.sellers === 1 ? "" : "s"}</p>
                    <div>
                      <strong className="mk-price">{gbp(group.low)}</strong>
                      <button className="mk-add" aria-label={group.sellers === 1 && !group.slug && !purchaseBlocked(group.product) ? `Add ${displayCardName(group.product)} to the basket` : `View ${displayCardName(group.product)}`} onClick={(event) => { event.stopPropagation(); if (group.sellers === 1 && !group.slug && !purchaseBlocked(group.product)) add(group.product); else openGroup(group); }}>{group.sellers === 1 && !group.slug && !purchaseBlocked(group.product) ? "Add" : "View"}</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            {source === "live" && (countsPending || countsUnavailable ? filters.page > 1 || groups.length === filters.pageSize : totalGroups > filters.pageSize) && (
              <nav className="mk-pages" aria-label="Pages">
                {filters.page > 1 ? <a href={pageHref(filters.page - 1)} onClick={(event) => { event.preventDefault(); patchFilters({ page: filters.page - 1 }, false); }}>Previous</a> : <span>Previous</span>}
                {pageNumbers.map((number, index) => (
                  <span key={number}>
                    {index > 0 && pageNumbers[index - 1] !== number - 1 ? <span aria-hidden="true">…</span> : null}
                    <a href={pageHref(number)} aria-current={number === filters.page ? "page" : undefined} onClick={(event) => { event.preventDefault(); patchFilters({ page: number }, false); }}>{number}</a>
                  </span>
                ))}
                {filters.page < pageCount ? <a href={pageHref(filters.page + 1)} onClick={(event) => { event.preventDefault(); patchFilters({ page: filters.page + 1 }, false); }}>Next</a> : <span>Next</span>}
              </nav>
            )}
          </section>
        </div>

        <details className="mk-steps">
          <summary>How buying works</summary>
          <ol>
            <li><strong>Search the card.</strong> Filter by game, set, condition, rarity and the most you want to pay.</li>
            <li><strong>Read the copy.</strong> Each row is one listing, so a played copy never hides behind a near mint price.</li>
            <li><strong>{COMMERCIAL_TRADING_OPEN ? "Check out in GBP." : "Buying stays closed."}</strong> {COMMERCIAL_TRADING_OPEN ? "Stripe takes payment and collects a UK shipping address." : "Listings can be compared. Checkout stays closed until a separate approval."}</li>
          </ol>
        </details>
      <footer className="mk-foot">
        <div className="mk-shell">
          <div>
            <strong>GrandmasterTCG</strong>
            <span>UK trading-card marketplace. Game names and card names are trademarks of their owners.</span>
            <span>Pokémon card data is from <a href="https://tcgdex.dev">TCGdex</a> under the MIT Licence. Copyright (c) 2021 TCGdex. GrandmasterTCG is not produced, endorsed, or affiliated with Nintendo, The Pokémon Company, or TCGdex.</span>
            <span>{COMPANY_STATEMENT}</span>
            <span>{REGISTERED_OFFICE_NOTE}</span>
          </div>
          <nav aria-label="Shop">
            <a href="#market">{COMMERCIAL_TRADING_OPEN ? "Buy cards" : "Browse cards"}</a>
            <a href={userId ? "/account" : "/signup"}>Start selling</a>
            <a href="/sealed">Sealed products</a>
            <a href="/support">Support centre</a>
            <a href="mailto:support@grandmastertcg.co.uk">support@grandmastertcg.co.uk</a>
          </nav>
          <nav aria-label="Legal">
            <a href="/terms">Terms and conditions</a>
            <a href="/privacy">Privacy notice</a>
            <a href="/contact">Contact</a>
            <a href="/fees">Fees</a>
          </nav>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </footer>
    </main>

      {selected && (
        <div className="mk-scrim" onClick={() => setSelectedId(null)}>
          <aside className="mk-drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={selected.name}>
            <button className="mk-close" onClick={() => setSelectedId(null)}>Close</button>
            <CardSides product={selected} />
            <p className="mk-game">{selected.game}</p>
            <h2>{displayCardName(selected)}</h2>
            <p className="mk-meta">
              {[selected.set_name, shownCardNumber(selected), selected.finish].filter(Boolean).join(" · ")} <RarityBadge game={selected.game} rarity={selected.rarity} />
            </p>
            <p className="mk-meta">Sold by {selected.seller_name || "GrandmasterTCG"} · {sellerKindLabel(selected.seller_kind ?? (selected.seller_business ? "business" : selected.seller_name ? "private" : "business"), selected.seller_name)}{sellerRecord(selected.completed_parcels)}{languagesFor(selected.game).length > 1 ? ` · ${cardLanguage(selected.game, selected.language) ?? "Language not recorded"}` : ""}{bundleSize(selected.bundle_size) > 1 ? ` · bundle of ${bundleSize(selected.bundle_size)} cards` : ""}</p>
            {sellerLine(selected) && <p className="mk-meta">{sellerLine(selected)}</p>}
            <p className="mk-fine">This card on its own is {parcelQuote([{ postageSize: selected.postage_size, quantity: 1, unitPricePence: selected.price_pence, graded: saleCondition(selected.condition) == null, cardsInListing: bundleSize(selected.bundle_size) }]).label}, {gbp(parcelQuote([{ postageSize: selected.postage_size, quantity: 1, unitPricePence: selected.price_pence, graded: saleCondition(selected.condition) == null, cardsInListing: bundleSize(selected.bundle_size) }]).pence)}. Up to 7 raw cards from the same seller stay a Large Letter. An 8th raw card, a 3rd graded card, or a thicker mix moves the parcel to a Small Parcel, still charged once. Cards of £75 or under go by Royal Mail Tracked 48. Packaging is not included. Cards from that seller over £75 are sent Special Delivery by 1pm, with cover up to £750. The seller has 5 days to add a tracking number. If they do not, you are refunded. If the card sells out before payment finishes, you are refunded. {!selected.seller_name || selected.seller_business ? "You can cancel for 14 days after the parcel arrives. You pay the return postage unless the card was not as listed." : "This is a private sale, so there is no 14-day cancellation. The card still has to match the listing."}</p>
            <PostageRates />
            {selected.description && <p>{selected.description}</p>}
            {postageNote && (
              <div className="mk-copies">
                <h3>More cards from this seller</h3>
                <p className="mk-fine">Postage from {selected.seller_name || "GrandmasterTCG"} is {gbp(postageNote.now.pence)}, {postageNote.now.label}. {postageNote.another.pence === postageNote.now.pence ? "Another raw card from this seller does not change that postage." : `Another raw card from this seller changes it to ${gbp(postageNote.another.pence)}, ${postageNote.another.label}.`}</p>
                {COMMERCIAL_TRADING_OPEN ? cheapMates.map((product) => (
                  <button key={product.id} onClick={() => add(product)}>
                    <span>{displayCardName(product)}{bundleSize(product.bundle_size) > 1 ? ` · ${bundleSize(product.bundle_size)} cards` : ""}</span>
                    <b>{gbp(product.price_pence)}</b>
                  </button>
                )) : null}
              </div>
            )}
            <div className="mk-offer">
              <div>
                <span>{selected.condition}{selected.cert_number ? ` · Cert ${selected.cert_number}` : ""}</span>
                <strong>{gbp(selected.price_pence)}</strong>
                <small>{selected.stock === 1 ? "Only 1 in stock" : `${selected.stock} available`}</small>
              </div>
              {purchaseBlocked(selected) ? <p>{purchaseClosedMessage(selected)}</p> : <button className="mk-add" aria-label={`Add ${displayCardName(selected)} to the basket`} onClick={() => add(selected)}>Add to basket</button>}
            </div>
            {copies.length > 0 && (
              <div className="mk-copies">
                <h3>All copies of this card</h3>
                {copies.map((copy) => (
                  <button key={copy.id} className={copy.id === selected.id ? "is-on" : ""} onClick={() => setSelectedId(copy.id)}>
                    <span>{copy.condition}</span>
                    <span>{copy.stock} in stock</span>
                    <b>{gbp(copy.price_pence)}</b>
                  </button>
                ))}
                {copies.length < offersTotal && (
                  <button type="button" onClick={() => {
                    const nextPage = offerPage + 1;
                    fetch(`/api/products?listing=${selected.id}&offerPage=${nextPage}`)
                      .then(async (response) => {
                        if (!response.ok) return;
                        const data = await response.json();
                        const more = Array.isArray(data.group?.offers) ? data.group.offers as Product[] : [];
                        setOfferPage(nextPage);
                        setGroups((current) => current.map((group) => {
                          if (group.product.id !== selected.id && !group.offers?.some((offer) => offer.id === selected.id)) return group;
                          const seen = new Set((group.offers ?? []).map((offer) => offer.id));
                          return { ...group, offers: [...(group.offers ?? []), ...more.filter((offer) => !seen.has(offer.id))] };
                        }));
                      })
                      .catch(() => undefined);
                  }}>Load more sellers</button>
                )}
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
            {basketChange ? <p className="mk-notice" role="status">{basketChange}</p> : null}
            {count === 0 ? (
              <p>Your basket is empty. Add a listing to get started.</p>
            ) : (
              <>
                <p className="mk-fine">Cards from the same seller are one parcel. Postage is charged once for that seller. Up to 7 raw cards stay a Large Letter. An 8th raw card, a 3rd graded card, or a thicker mix moves that parcel to a Small Parcel.</p>
                {[...basketItems.filter((product) => cart[product.id]).reduce((groups, product) => {
                  const key = product.seller_id || "shop";
                  const current = groups.get(key) ?? { key, name: product.seller_name || "GrandmasterTCG", products: [] as Product[], cardPence: 0 };
                  current.products.push(product);
                  current.cardPence += product.price_pence * (cart[product.id] || 0);
                  groups.set(key, current);
                  return groups;
                }, new Map<string, { key: string; name: string; products: Product[]; cardPence: number }>()).values()].map((section) => {
                  const postageGroup = postageGroups.find((group) => group.name === section.name);
                  return (
                  <section key={section.key} aria-label={section.name}>
                    <h3>{section.name}</h3>
                <ul>
                  {section.products.map((product) => (
                    <li key={product.id}>
                      <div>
                        <strong>{displayCardName(product)}{bundleSize(product.bundle_size) > 1 ? ` · ${bundleSize(product.bundle_size)} cards` : ""}</strong>
                        <small>{product.condition} · {gbp(product.price_pence)}</small>
                        <small>{product.stock === 1 ? "Only 1 available" : `${product.stock} available`}</small>
                        {(cart[product.id] || 0) > product.stock ? <small className="mk-yours">This quantity is no longer available.</small> : null}
                        {userId && product.seller_id === userId && <small className="mk-yours">Your listing</small>}
                        {sellerLine(product) && <small>{sellerLine(product)}</small>}
                      </div>
                      <div className="mk-qty">
                        <button onClick={() => setQty(product, (cart[product.id] || 0) - 1)} aria-label={`Remove one ${displayCardName(product)}`}>−</button>
                        <span>{cart[product.id]}</span>
                        <button onClick={() => setQty(product, (cart[product.id] || 0) + 1)} aria-label={`Add another ${displayCardName(product)}`} disabled={(cart[product.id] || 0) >= product.stock}>+</button>
                        <button type="button" className="mk-text-btn" onClick={() => setQty(product, 0)} aria-label={`Remove ${displayCardName(product)} from the basket`}>Remove</button>
                      </div>
                    </li>
                  ))}
                </ul>
                    <p className="mk-total"><span>Cards from {section.name}</span><strong>{gbp(section.cardPence)}</strong></p>
                    {postageGroup ? <p className="mk-total"><span>Postage from {section.name} · {postageGroup.label}</span><strong>{gbp(postageGroup.pence)}</strong></p> : null}
                  </section>
                  );
                })}
                <p className="mk-total"><span>Cards</span><strong>{gbp(total)}</strong></p>
                {postageGroups.map((group, index) => (
                  <p className="mk-total" key={`${group.name}-${index}`}><span>Postage from {group.name} · {group.label}</span><strong>{gbp(group.pence)}</strong></p>
                ))}
                <p className="mk-total"><span>You pay</span><strong>{gbp(total + postage)}</strong></p>
                <fieldset className="mk-optimise-choice">
                  <legend>Optimise for</legend>
                  <label><input type="radio" name="optimise-goal" checked={optimiseGoal === "cost"} onChange={() => { setOptimiseGoal("cost"); setPlan(null); }} /> Lowest total cost</label>
                  <label><input type="radio" name="optimise-goal" checked={optimiseGoal === "deliveries"} onChange={() => { setOptimiseGoal("deliveries"); setPlan(null); }} /> Fewest sellers and deliveries</label>
                  <label>
                    Preferred minimum condition
                    <select value={minimumCondition} onChange={(event) => { setMinimumCondition(event.target.value); setPlan(null); }}>
                      <option value="">Keep the same condition</option>
                      {SALE_CONDITIONS.map((name) => <option key={name} value={name}>{name} or better</option>)}
                    </select>
                  </label>
                  {basketSellers.map(([sellerId, sellerName]) => (
                    <label key={sellerId}>
                      <input
                        type="checkbox"
                        checked={preferredSellers.includes(sellerId)}
                        onChange={() => {
                          setPreferredSellers((current) => current.includes(sellerId) ? current.filter((id) => id !== sellerId) : [...current, sellerId]);
                          setPlan(null);
                        }}
                      />
                      Prefer {sellerName}
                    </label>
                  ))}
                </fieldset>
                <p className="mk-fine" id="basket-optimise">Optimise basket compares other listings. Your basket stays as it is until you choose Use this basket.</p>
                <button type="button" className="mk-optimise" disabled={optimising || count === 0} onClick={optimiseBasket}>
                  {optimising ? "Checking sellers…" : "Optimise basket"}
                </button>
                {optimiseError && <p className="mk-checkout-error" role="alert">{optimiseError}</p>}
                {plan && (
                  <div className="mk-optimise-result">
                    <p>{plan.reason}</p>
                    <table className="mk-optimise-table">
                      <thead>
                        <tr><th></th><th>Original</th><th>Optimised</th></tr>
                      </thead>
                      <tbody>
                        <tr><th>Cards</th><td>{gbp(plan.comparison.originalCardPence)}</td><td>{gbp(plan.comparison.optimisedCardPence)}</td></tr>
                        <tr><th>Postage</th><td>{gbp(plan.comparison.originalPostagePence)}</td><td>{gbp(plan.comparison.optimisedPostagePence)}</td></tr>
                        <tr><th>Sellers</th><td>{plan.comparison.originalSellers}</td><td>{plan.comparison.optimisedSellers}</td></tr>
                        <tr><th>Total</th><td>{gbp(plan.comparison.originalTotalPence)}</td><td>{gbp(plan.comparison.optimisedTotalPence)}</td></tr>
                      </tbody>
                    </table>
                    <p>{plan.comparison.savingPence > 0 ? `You save ${gbp(plan.comparison.savingPence)} (${plan.comparison.savingPercent}%).` : plan.comparison.optimisedTotalPence > plan.comparison.originalTotalPence ? `This costs ${gbp(plan.comparison.optimisedTotalPence - plan.comparison.originalTotalPence)} more than the current basket. Fewer deliveries can cost more once card prices and postage are both counted.` : "There is no cash saving on this result."}</p>
                    {plan.changes.map((change, index) => (
                      <article className="mk-optimise-change" key={`${change.productId}-${index}`}>
                        {change.imageUrl ? <img src={change.imageUrl} alt={`${change.name} front`} /> : <span />}
                        <div>
                          <strong>{change.name}</strong>
                          <p>{change.toSeller} · {gbp(change.toPricePence)} · {change.condition || "Condition not stated"} · {change.language || "Language not stated"}</p>
                          <p>Replaces {change.fromSeller} at {gbp(change.fromPricePence)}.</p>
                          {change.backImageUrl && <img src={change.backImageUrl} alt={`${change.name} back`} />}
                        </div>
                      </article>
                    ))}
                    {!plan.same && <button type="button" className="mk-optimise" onClick={useOptimisedBasket}>Use this basket</button>}
                    {!plan.payable && <p role="alert">The current basket cannot be checked out. It stays unchanged unless you choose Use this basket.</p>}
                    <p>Your basket stays as it is until you use the new one. Checkout checks the listings again before payment. Nothing is reserved or bought here.</p>
                  </div>
                )}
                {minimumCardPence > 0 && <p className="mk-fine">{minimumBeforePurchase(minimumCardPence)}</p>}
                {belowMinimum.map((group) => (
                  <p className="mk-checkout-error" role="alert" key={group.name}>{group.name}&apos;s cards come to {gbp(group.cardPence)} before postage. Add more from {group.name}, or remove that seller, before checkout.</p>
                ))}
                <PostageRates />
                <p className="mk-fine">Each seller is one parcel, charged once. Up to 7 raw cards stay a Large Letter. An 8th raw card, a 3rd graded card, or a thicker mix moves the parcel to a Small Parcel. Cards of £75 or under go by Royal Mail Tracked 48. Packaging is not included. A seller’s cards over £75 are sent Special Delivery by 1pm instead, with cover up to £750. GrandmasterTCG keeps {gbp(fee)} from the cards. That commission is worked out for each seller, once, and never more than £150 on the basket. The seller also pays the card processing fee. The seller must add tracking within 5 days. Sellers are paid an hour after you confirm the tracked parcel arrived, or {DELIVERY_PAYOUT_DAYS} days after the courier shows it delivered, unless you dispute or request a refund. A member can be bought only after Stripe has confirmed their identity and bank account. A seller’s cards over £500 in one parcel also need the shop to approve that payout, and approval still waits for the same timer. One seller’s cards cannot add up to more than £2,500, because that is the most the postage cover pays. A missing delivery scan does not pay the seller. You can undo that confirmation for an hour.</p>
                {(checkoutError || ownInBasket.length > 0) && (
                  <p className="mk-checkout-error" role="alert">
                    {checkoutError || (ownInBasket.length === 1
                      ? `You cannot buy a card you listed: ${displayCardName(ownInBasket[0])}.`
                      : `You cannot buy these cards you listed: ${ownInBasket.map((product) => displayCardName(product)).join("; ")}.`)}
                  </p>
                )}
                {!COMMERCIAL_TRADING_OPEN ? <p className="mk-banner" role="status">{COMMERCIAL_TRADING_CLOSED_MESSAGE}</p> : null}
                <button className="mk-checkout" disabled={!COMMERCIAL_TRADING_OPEN || busy || !sellersReady || overCover || ownInBasket.length > 0 || belowMinimum.length > 0 || (plan !== null && !plan.payable)} onClick={checkout}>
                  {!COMMERCIAL_TRADING_OPEN ? "Checkout is closed" : busy ? "Starting checkout…" : belowMinimum.length > 0 ? "Below the seller minimum" : overCover ? "Over the £2,500 cover" : ownInBasket.length > 0 ? "Remove your own listings" : plan !== null && !plan.payable ? "Current basket cannot be checked out" : sellersReady ? "Secure checkout" : "Loading seller details…"}
                </button>
                <p className="mk-fine">Sign in to check out. Stripe collects the UK shipping address. A business seller, including GrandmasterTCG, can be cancelled for 14 days after the parcel arrives. A private seller is not covered by that right. The card still has to match the listing. Paying the seller does not remove a legal right. Email orders@grandmastertcg.co.uk after a payout.</p>
              </>
            )}
          </aside>
        </div>
      )}
      <BottomNav />
    </div>
  );
}

function describeSeller(product: Product, facts?: { legalName: string; address: string; contact: string } | null) {
  if (product.seller_name && product.seller_kind !== "business" && !product.seller_business) return "";
  if (product.seller_name && product.seller_kind && product.seller_kind !== "business") return "";
  if (!product.seller_name) return `${COMPANY_STATEMENT} ${REGISTERED_OFFICE_NOTE}`;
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

type BasketPlan = {
  same: boolean;
  payable: boolean;
  complete: boolean;
  optimal: boolean;
  goal: "cost" | "deliveries";
  reason: string;
  basis: { product_id: string; quantity: number }[];
  comparison: {
    originalCardPence: number;
    optimisedCardPence: number;
    originalPostagePence: number;
    optimisedPostagePence: number;
    originalSellers: number;
    optimisedSellers: number;
    originalTotalPence: number;
    optimisedTotalPence: number;
    savingPence: number;
    savingPercent: number;
  };
  items: { productId: string; quantity: number }[];
  changes: { name: string; fromSeller: string; toSeller: string; fromPricePence: number; toPricePence: number; condition: string; language: string; imageUrl: string | null; backImageUrl: string | null; productId: string; quantity: number }[];
  seen: { productId: string; pricePence: number; stock: number; active: boolean; paused: boolean; away: boolean }[];
};

function readBasketPlan(data: {
  same?: unknown;
  payable?: unknown;
  complete?: unknown;
  optimal?: unknown;
  goal?: unknown;
  reason?: unknown;
  comparison?: Partial<BasketPlan["comparison"]>;
  items?: { productId?: unknown; quantity?: unknown }[];
  changes?: Partial<BasketPlan["changes"][number]>[];
  seen?: Partial<BasketPlan["seen"][number]>[];
}, basis: { product_id: string; quantity: number }[]): BasketPlan {
  const comparison = data.comparison ?? {};
  return {
    same: data.same === true,
    payable: data.payable === true,
    complete: data.complete === true,
    optimal: data.optimal === true,
    goal: data.goal === "deliveries" ? "deliveries" : "cost",
    reason: typeof data.reason === "string" ? data.reason : "The comparison is ready.",
    basis,
    comparison: {
      originalCardPence: Number(comparison.originalCardPence) || 0,
      optimisedCardPence: Number(comparison.optimisedCardPence) || 0,
      originalPostagePence: Number(comparison.originalPostagePence) || 0,
      optimisedPostagePence: Number(comparison.optimisedPostagePence) || 0,
      originalSellers: Number(comparison.originalSellers) || 0,
      optimisedSellers: Number(comparison.optimisedSellers) || 0,
      originalTotalPence: Number(comparison.originalTotalPence) || 0,
      optimisedTotalPence: Number(comparison.optimisedTotalPence) || 0,
      savingPence: Number(comparison.savingPence) || 0,
      savingPercent: Number(comparison.savingPercent) || 0
    },
    items: Array.isArray(data.items) ? data.items.flatMap((item) => typeof item?.productId === "string" && Number.isInteger(item.quantity) ? [{ productId: item.productId, quantity: Number(item.quantity) }] : []) : [],
    changes: Array.isArray(data.changes) ? data.changes.map((change) => ({
      name: String(change?.name ?? ""),
      fromSeller: String(change?.fromSeller ?? ""),
      toSeller: String(change?.toSeller ?? ""),
      fromPricePence: Number(change?.fromPricePence) || 0,
      toPricePence: Number(change?.toPricePence) || 0,
      condition: String(change?.condition ?? ""),
      language: String(change?.language ?? ""),
      imageUrl: typeof change?.imageUrl === "string" ? change.imageUrl : null,
      backImageUrl: typeof change?.backImageUrl === "string" ? change.backImageUrl : null,
      productId: String(change?.productId ?? ""),
      quantity: Number(change?.quantity) || 0
    })) : [],
    seen: Array.isArray(data.seen) ? data.seen.flatMap((row) => {
      const pricePence = Number(row?.pricePence);
      const stock = Number(row?.stock);
      if (typeof row?.productId !== "string" || !Number.isInteger(pricePence) || !Number.isInteger(stock)) return [];
      if (typeof row.active !== "boolean" || typeof row.paused !== "boolean" || typeof row.away !== "boolean") return [];
      return [{ productId: row.productId, pricePence, stock, active: row.active, paused: row.paused, away: row.away }];
    }) : []
  };
}

function accountLabelFor(user?: { email?: string | null; user_metadata?: { display_name?: string } }) {
  const name = user?.user_metadata?.display_name?.trim();
  if (name) return name;
  if (user?.email) return user.email.split("@")[0];
  return "Sign in";
}

function Rail({ title, children }: { title: string; children: React.ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  function move(direction: number) {
    const node = scroller.current;
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollBy({ left: direction * Math.max(220, node.clientWidth * 0.8), behavior: reduce ? "auto" : "smooth" });
  }
  return (
    <section className="mk-rail" aria-label={title}>
      <div className="mk-rail-head">
        <h2>{title}</h2>
        <div className="mk-rail-nav">
          <button type="button" aria-label={`Show earlier ${title}`} onClick={() => move(-1)}><span aria-hidden="true">‹</span></button>
          <button type="button" aria-label={`Show later ${title}`} onClick={() => move(1)}><span aria-hidden="true">›</span></button>
        </div>
      </div>
      <div className="mk-rail-row" ref={scroller}>{children}</div>
    </section>
  );
}

function ListingFacts({ product }: { product: Product }) {
  const language = cardLanguage(product.game, product.language);
  return (
    <dl className="mk-facts">
      <div><dt>Set</dt><dd>{product.set_name || "Not listed"}</dd></div>
      <div><dt>Number</dt><dd>{shownCardNumber(product) || "Not listed"}</dd></div>
      <div><dt>Rarity</dt><dd>{product.rarity ? <RarityBadge game={product.game} rarity={product.rarity} /> : "Not listed"}</dd></div>
      <div><dt>Finish</dt><dd>{product.finish || "Not listed"}</dd></div>
      <div><dt>Language</dt><dd>{language || "Not listed"}</dd></div>
      <div><dt>Condition</dt><dd>{product.condition || "Not listed"}</dd></div>
    </dl>
  );
}

function CardSides({ product }: { product: Product }) {
  if (!product.image_url && !product.back_image_url) return <CardFace product={product} large />;
  return (
    <div className="mk-sides">
      {product.image_url ? <PhotoZoom src={product.image_url} alt={`${displayCardName(product)} front`} caption="Front" /> : <CardFace product={product} large />}
      {product.back_image_url ? <PhotoZoom src={product.back_image_url} alt={`${displayCardName(product)} back`} caption="Back" /> : null}
    </div>
  );
}

function CardFace({ product, large = false }: { product: Product; large?: boolean }) {
  const [missing, setMissing] = useState(false);
  if (product.image_url && !missing) {
    const number = shownCardNumber(product);
    const sources = featuredPhotoSources(product.image_url);
    return (
      <picture>
        {sources.srcSet ? <source type="image/avif" srcSet={sources.srcSet} sizes={large ? "252px" : "(max-width: 700px) 42vw, 180px"} /> : null}
        <img className={large ? "mk-face is-large" : "mk-face"} src={sources.src} alt={`${displayCardName(product)}${product.set_name ? `, ${product.set_name}` : ""}${number ? `, ${number}` : ""}`} width={large ? 252 : 180} height={large ? 352 : 250} fetchPriority={large ? "auto" : "low"} loading={large ? "eager" : "lazy"} decoding="async" onError={(event) => {
          const image = event.currentTarget;
          if (image.dataset.original === "1") {
            setMissing(true);
            return;
          }
          image.dataset.original = "1";
          image.parentElement?.querySelector("source")?.remove();
          image.src = product.image_url || "";
        }} />
      </picture>
    );
  }
  return (
    <span className={`mk-face is-${gameHue(product.game)}${large ? " is-large" : ""}`} aria-hidden>
      <i>{product.game.slice(0, 2)}</i>
      <b>{shownCardNumber(product) || "Single"}</b>
    </span>
  );
}
