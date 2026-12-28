"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SALE_CONDITIONS, SALE_GAMES, conditionsFor, gbp, languagesFor, marketLanguages } from "@/lib/catalog";
import { authorisedScanImage, finishOptions, penceFromPounds, poundsFromPence } from "@/lib/card-scan";
import { COLLECTION_REMOVE_PHRASE, printingKey } from "@/lib/collection";
import { RarityBadge, RaritySelect } from "@/components/rarity-control";
import { rarityOptions } from "@/lib/rarities";
import { supabase } from "@/lib/supabase-browser";
import { COMMERCIAL_TRADING_OPEN } from "@/lib/trading";
import AddCardPanel from "./add-card";

const BASKET_KEY = "gmtcg-basket";
const TABS = ["Collection", "Add", "Sets", "Wishlist", "Alerts", "Duplicates", "Import", "Settings"] as const;
type Tab = (typeof TABS)[number];
type ViewMode = "grid" | "list";

type Card = {
  id: string;
  name: string;
  game: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  rarity?: string;
  condition: string;
  grader: string | null;
  grade: string | null;
  quantity: number;
  purchasePence: number | null;
  purchaseDate?: string | null;
  notes: string;
  intent: "keep" | "sell";
  listingId: string | null;
  linkedQuantity: number;
  catalogueVerified: boolean;
  catalogueId: string | null;
  imageUrl?: string | null;
};

type Offer = { productId: string; sellerName: string; pricePence: number; stock: number; condition: string; language: string; edition: string; finish: string };
type Preview = { current?: { cardPence: number; postagePence: number; totalPence: number; sellerCount: number }; reason?: string; same?: boolean; items?: { productId: string; quantity: number }[]; error?: string };
type Filters = { q: string; game: string; set: string; language: string; condition: string; finish: string; rarity: string; graded: string; sort: string };

const emptyFilters: Filters = { q: "", game: "", set: "", language: "", condition: "", finish: "", rarity: "", graded: "", sort: "added" };

