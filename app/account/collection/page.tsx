"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SALE_CONDITIONS, SALE_GAMES, gbp, languagesFor } from "@/lib/catalog";
import { RarityBadge, RaritySelect } from "@/components/rarity-control";
import { rarityOptions } from "@/lib/rarities";
import { supabase } from "@/lib/supabase-browser";

const BASKET_KEY = "gmtcg-basket";
const TABS = ["Collection", "Sets", "Wishlist", "Alerts", "Duplicates", "Import"] as const;
type Tab = (typeof TABS)[number];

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
  notes: string;
  intent: "keep" | "sell";
  listingId: string | null;
  linkedQuantity: number;
  catalogueVerified: boolean;
  catalogueId: string | null;
};

type Offer = { productId: string; sellerName: string; pricePence: number; stock: number; condition: string; language: string; edition: string; finish: string };
type Preview = { current?: { cardPence: number; postagePence: number; totalPence: number; sellerCount: number }; reason?: string; same?: boolean; items?: { productId: string; quantity: number }[]; error?: string };

const blank = { catalogueId: "", game: "Pokémon", name: "", setName: "", cardNumber: "", language: "English", edition: "", finish: "", rarity: "", condition: "Near Mint (NM)", grader: "", grade: "", quantity: "1", purchasePence: "", purchaseDate: "", notes: "" };