export default function CollectionPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("Collection");
  const [message, setMessage] = useState("");
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [storageReady, setStorageReady] = useState(true);
  const [view, setView] = useState<ViewMode>("grid");
  const [cards, setCards] = useState<Card[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [stats, setStats] = useState<{ totalCards: number; uniqueCards: number; sets: number; duplicates: number; duplicateKeys?: string[]; recordedPence: number; pricedCards: number; unpricedCards: number; recent: Card[]; marketValuationReady?: boolean } | null>(null);
  const [goals, setGoals] = useState<{ game: string; set_name: string; language: string; edition: string; finish: string; mode: string }[]>([]);
  const [activeGoal, setActiveGoal] = useState<{ game: string; set_name: string; language: string; edition: string; finish: string; mode: string } | null>(null);
  const [goal, setGoal] = useState({ game: "Pokémon", setName: "", language: "", edition: "", finish: "", mode: "standard" });
  const [progress, setProgress] = useState<{ coverage?: string; percent?: number | null; ownedSlots?: number; catalogueSlots?: number; reason?: string } | null>(null);
  const [offers, setOffers] = useState<{ slot: string; cardNumber: string; sellers: Offer[] }[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [wishes, setWishes] = useState<{ id: string; name: string; game?: string; set_name: string; card_number?: string; language?: string; edition?: string; finish?: string; rarity?: string | null; condition: string; quantity: number; target_pence: number | null; sellers: Offer[] }[]>([]);
  const [wishGame, setWishGame] = useState("Pokémon");
  const [wishRarity, setWishRarity] = useState("");
  const [wishPick, setWishPick] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<{ id: string; title: string; body: string; read_at: string | null }[]>([]);
  const [settings, setSettings] = useState({ alertsEnabled: true, emailOptIn: false, searchAlerts: true, restockAlerts: true, emailNote: "" });
  const [groups, setGroups] = useState<{ key: string; quantity: number; rows: Card[] }[]>([]);
  const [importRows, setImportRows] = useState<{ line: number; name: string; action: string; reason: string }[]>([]);
  const [importIssues, setImportIssues] = useState<{ line: number; message: string }[]>([]);
  const [importText, setImportText] = useState("");
  const [mergeLines, setMergeLines] = useState<number[]>([]);
  const [editing, setEditing] = useState<Card | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [removeId, setRemoveId] = useState("");
  const [removePhrase, setRemovePhrase] = useState("");
  const [removeChecked, setRemoveChecked] = useState(false);
  const writeLock = useRef(false);

  const duplicateKeys = useMemo(() => new Set(stats?.duplicateKeys ?? []), [stats]);
  function isDuplicate(card: Card) {
    return duplicateKeys.has(printingKey(card));
  }
  const filtersActive = Object.entries(applied).some(([key, value]) => key !== "sort" && Boolean(value));

  async function call(path: string, init?: RequestInit) {
    const response = await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "The collection could not be loaded.");
    return body;
  }

  async function loadCards(access = token, nextPage = page, nextFilters = applied) {
    setLoadState("loading");
    const params = new URLSearchParams({ view: "items", page: String(nextPage), sort: nextFilters.sort });
    if (nextFilters.q) params.set("q", nextFilters.q);
    if (nextFilters.game) params.set("game", nextFilters.game);
    if (nextFilters.set) params.set("set", nextFilters.set);
    if (nextFilters.language) params.set("language", nextFilters.language);
    if (nextFilters.condition) params.set("condition", nextFilters.condition);
    if (nextFilters.finish) params.set("finish", nextFilters.finish);
    if (nextFilters.rarity) params.set("rarity", nextFilters.rarity);
    if (nextFilters.graded) params.set("graded", nextFilters.graded);
    const body = await call(`/api/account/collection?${params}`, { headers: { Authorization: `Bearer ${access}` } });
    setCards(body.cards ?? []);
    setTotal(body.total ?? 0);
    setPage(body.page ?? nextPage);
    const dash = await call("/api/account/collection?view=dashboard", { headers: { Authorization: `Bearer ${access}` } });
    setStats(dash);
    setLoadState("ready");
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setToken(data.session.access_token);
      setReady(true);
    }).catch(() => router.replace("/login"));
  }, [router]);

  useEffect(() => {
    if (!token) return;
    const requested = new URLSearchParams(window.location.search).get("tab");
    loadCards(token).catch((error: Error) => {
      setMessage(error.message);
      setLoadState("error");
      if (error.message.includes("not ready")) setStorageReady(false);
    });
    if (requested === "Add" || requested === "Settings" || (requested && (TABS as readonly string[]).includes(requested) && requested !== "Collection")) {
      void openTab(requested as Tab);
    }
  }, [token]);

  async function openTab(next: Tab) {
    setTab(next);
    setMessage("");
    setPreview(null);
    try {
      if (next === "Sets") setGoals((await call("/api/account/collection?view=goals")).goals ?? []);
      if (next === "Wishlist") setWishes((await call("/api/account/collection?view=wishlist")).items ?? []);
      if (next === "Alerts") {
        const body = await call("/api/account/collection?view=alerts");
        setAlerts(body.alerts ?? []);
        setSettings({ alertsEnabled: body.settings?.alertsEnabled !== false, emailOptIn: body.settings?.emailOptIn === true, searchAlerts: body.settings?.searchAlerts !== false, restockAlerts: body.settings?.restockAlerts !== false, emailNote: body.emailNote ?? "" });
      }
      if (next === "Duplicates") setGroups((await call("/api/account/collection?view=duplicates")).groups ?? []);
      if (next === "Collection") await loadCards();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The collection could not be loaded.");
      setLoadState("error");
    }
  }

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    setApplied(filters);
    setPage(1);
    loadCards(token, 1, filters).catch((error: Error) => {
      setMessage(error.message);
      setLoadState("error");
    });
  }

  function resetFilters() {
    setFilters(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
    loadCards(token, 1, emptyFilters).catch((error: Error) => {
      setMessage(error.message);
      setLoadState("error");
    });
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const price = penceFromPounds(editPrice);
    if ("error" in price) {
      setMessage(price.error);
      return;
    }
    setMessage("");
    if (writeLock.current) return;
    writeLock.current = true;
    try {
      await call("/api/account/collection", {
        method: "POST",
        body: JSON.stringify({
          action: "update",
          id: editing.id,
          quantity: editing.quantity,
          condition: editing.condition,
          notes: editing.notes,
          purchasePence: price.pence,
          purchaseDate: editing.purchaseDate ?? "",
          rarity: editing.rarity ?? "",
          graded: Boolean(editing.grader),
          grader: editing.grader ?? "",
          grade: editing.grade ?? ""
        })
      });
      setEditing(null);
      setMessage("The collection card was updated.");
      await loadCards();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The card could not be saved.");
    } finally {
      writeLock.current = false;
    }
  }

  async function removeCard(card: Card) {
    setMessage("");
    try {
      await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "delete", id: card.id }) });
      setRemoveId("");
      setMessage("The card was removed from your collection.");
      await loadCards();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The card could not be removed.");
    }
  }

  async function prepareDraft(card: Card) {
    setMessage("");
    if (writeLock.current) return;
    writeLock.current = true;
    try {
      await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "draft", id: card.id, quantity: 1 }) });
      setMessage("A listing draft was saved. It is not for sale until you confirm it in the Bulk Upload Centre. Seller checks still apply.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The listing draft could not be saved.");
    } finally {
      writeLock.current = false;
    }
  }

  function rememberBasket(items: { productId: string; quantity: number }[]) {
    const saved = JSON.parse(localStorage.getItem(BASKET_KEY) || "{}") as Record<string, number>;
    for (const item of items) {
      const quantity = Math.min(99, (Number(saved[item.productId]) || 0) + item.quantity);
      if (quantity > 0) saved[item.productId] = quantity;
    }
    localStorage.setItem(BASKET_KEY, JSON.stringify(saved));
    setMessage("Those cards were added to your basket. Open the shop basket to check out.");
  }

  async function previewCost(items: { productId: string; quantity: number }[]) {
    setPreview(null);
    if (items.length === 0) {
      setMessage("Choose the cards to preview.");
      return;
    }
    const response = await fetch("/api/basket/optimise", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ items: items.map((item) => ({ product_id: item.productId, quantity: item.quantity })), preferences: { goal: "cost" } })
    });
    const body = await response.json();
    setPreview(body);
    if (!response.ok) setMessage(body.error || "The cost could not be previewed.");
  }

  async function saveGoal(event: FormEvent) {
    event.preventDefault();
    try {
      await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "goal", ...goal }) });
      setGoals((await call("/api/account/collection?view=goals")).goals ?? []);
      setMessage("The set was added to your goals.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The set could not be saved.");
    }
  }

  async function loadMissing(chosen: { game: string; set_name: string; language: string; edition: string; finish: string; mode: string }, minimumCondition = "") {
    const params = new URLSearchParams({ view: "missing", game: chosen.game, set: chosen.set_name, language: chosen.language, edition: chosen.edition, finish: chosen.finish, mode: chosen.mode });
    if (minimumCondition) params.set("minimumCondition", minimumCondition);
    setActiveGoal(chosen);
    const body = await call(`/api/account/collection?${params}`);
    setProgress(body.progress);
    setOffers(body.offers ?? []);
    setPicked([]);
    setPreview(null);
  }

  async function exportCsv() {
    const response = await fetch("/api/account/collection?view=export", { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) {
      setMessage("The collection could not be exported.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "my-collection.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!ready) return <main className="account collection-page"><p className="collection-status" role="status">Checking your account...</p></main>;

  const pages = Math.max(1, Math.ceil(total / 24));
  const languageChoices = filters.game ? languagesFor(filters.game) : marketLanguages("");
  const finishChoices = finishOptions(filters.game || "Pokémon");

  return (
    <main className="account collection-page">
      <header className="account-top">
        <div>
          <a href="/account">Account</a>
          <h1>My collection</h1>
          <p>Cards you add here stay in your collection. Adding a card does not list it for sale. Recorded purchase spend is the total of the prices you entered. Market valuation stays hidden until an approved pricing provider is connected. Set completion is shown only when the catalogue covers that set.</p>
        </div>
      </header>
      {message && <p className="collection-status" role="status">{message}</p>}
      {!storageReady && <section className="account-panel"><h2>Collection storage is not ready yet.</h2><p>Cards cannot be added until the collection tables are in place. Nothing is listed for sale from this page.</p></section>}
      {storageReady && <>
      <div className="collection-actions">
        <a className="collection-action" href="/account/scan">Scan a card</a>
        <button type="button" className="collection-action" onClick={() => openTab("Add")}>Add manually</button>
        <a className="collection-action" href="/account/bulk?tab=import">Bulk import</a>
      </div>
      <div className="collection-tabs" role="tablist">
        {TABS.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => openTab(item)}>{item === "Add" ? "Add a card" : item === "Settings" ? "Collection settings" : item}</button>)}
      </div>

      {tab === "Collection" && <section className="account-panel">
        {loadState === "loading" && <p className="collection-status" role="status">Loading your collection…</p>}
        {loadState === "error" && <div className="collection-empty">
          <h2>The collection could not be loaded.</h2>
          <p>{message || "Try again in a moment."}</p>
          <button type="button" onClick={() => loadCards().catch((error: Error) => { setMessage(error.message); setLoadState("error"); })}>Try again</button>
        </div>}
        {loadState !== "error" && stats && <div className="collection-stats">
          <div><strong>{stats.totalCards}</strong> Total cards owned</div>
          <div><strong>{stats.uniqueCards}</strong> Unique printings</div>
          <div><strong>{stats.sets}</strong> Sets collected</div>
          <div><strong>{stats.duplicates}</strong> Duplicates</div>
          <div><strong>{gbp(stats.recordedPence)}</strong> Recorded purchase spend on {stats.pricedCards} cards{stats.unpricedCards > 0 ? `. ${stats.unpricedCards} cards have no purchase price.` : ""}</div>
        </div>}
        {loadState !== "error" && <p className="collection-note">Market valuation stays hidden until an approved pricing provider is connected. No estimated market value is shown.</p>}
        {stats && stats.recent.length > 0 && <p>Recently added: {stats.recent.map((card) => card.name).join(", ")}</p>}
        <form className="collection-filters" onSubmit={applyFilters}>
          <label>Search<input value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} /></label>
          <label>Game<select value={filters.game} onChange={(event) => setFilters({ ...filters, game: event.target.value, language: "", rarity: "" })}><option value="">Any game</option>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
          <label>Set<input value={filters.set} onChange={(event) => setFilters({ ...filters, set: event.target.value })} /></label>
          <label>Language<select value={filters.language} onChange={(event) => setFilters({ ...filters, language: event.target.value })}><option value="">Any language</option>{languageChoices.map((language) => <option key={language}>{language}</option>)}</select></label>
          <label>Condition<select value={filters.condition} onChange={(event) => setFilters({ ...filters, condition: event.target.value })}><option value="">Any condition</option>{(filters.game ? conditionsFor(filters.game) : SALE_CONDITIONS).map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          <label>Finish<select value={filters.finish} onChange={(event) => setFilters({ ...filters, finish: event.target.value })}><option value="">Any finish</option>{finishChoices.map((finish) => <option key={finish.value} value={finish.value}>{finish.label}</option>)}</select></label>
          <label>Rarity<select value={filters.rarity} onChange={(event) => setFilters({ ...filters, rarity: event.target.value })}><option value="">Any rarity</option>{(filters.game ? rarityOptions(filters.game) : []).map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Graded<select value={filters.graded} onChange={(event) => setFilters({ ...filters, graded: event.target.value })}><option value="">Any</option><option value="yes">Graded</option><option value="no">Ungraded</option></select></label>
          <label>Sort<select value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value })}><option value="added">Recently added</option><option value="name">Name</option><option value="set">Set</option><option value="quantity">Quantity</option><option value="price">Purchase price</option></select></label>
          <div className="collection-filter-actions">
            <button type="submit">Apply filters</button>
            <button type="button" className="collection-quiet" onClick={resetFilters}>Reset filters</button>
          </div>
        </form>
        <div className="collection-toolbar">
          <div className="collection-view" role="group" aria-label="Collection view">
            <button type="button" className={view === "grid" ? "is-on" : "collection-quiet"} aria-pressed={view === "grid"} onClick={() => setView("grid")}>Grid</button>
            <button type="button" className={view === "list" ? "is-on" : "collection-quiet"} aria-pressed={view === "list"} onClick={() => setView("list")}>List</button>
          </div>
          <button type="button" className="collection-quiet" onClick={() => void exportCsv()}>Export CSV</button>
        </div>
        {loadState === "ready" && stats?.totalCards === 0 && !filtersActive && <div className="collection-empty">
          <h2>Your collection is empty</h2>
          <p>Scan a card, add one manually, or import a spreadsheet. Nothing is listed for sale from this page.</p>
        </div>}
        {loadState === "ready" && cards.length === 0 && (filtersActive || (stats?.totalCards ?? 0) > 0) && <div className="collection-empty">
          <h2>No cards match these filters</h2>
          <p>Reset the filters to see the rest of your collection.</p>
        </div>}
        {loadState === "ready" && cards.length > 0 && view === "grid" && <div className="collection-grid">
          {cards.map((card) => <CollectionTile key={card.id} card={card} duplicate={isDuplicate(card)} onEdit={() => { setEditing(card); setEditPrice(poundsFromPence(card.purchasePence)); }} onDraft={() => void prepareDraft(card)} onRemove={() => setRemoveId(card.id)} confirming={removeId === card.id} onConfirmRemove={() => void removeCard(card)} onCancelRemove={() => setRemoveId("")} />)}
        </div>}
        {loadState === "ready" && cards.length > 0 && view === "list" && <div className="collection-list">
          {cards.map((card) => <CollectionTile key={card.id} list card={card} duplicate={isDuplicate(card)} onEdit={() => { setEditing(card); setEditPrice(poundsFromPence(card.purchasePence)); }} onDraft={() => void prepareDraft(card)} onRemove={() => setRemoveId(card.id)} confirming={removeId === card.id} onConfirmRemove={() => void removeCard(card)} onCancelRemove={() => setRemoveId("")} />)}
        </div>}
        {editing && <form className="collection-fields collection-edit" onSubmit={(event) => void saveEdit(event)}>
          <h2>Edit {editing.name}</h2>
          <label>Quantity owned<input type="number" min={1} max={9999} value={editing.quantity} onChange={(event) => setEditing({ ...editing, quantity: Number(event.target.value) })} /></label>
          <label>Condition<select value={editing.condition} onChange={(event) => setEditing({ ...editing, condition: event.target.value })}><option value="">Choose a condition</option>{conditionsFor(editing.game).map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          <label>Purchase price<input inputMode="decimal" value={editPrice} onChange={(event) => setEditPrice(event.target.value)} placeholder="£2.50" /><small>Enter pounds and pence, such as £2.50.</small></label>
          <label className="collection-span">Notes<textarea value={editing.notes} onChange={(event) => setEditing({ ...editing, notes: event.target.value })} /></label>
          {editing.grader ? <>
            <label>Grading company<input value={editing.grader} onChange={(event) => setEditing({ ...editing, grader: event.target.value })} /></label>
            <label>Grade<input value={editing.grade ?? ""} onChange={(event) => setEditing({ ...editing, grade: event.target.value })} /></label>
          </> : null}
          <div className="collection-filter-actions">
            <button type="submit">Save changes</button>
            <button type="button" className="collection-quiet" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>}
        <nav className="collection-pager" aria-label="Collection pages">
          <button type="button" className="collection-quiet" disabled={page <= 1} onClick={() => loadCards(token, page - 1).catch((error: Error) => { setMessage(error.message); setLoadState("error"); })}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" className="collection-quiet" disabled={page >= pages} onClick={() => loadCards(token, page + 1).catch((error: Error) => { setMessage(error.message); setLoadState("error"); })}>Next</button>
        </nav>
      </section>}

      {tab === "Add" && <AddCardPanel token={token} onSaved={async () => { await loadCards(); }} />}

      {tab === "Sets" && <section className="account-panel">
        <h2>Set completion</h2>
        <p>A completion percentage is shown only when the catalogue covers that set, language and edition.</p>
        <form className="collection-fields" onSubmit={saveGoal}>
          <label>Game<select value={goal.game} onChange={(event) => setGoal({ ...goal, game: event.target.value, language: "" })}>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
          <label>Set<input value={goal.setName} onChange={(event) => setGoal({ ...goal, setName: event.target.value })} required /></label>
          <label>Language<select value={goal.language} onChange={(event) => setGoal({ ...goal, language: event.target.value })}><option value="">Choose a language</option>{languagesFor(goal.game).map((language) => <option key={language}>{language}</option>)}</select></label>
          <label>Edition<input value={goal.edition} onChange={(event) => setGoal({ ...goal, edition: event.target.value })} /></label>
          <label>Finish<input value={goal.finish} onChange={(event) => setGoal({ ...goal, finish: event.target.value })} /></label>
          <label>Completion<select value={goal.mode} onChange={(event) => setGoal({ ...goal, mode: event.target.value })}><option value="standard">Standard set</option><option value="master">Master set</option></select></label>
          <button type="submit">Track this set</button>
        </form>
        {goals.map((item) => <p key={`${item.game}-${item.set_name}-${item.language}-${item.edition}-${item.finish}-${item.mode}`}>
          <button type="button" onClick={() => loadMissing(item)}>{item.game} {item.set_name} {item.language} {item.edition} {item.finish} {item.mode}</button>
        </p>)}
        {progress && <div>
          <p>{progress.reason}</p>
          <p>{progress.coverage === "catalogue" && progress.percent != null ? `${progress.percent}% complete. ${progress.ownedSlots} of ${progress.catalogueSlots} catalogue cards owned.` : "Catalogue coverage is incomplete. No completion percentage is shown."}</p>
          <label>Minimum condition<select defaultValue="" onChange={(event) => { if (activeGoal) loadMissing(activeGoal, event.target.value); }}><option value="">Any listed condition</option>{SALE_CONDITIONS.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          {offers.map((offer) => <div key={offer.slot}>
            <strong>{offer.cardNumber}</strong>
            {offer.sellers.length === 0 && <p>No matching listing is available.</p>}
            {offer.sellers.map((seller) => <label key={seller.productId} className="collection-line">
              <input type="checkbox" checked={picked.includes(seller.productId)} onChange={(event) => setPicked(event.target.checked ? [...picked, seller.productId] : picked.filter((id) => id !== seller.productId))} />
              {seller.sellerName} {gbp(seller.pricePence)} {seller.condition} {seller.language} {seller.edition} {seller.finish} stock {seller.stock}
            </label>)}
          </div>)}
          <button type="button" onClick={() => previewCost(picked.map((productId) => ({ productId, quantity: 1 })))}>Preview completion cost</button>
          {preview?.current && <div>
            <p>Selected cards {gbp(preview.current.cardPence)}, postage {gbp(preview.current.postagePence)}, total {gbp(preview.current.totalPence)} from {preview.current.sellerCount} seller{preview.current.sellerCount === 1 ? "" : "s"}.</p>
            <p>{preview.reason}</p>
            <button type="button" onClick={() => rememberBasket(picked.map((productId) => ({ productId, quantity: 1 })))}>Add the selected cards to my basket</button>
            {preview.same === false && <button type="button" onClick={() => rememberBasket(preview.items ?? [])}>Add the reviewed cheaper cards instead</button>}
          </div>}
        </div>}
      </section>}

      {tab === "Wishlist" && <section className="account-panel">
        <form className="collection-fields" onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          try {
            const target = penceFromPounds(String(data.get("target") ?? ""));
            if ("error" in target) throw new Error(target.error);
            await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "wishlist", game: wishGame, name: data.get("name"), setName: data.get("set"), cardNumber: data.get("number"), language: data.get("language"), edition: data.get("edition"), finish: data.get("finish"), rarity: wishRarity, condition: data.get("condition"), quantity: Number(data.get("quantity") || 1), targetPence: target.pence }) });
            setWishes((await call("/api/account/collection?view=wishlist")).items ?? []);
            setMessage("Saved to your wishlist. It is not in the basket.");
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "The wishlist card could not be saved.");
          }
        }}>
          <label>Game<select value={wishGame} onChange={(event) => { setWishGame(event.target.value); setWishRarity(""); }}>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
          <label>Name<input name="name" required /></label>
          <label>Set<input name="set" required /></label>
          <label>Number<input name="number" required /></label>
          <label>Language{languagesFor(wishGame).length > 0 ? <select name="language" defaultValue="" required><option value="">Choose a language</option>{languagesFor(wishGame).map((language) => <option key={language}>{language}</option>)}</select> : <input name="language" required />}</label>
          <label>Edition<input name="edition" required /></label>
          <label>Finish<input name="finish" required /></label>
          <label>Rarity<select value={wishRarity} onChange={(event) => setWishRarity(event.target.value)}><option value="">Choose a rarity</option>{rarityOptions(wishGame).map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Condition<select name="condition" defaultValue=""><option value="">Choose a condition</option>{SALE_CONDITIONS.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          <label>Quantity<input name="quantity" type="number" min={1} defaultValue={1} /></label>
          <label>Target price in pounds<input name="target" inputMode="decimal" placeholder="Optional, such as 2.50" /></label>
          <button type="submit">Save to wishlist</button>
        </form>
        {wishes.length === 0 ? <p className="mk-empty">Your wishlist is empty. Save a card here. A wishlist entry is not added to the basket.</p> : null}
        {wishes.map((wish) => <article key={wish.id}>
          <h2>{wish.name}</h2>
          <p>{wish.set_name}{[wish.card_number, wish.language, wish.edition, wish.finish].filter(Boolean).length ? ` · ${[wish.card_number, wish.language, wish.edition, wish.finish].filter(Boolean).join(" · ")}` : ""}. <RarityBadge game={wish.game ?? wishGame} rarity={wish.rarity} /> Wanted {wish.condition || "any recorded condition"}, quantity {wish.quantity}{wish.target_pence ? `, target ${gbp(wish.target_pence)}` : ""}.</p>
          {wish.sellers.length === 0 ? <p>No matching listing is available.</p> : wish.sellers.map((seller) => <label key={seller.productId} className="collection-line">
            <input type="checkbox" checked={wishPick.includes(seller.productId)} onChange={(event) => setWishPick(event.target.checked ? [...wishPick, seller.productId] : wishPick.filter((id) => id !== seller.productId))} />
            {seller.sellerName} {gbp(seller.pricePence)} {seller.condition} stock {seller.stock}
          </label>)}
          {COMMERCIAL_TRADING_OPEN && wish.sellers[0] && <button type="button" onClick={() => rememberBasket([{ productId: wish.sellers[0].productId, quantity: wish.quantity }])}>Add this seller to my basket</button>}
          <form onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const target = penceFromPounds(String(data.get("target") ?? ""));
            if ("error" in target) {
              setMessage(target.error);
              return;
            }
            void call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "wishlist-update", id: wish.id, quantity: Number(data.get("quantity") || wish.quantity), targetPence: target.pence }) }).then(() => openTab("Wishlist")).then(() => setMessage("The saved card was updated.")).catch((error) => setMessage(error instanceof Error ? error.message : "The saved card could not be updated."));
          }}>
            <label>Quantity<input name="quantity" type="number" min={1} max={99} defaultValue={wish.quantity} /></label>
            <label>Target price in pounds<input name="target" inputMode="decimal" defaultValue={wish.target_pence ? (wish.target_pence / 100).toFixed(2) : ""} placeholder="Optional, such as 2.50" /></label>
            <button type="submit">Update saved card</button>
          </form>
          <button type="button" className="collection-danger" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "wishlist-delete", id: wish.id }) }).then(() => openTab("Wishlist"))}>Remove</button>
        </article>)}
        {wishPick.length > 0 && <button type="button" onClick={() => previewCost(wishPick.map((productId) => ({ productId, quantity: 1 })))}>Preview selected wishlist cards</button>}
        {preview?.current && wishPick.length > 0 && <div>
          <p>Cards {gbp(preview.current.cardPence)}, postage {gbp(preview.current.postagePence)}, total {gbp(preview.current.totalPence)}. {preview.reason}</p>
          <button type="button" onClick={() => rememberBasket(wishPick.map((productId) => ({ productId, quantity: 1 })))}>Add the reviewed selection to my basket</button>
        </div>}
      </section>}

      {tab === "Alerts" && <section className="account-panel">
        <form onSubmit={async (event) => {
          event.preventDefault();
          await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "settings", alertsEnabled: settings.alertsEnabled, emailOptIn: settings.emailOptIn, searchAlerts: settings.searchAlerts, restockAlerts: settings.restockAlerts }) });
          setMessage("Notification settings saved.");
        }}>
          <label><input type="checkbox" checked={settings.alertsEnabled} onChange={(event) => setSettings({ ...settings, alertsEnabled: event.target.checked })} /> In-app alerts</label>
          <label><input type="checkbox" checked={settings.searchAlerts} onChange={(event) => setSettings({ ...settings, searchAlerts: event.target.checked })} /> Matching-listing alerts for saved searches</label>
          <label><input type="checkbox" checked={settings.restockAlerts} onChange={(event) => setSettings({ ...settings, restockAlerts: event.target.checked })} /> Back-in-stock alerts for saved printings</label>
          <label><input type="checkbox" checked={settings.emailOptIn} onChange={(event) => setSettings({ ...settings, emailOptIn: event.target.checked })} /> Record an email opt-in</label>
          <p>{settings.emailNote}</p>
          <button type="submit">Save notification settings</button>
        </form>
        {alerts.length === 0 && <p>No collection alerts.</p>}
        {alerts.map((alert) => <article key={alert.id}>
          <h2>{alert.title}</h2>
          <p>{alert.body}</p>
          {alert.read_at ? <p>Read</p> : <button type="button" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "read", id: alert.id }) }).then(() => openTab("Alerts"))}>Mark read</button>}
        </article>)}
      </section>}

      {tab === "Duplicates" && <section className="account-panel">
        <p>Duplicates are extra copies of the same verified printing. A different finish, edition, language or condition stays in its own group. Owned cards with one copy are not duplicates.</p>
        {groups.length === 0 && <p>No duplicate printings.</p>}
        {groups.map((group) => <article key={group.key}>
          <h2>{group.quantity} copies</h2>
          {group.rows.map((row) => <p key={row.id}>{row.name} {row.language} {row.edition} {row.finish} {row.condition} × {row.quantity}
            <button type="button" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "intent", id: row.id, intent: "keep" }) }).then(() => openTab("Duplicates"))}>Keep</button>
            <button type="button" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "intent", id: row.id, intent: "sell" }) }).then(() => openTab("Duplicates"))}>Mark to sell</button>
          </p>)}
        </article>)}
      </section>}

      {tab === "Import" && <section className="account-panel">
        <p>This import updates your collection only. It does not create marketplace listings. Review every row before saving. You can also use Bulk import for a larger spreadsheet.</p>
        <p><a href="/account/bulk?tab=import">Open Bulk import</a></p>
        <input type="file" accept=".csv,text/csv" onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          const csv = await file.text();
          setImportText(csv);
          const body = await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "import-preview", csv }) });
          setImportRows(body.rows ?? []);
          setImportIssues(body.issues ?? []);
          setMergeLines([]);
        }} />
        {importIssues.map((issue) => <p key={`${issue.line}-${issue.message}`}>Line {issue.line}: {issue.message}</p>)}
        {importRows.length > 0 && <div className="collection-scroll"><table>
          <thead><tr><th>Line</th><th>Card</th><th>Result</th><th>Merge</th></tr></thead>
          <tbody>{importRows.map((row) => <tr key={row.line}><td><span className="collection-label">Line</span>{row.line}</td><td><span className="collection-label">Card</span>{row.name}</td><td><span className="collection-label">Result</span>{row.reason}</td><td><span className="collection-label">Merge</span>{row.action === "review" && <input type="checkbox" aria-label={`Merge line ${row.line}`} onChange={(event) => setMergeLines(event.target.checked ? [...mergeLines, row.line] : mergeLines.filter((line) => line !== row.line))} />}</td></tr>)}</tbody>
        </table></div>}
        {importRows.length > 0 && <button type="button" onClick={async () => {
          if (writeLock.current) return;
          writeLock.current = true;
          try {
            const body = await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "import-commit", csv: importText, mergeLines }) });
            setMessage(`Imported ${body.added} cards, merged ${body.merged}, left out ${body.skipped}.`);
            setImportRows([]);
            await loadCards();
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "The import could not be saved.");
          } finally {
            writeLock.current = false;
          }
        }}>Save the reviewed import</button>}
      </section>}

      {tab === "Settings" && <section className="account-panel collection-settings">
        <h2>Collection settings</h2>
        <p>Export a CSV of this collection, or remove collection information from this account. Removing a collection does not change live listings, orders or financial records.</p>
        <button type="button" className="collection-quiet" onClick={() => void exportCsv()}>Export CSV</button>
        <div className="collection-danger-panel">
          <h3>Remove my collection</h3>
          <p>This removes every card, wishlist entry, set goal and alert in this collection. It cannot be undone. Type {COLLECTION_REMOVE_PHRASE} to confirm.</p>
          <label className="collection-check"><input type="checkbox" checked={removeChecked} onChange={(event) => setRemoveChecked(event.target.checked)} /> I understand this removes my collection information.</label>
          <label>Confirmation phrase<input value={removePhrase} onChange={(event) => setRemovePhrase(event.target.value)} autoComplete="off" /></label>
          <button type="button" className="collection-danger" disabled={!removeChecked || removePhrase !== COLLECTION_REMOVE_PHRASE} onClick={async () => {
            if (writeLock.current) return;
            writeLock.current = true;
            try {
              await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "remove-all", confirm: true, phrase: removePhrase }) });
              setRemovePhrase("");
              setRemoveChecked(false);
              setMessage("Your collection information has been removed.");
              await loadCards();
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "The collection could not be removed.");
            } finally {
              writeLock.current = false;
            }
          }}>Remove my collection</button>
        </div>
      </section>}
      </>}
    </main>
  );
}