export default function CollectionPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("Collection");
  const [message, setMessage] = useState("");
  const [storageReady, setStorageReady] = useState(true);
  const [form, setForm] = useState(blank);
  const [matches, setMatches] = useState<{ id: string; name: string; set_name: string; card_number: string; language: string; edition: string; finish: string; rarity?: string | null }[]>([]);
  const [wishGame, setWishGame] = useState("Pokémon");
  const [wishRarity, setWishRarity] = useState("");
  const [cards, setCards] = useState<Card[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ q: "", game: "", language: "", condition: "", sort: "added" });
  const [stats, setStats] = useState<{ totalCards: number; uniqueCards: number; sets: number; duplicates: number; recordedPence: number; pricedCards: number; unpricedCards: number; recent: Card[] } | null>(null);
  const [goals, setGoals] = useState<{ game: string; set_name: string; language: string; edition: string; finish: string; mode: string }[]>([]);
  const [activeGoal, setActiveGoal] = useState<{ game: string; set_name: string; language: string; edition: string; finish: string; mode: string } | null>(null);
  const [goal, setGoal] = useState({ game: "Pokémon", setName: "", language: "English", edition: "", finish: "", mode: "standard" });
  const [progress, setProgress] = useState<{ coverage?: string; percent?: number | null; ownedSlots?: number; catalogueSlots?: number; reason?: string } | null>(null);
  const [offers, setOffers] = useState<{ slot: string; cardNumber: string; sellers: Offer[] }[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [wishes, setWishes] = useState<{ id: string; name: string; game?: string; set_name: string; rarity?: string | null; condition: string; quantity: number; target_pence: number | null; sellers: Offer[] }[]>([]);
  const [wishPick, setWishPick] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<{ id: string; title: string; body: string; read_at: string | null }[]>([]);
  const [settings, setSettings] = useState({ alertsEnabled: true, emailOptIn: false, emailNote: "" });
  const [groups, setGroups] = useState<{ key: string; quantity: number; rows: Card[] }[]>([]);
  const [importRows, setImportRows] = useState<{ line: number; name: string; action: string; reason: string }[]>([]);
  const [importIssues, setImportIssues] = useState<{ line: number; message: string }[]>([]);
  const [importText, setImportText] = useState("");
  const [mergeLines, setMergeLines] = useState<number[]>([]);
  const [sellId, setSellId] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});

  async function call(path: string, init?: RequestInit) {
    const response = await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "The collection could not be loaded.");
    return body;
  }

  async function loadCards(access = token, nextPage = page, nextFilters = filters) {
    const params = new URLSearchParams({ view: "items", page: String(nextPage), sort: nextFilters.sort });
    if (nextFilters.q) params.set("q", nextFilters.q);
    if (nextFilters.game) params.set("game", nextFilters.game);
    if (nextFilters.language) params.set("language", nextFilters.language);
    if (nextFilters.condition) params.set("condition", nextFilters.condition);
    const body = await call(`/api/account/collection?${params}`, { headers: { Authorization: `Bearer ${access}` } });
    setCards(body.cards ?? []);
    setTotal(body.total ?? 0);
    setPage(body.page ?? nextPage);
    const dash = await call("/api/account/collection?view=dashboard", { headers: { Authorization: `Bearer ${access}` } });
    setStats(dash);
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
      if (error.message.includes("not ready")) setStorageReady(false);
    });
    if (requested && (TABS as readonly string[]).includes(requested) && requested !== "Collection") {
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
        setSettings({ alertsEnabled: body.settings?.alertsEnabled !== false, emailOptIn: body.settings?.emailOptIn === true, emailNote: body.emailNote ?? "" });
      }
      if (next === "Duplicates") setGroups((await call("/api/account/collection?view=duplicates")).groups ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The collection could not be loaded.");
    }
  }

  async function searchCatalogue(name: string) {
    setForm((current) => ({ ...current, name, catalogueId: "" }));
    if (name.trim().length < 2) {
      setMatches([]);
      return;
    }
    const body = await call(`/api/account/collection?view=catalogue&q=${encodeURIComponent(name)}`);
    setMatches(body.cards ?? []);
  }

  async function addCard(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    try {
      await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "create", ...form, quantity: Number(form.quantity), purchasePence: form.purchasePence === "" ? null : Number(form.purchasePence) }) });
      setForm(blank);
      setMatches([]);
      setMessage("Added to your collection. It is not listed for sale.");
      await loadCards();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The card could not be saved.");
    }
  }

  async function changeQuantity(card: Card, quantity: number) {
    setMessage("");
    try {
      await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "update", id: card.id, quantity, condition: card.condition, notes: card.notes, purchasePence: card.purchasePence }) });
      await loadCards();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The quantity could not be saved.");
    }
  }

  async function showValue(id: string) {
    const body = await call(`/api/account/collection?view=value&id=${id}`);
    const valuation = body.valuation;
    setValues((current) => ({
      ...current,
      [id]: valuation?.available ? `${gbp(valuation.medianPence)} from ${valuation.sales} completed sales, valued ${valuation.valuedOn}` : "Valuation unavailable"
    }));
  }

  async function sell(event: FormEvent<HTMLFormElement>, card: Card) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (data.get("confirm") !== "yes") {
      setMessage("Confirm the price, quantity, condition and photographs before creating a listing.");
      return;
    }
    setMessage("");
    try {
      async function upload(field: string) {
        const file = data.get(field);
        const body = new FormData();
        body.set("photo", file as Blob);
        const response = await fetch("/api/account/photos", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body });
        const saved = await response.json();
        if (!response.ok) throw new Error(saved.error || "The photo could not be saved.");
        return String(saved.url);
      }
      const imageUrl = await upload("front");
      const backImageUrl = await upload("back");
      const listing = await call("/api/account/listings", {
        method: "POST",
        body: JSON.stringify({
          name: card.name,
          game: card.game,
          set_name: card.setName,
          card_number: card.cardNumber,
          language: card.language,
          condition: String(data.get("condition") || card.condition),
          graded: data.get("graded") === "yes",
          grader: String(data.get("grader") || ""),
          grade: String(data.get("grade") || ""),
          price: String(data.get("price") || ""),
          stock: Number(data.get("stock") || 1),
          image_url: imageUrl,
          back_image_url: backImageUrl,
          seller_business: String(data.get("seller") || ""),
          business_legal_name: String(data.get("legal") || ""),
          business_address: String(data.get("address") || ""),
          business_contact: String(data.get("contact") || ""),
          catalogue_id: card.catalogueVerified ? card.catalogueId ?? "" : ""
        })
      });
      await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "link", id: card.id, listingId: listing.listing.id, linkedQuantity: Number(data.get("stock") || 1), confirm: true }) });
      setSellId("");
      setMessage("The listing was created after your confirmation and linked to this collection card.");
      await loadCards();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The listing was not created.");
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

  if (!ready) return <main className="account"><p>Checking your account...</p></main>;

  const pages = Math.max(1, Math.ceil(total / 24));
  return (
    <main className="account">
      <header className="account-top">
        <div>
          <a href="/account">Account</a>
          <h1>My collection</h1>
          <p>Cards you add here stay in your collection. Adding a card does not list it for sale. A valuation is shown only when you ask, and only when completed sales of that printing exist. Set completion is shown only when the catalogue covers that set.</p>
          <nav className="account-nav" aria-label="Collection">
            <a href="/account/scan" onClick={openScanner}>Scan a card</a>
            <a href="/account/bulk?tab=import">Bulk upload</a>
            <a href="/account/collection?tab=Wishlist">Wishlist</a>
            <a href="/account/collection?tab=Alerts">Stock alerts</a>
            <a href="/account/collection?tab=Sets">Missing cards</a>
            <a href="/">Market</a>
          </nav>
        </div>
      </header>
      {message && <p className="join-error" role="status">{message}</p>}
      {!storageReady && <section className="account-panel"><h2>Collection storage is not ready yet.</h2><p>Cards cannot be added until the collection tables are in place. Nothing is listed for sale from this page.</p></section>}
      {storageReady && <>
      <div className="collection-tabs" role="tablist">
        {TABS.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => openTab(item)}>{item}</button>)}
      </div>

      {tab === "Collection" && <section className="account-panel">
        {stats && <div className="collection-stats">
          <div><strong>{stats.totalCards}</strong> Cards owned</div>
          <div><strong>{stats.uniqueCards}</strong> Unique cards</div>
          <div><strong>{stats.sets}</strong> Sets being collected</div>
          <div><strong>{stats.duplicates}</strong> Duplicate printings</div>
          <div><strong>{gbp(stats.recordedPence)}</strong> Recorded spend on {stats.pricedCards} cards{stats.unpricedCards > 0 ? `. ${stats.unpricedCards} cards have no purchase price.` : ""}</div>
        </div>}
        {stats && stats.recent.length > 0 && <p>Recently added: {stats.recent.map((card) => card.name).join(", ")}</p>}
        <form className="collection-form" onSubmit={(event) => { event.preventDefault(); setPage(1); loadCards(token, 1, filters).catch((error: Error) => setMessage(error.message)); }}>
          <label>Search<input value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} /></label>
          <label>Game<select value={filters.game} onChange={(event) => setFilters({ ...filters, game: event.target.value })}><option value="">Any</option>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
          <label>Language<input value={filters.language} onChange={(event) => setFilters({ ...filters, language: event.target.value })} /></label>
          <label>Condition<select value={filters.condition} onChange={(event) => setFilters({ ...filters, condition: event.target.value })}><option value="">Any</option>{SALE_CONDITIONS.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          <label>Sort<select value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value })}><option value="added">Recently added</option><option value="name">Name</option><option value="quantity">Quantity</option><option value="price">Purchase price</option></select></label>
          <button type="submit">Apply</button>
        </form>
        <div className="collection-scroll">
          <table>
            <thead><tr><th>Card</th><th>Printing</th><th>Owned</th><th>Value</th><th></th></tr></thead>
            <tbody>
              {cards.map((card) => <tr key={card.id}>
                <td><span className="collection-label">Card</span>{card.name}<br />{card.game}</td>
                <td><span className="collection-label">Printing</span>{card.setName} {card.cardNumber}<br />{card.language} {card.edition} {card.finish} <RarityBadge game={card.game} rarity={card.rarity} /><br />{card.condition}</td>
                <td><span className="collection-label">Owned</span>
                  <input aria-label={`Quantity for ${card.name}`} type="number" min={1} max={9999} defaultValue={card.quantity} onBlur={(event) => changeQuantity(card, Number(event.target.value))} />
                  {card.linkedQuantity > 0 && <span> {card.linkedQuantity} linked to a listing</span>}
                </td>
                <td><span className="collection-label">Value</span>{values[card.id] ?? <button type="button" onClick={() => showValue(card.id)}>Show valuation</button>}</td>
                <td><span className="collection-label">Actions</span>
                  <button type="button" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "intent", id: card.id, intent: card.intent === "sell" ? "keep" : "sell" }) }).then(() => loadCards())}>{card.intent === "sell" ? "Marked to sell" : "Keep"}</button>
                  <button type="button" onClick={() => setSellId(sellId === card.id ? "" : card.id)}>Sell</button>
                  <button type="button" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "delete", id: card.id }) }).then(() => loadCards())}>Remove</button>
                  {sellId === card.id && <form onSubmit={(event) => sell(event, card)}>
                    <p>This creates a listing only after you confirm. The shop still requires seller verification, a price, a quantity, a condition and photographs of the front and back.</p>
                    <label>Price in pounds<input name="price" required /></label>
                    <label>Quantity<input name="stock" type="number" min={1} max={card.quantity - card.linkedQuantity} defaultValue={1} required /></label>
                    <label>Condition<select name="condition" defaultValue={SALE_CONDITIONS.includes(card.condition as (typeof SALE_CONDITIONS)[number]) ? card.condition : "Near Mint (NM)"}>{SALE_CONDITIONS.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
                    <label><input name="graded" type="checkbox" value="yes" defaultChecked={Boolean(card.grader)} /> Graded slab</label>
                    <label>Grading company<input name="grader" defaultValue={card.grader ?? ""} /></label>
                    <label>Grade<input name="grade" defaultValue={card.grade ?? ""} /></label>
                    <label>Front photograph<input name="front" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
                    <label>Back photograph<input name="back" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
                    <label>Seller<select name="seller" defaultValue="private"><option value="private">Private seller</option><option value="business">Business</option></select></label>
                    <label>Legal name, if a business<input name="legal" /></label>
                    <label>Postal address, if a business<input name="address" /></label>
                    <label>Contact email, if a business<input name="contact" type="email" /></label>
                    <label><input name="confirm" type="checkbox" value="yes" /> I confirm this price, quantity, condition and these photographs.</label>
                    <button type="submit">Create listing</button>
                  </form>}
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <p>
          <button type="button" disabled={page <= 1} onClick={() => loadCards(token, page - 1)}>Previous</button>
          Page {page} of {pages}
          <button type="button" disabled={page >= pages} onClick={() => loadCards(token, page + 1)}>Next</button>
          <button type="button" onClick={async () => {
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
          }}>Export CSV</button>
          <button type="button" onClick={async () => {
            if (!window.confirm("Remove every card, wishlist entry, set goal and alert in this collection? This cannot be undone.")) return;
            await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "remove-all", confirm: true }) });
            setMessage("Your collection information has been removed.");
            await loadCards();
          }}>Remove my collection</button>
        </p>
        <h2>Add a card</h2>
        <form className="collection-form" onSubmit={addCard}>
          <label>Catalogue match<input value={form.name} onChange={(event) => searchCatalogue(event.target.value)} placeholder="Search the shop catalogue" /></label>
          {matches.map((match) => <button type="button" key={match.id} onClick={() => { setForm({ ...form, catalogueId: match.id, name: match.name, setName: match.set_name, cardNumber: match.card_number, language: match.language, edition: match.edition, finish: match.finish, rarity: match.rarity ?? "" }); setMatches([]); }}>Use {match.name} {match.set_name} {match.card_number} {match.language} {match.finish}</button>)}
          <label>Game<select value={form.game} onChange={(event) => setForm({ ...form, game: event.target.value })}>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
          <label>Set<input value={form.setName} onChange={(event) => setForm({ ...form, setName: event.target.value, catalogueId: "" })} /></label>
          <label>Number<input value={form.cardNumber} onChange={(event) => setForm({ ...form, cardNumber: event.target.value, catalogueId: "" })} /></label>
          <label>Language{languagesFor(form.game).length > 1 ? <select value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value, catalogueId: "" })}>{languagesFor(form.game).map((language) => <option key={language}>{language}</option>)}</select> : <input value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value, catalogueId: "" })} />}</label>
          <label>Edition<input value={form.edition} onChange={(event) => setForm({ ...form, edition: event.target.value, catalogueId: "" })} /></label>
          <label>Finish<input value={form.finish} onChange={(event) => setForm({ ...form, finish: event.target.value, catalogueId: "" })} /></label>
          <RaritySelect game={form.game} value={form.rarity} onChange={(rarity) => setForm({ ...form, rarity })} />
          <label>Condition<select value={form.condition} onChange={(event) => setForm({ ...form, condition: event.target.value })}>{SALE_CONDITIONS.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          <label>Grader<input value={form.grader} onChange={(event) => setForm({ ...form, grader: event.target.value })} /></label>
          <label>Grade<input value={form.grade} onChange={(event) => setForm({ ...form, grade: event.target.value })} /></label>
          <label>Quantity owned<input value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></label>
          <label>Purchase price in pence<input value={form.purchasePence} onChange={(event) => setForm({ ...form, purchasePence: event.target.value })} /></label>
          <label>Purchase date<input type="date" value={form.purchaseDate} onChange={(event) => setForm({ ...form, purchaseDate: event.target.value })} /></label>
          <label>Notes<input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label>
          <button type="submit">Add to my collection</button>
        </form>
        <p>Leave the catalogue blank for a card the shop catalogue does not list. A manual card is not a verified catalogue printing.</p>
      </section>}

      {tab === "Sets" && <section className="account-panel">
        <form className="collection-form" onSubmit={saveGoal}>
          <label>Game<select value={goal.game} onChange={(event) => setGoal({ ...goal, game: event.target.value })}>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
          <label>Set<input value={goal.setName} onChange={(event) => setGoal({ ...goal, setName: event.target.value })} required /></label>
          <label>Language<input value={goal.language} onChange={(event) => setGoal({ ...goal, language: event.target.value })} /></label>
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
        <form className="collection-form" onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          try {
            await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "wishlist", game: wishGame, name: data.get("name"), setName: data.get("set"), cardNumber: data.get("number"), language: data.get("language"), edition: data.get("edition"), finish: data.get("finish"), rarity: wishRarity, condition: data.get("condition"), quantity: Number(data.get("quantity") || 1), targetPence: data.get("target") === "" ? null : Number(data.get("target")) }) });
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
          <label>Language<input name="language" defaultValue="English" required /></label>
          <label>Edition<input name="edition" required /></label>
          <label>Finish<input name="finish" required /></label>
          <label>Rarity<select value={wishRarity} onChange={(event) => setWishRarity(event.target.value)}><option value="">Choose a rarity</option>{rarityOptions(wishGame).map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Condition<select name="condition">{SALE_CONDITIONS.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          <label>Quantity<input name="quantity" type="number" min={1} defaultValue={1} /></label>
          <label>Target price in pence<input name="target" /></label>
          <button type="submit">Save to wishlist</button>
        </form>
        {wishes.map((wish) => <article key={wish.id}>
          <h2>{wish.name}</h2>
          <p>{wish.set_name}. <RarityBadge game={wish.game ?? wishGame} rarity={wish.rarity} /> Wanted {wish.condition}, quantity {wish.quantity}{wish.target_pence ? `, target ${gbp(wish.target_pence)}` : ""}.</p>
          {wish.sellers.length === 0 ? <p>No matching listing is available.</p> : wish.sellers.map((seller) => <label key={seller.productId} className="collection-line">
            <input type="checkbox" checked={wishPick.includes(seller.productId)} onChange={(event) => setWishPick(event.target.checked ? [...wishPick, seller.productId] : wishPick.filter((id) => id !== seller.productId))} />
            {seller.sellerName} {gbp(seller.pricePence)} {seller.condition} stock {seller.stock}
          </label>)}
          {wish.sellers[0] && <button type="button" onClick={() => rememberBasket([{ productId: wish.sellers[0].productId, quantity: wish.quantity }])}>Add this seller to my basket</button>}
          <button type="button" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "wishlist-delete", id: wish.id }) }).then(() => openTab("Wishlist"))}>Remove</button>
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
          await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "settings", alertsEnabled: settings.alertsEnabled, emailOptIn: settings.emailOptIn }) });
          setMessage("Notification settings saved.");
        }}>
          <label><input type="checkbox" checked={settings.alertsEnabled} onChange={(event) => setSettings({ ...settings, alertsEnabled: event.target.checked })} /> In-app alerts</label>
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
        <p>Duplicates are extra copies of the same verified printing. A different finish, edition, language or condition stays in its own group.</p>
        {groups.length === 0 && <p>No duplicate printings.</p>}
        {groups.map((group) => <article key={group.key}>
          <h2>{group.quantity} copies</h2>
          {group.rows.map((row) => <p key={row.id}>{row.name} {row.language} {row.edition} {row.finish} {row.condition} × {row.quantity}
            <button type="button" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "intent", id: row.id, intent: "keep" }) }).then(() => openTab("Duplicates"))}>Keep</button>
            <button type="button" onClick={() => call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "intent", id: row.id, intent: "sell" }) }).then(() => openTab("Duplicates"))}>Sell</button>
          </p>)}
        </article>)}
      </section>}

      {tab === "Import" && <section className="account-panel">
        <p>This import updates your collection only. It does not create marketplace listings. Review every row before saving.</p>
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
          const body = await call("/api/account/collection", { method: "POST", body: JSON.stringify({ action: "import-commit", csv: importText, mergeLines }) });
          setMessage(`Imported ${body.added} cards, merged ${body.merged}, left out ${body.skipped}.`);
          setImportRows([]);
          await loadCards();
        }}>Save the reviewed import</button>}
      </section>}
      </>}
    </main>
  );
}

function openScanner(event: { preventDefault(): void }) {
  event.preventDefault();
  window.location.assign("/account/scan");
}