function CollectionTile({ card, duplicate, list, onEdit, onDraft, onRemove, confirming, onConfirmRemove, onCancelRemove }: {
  card: Card;
  duplicate: boolean;
  list?: boolean;
  onEdit: () => void;
  onDraft: () => void;
  onRemove: () => void;
  confirming: boolean;
  onConfirmRemove: () => void;
  onCancelRemove: () => void;
}) {
  const picture = authorisedScanImage(card.imageUrl);
  return (
    <article className={list ? "collection-card is-list" : "collection-card"}>
      <div className="collection-photo">
        {picture ? <img src={picture} alt="" width={120} height={168} /> : <span>No authorised photograph</span>}
      </div>
      <div>
        <h2>{card.name}</h2>
        <p>{card.game} · {card.setName} {card.cardNumber}</p>
        <p>{[card.language, card.edition, card.finish || "Finish not recorded", card.condition || "Condition not recorded"].filter(Boolean).join(" · ")} <RarityBadge game={card.game} rarity={card.rarity} /></p>
        <p>{duplicate || card.quantity > 1 ? `Duplicate printing · ${card.quantity} owned` : `Owned · ${card.quantity}`}</p>
        <p>{card.purchasePence == null ? "No purchase price recorded" : `Recorded purchase price ${gbp(card.purchasePence)}`}</p>
        {card.grader ? <p>{card.grader} {card.grade}</p> : null}
        {card.linkedQuantity > 0 ? <p>{card.linkedQuantity} linked to a listing</p> : null}
        {card.notes ? <p>{card.notes}</p> : null}
        <div className="collection-card-actions">
          <button type="button" onClick={onEdit}>Edit</button>
          <button type="button" className="collection-quiet" onClick={onDraft}>Prepare listing draft</button>
          <button type="button" className="collection-danger" onClick={onRemove}>Remove</button>
        </div>
        {confirming && <div className="collection-danger-panel">
          <p>Remove {card.name} from this collection? Live listings, orders and financial records stay unchanged.</p>
          <button type="button" className="collection-danger" onClick={onConfirmRemove}>Confirm removal</button>
          <button type="button" className="collection-quiet" onClick={onCancelRemove}>Keep this card</button>
        </div>}
      </div>
    </article>
  );
}
