"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { SALE_CONDITIONS, SALE_GAMES, conditionsFor, gbp, languagesFor, marketLanguages } from "@/lib/catalog";
import { RarityBadge } from "@/components/rarity-control";
import { rarityOptions } from "@/lib/rarities";
import { listingStatusLabel, parseBasisPoints, parsePounds, type ListingAvailability } from "@/lib/seller-tools";
import { emptyInventoryDashboard, type InventoryDashboard } from "@/lib/inventory-dashboard";
import { displayableImage } from "@/lib/tcgdex";
import { CommissionNotice } from "@/components/commission-notice";
import { LoadingBlock } from "@/components/loading-block";
import { SellerAlerts } from "@/components/seller-alerts";

type Row = {
  id: string;
  name: string;
  game: string;
  setName: string | null;
  number: string | null;
  rarity?: string | null;
  language: string | null;
  condition: string;
  finish?: string | null;
  pricePence: number;
  feePence: number;
  stock: number;
  sku: string | null;
  status: string;
  paused?: boolean;
  active?: boolean;
  imageUrl?: string | null;
};

type Draft = {
  id: string;
  name: string;
  game?: string;
  set_name: string;
  card_number: string;
  language: string;
  finish: string;
  condition: string;
  quantity: number;
  asking_pence: number | null;
  image_url?: string | null;
};

type Preview = { id: string; name: string; ok: boolean; error?: string; pricePence?: number; nextPricePence?: number | null; feePence?: number; nextFeePence?: number | null; stock?: number; nextStock?: number | null };
type Filters = { q: string; game: string; set: string; language: string; condition: string; rarity: string; min: string; max: string; status: string };
type View = "all" | "active" | "paused" | "drafts" | "out";

const emptyShop = { displayName: "", description: "", imageUrl: "", imageRight: false, sellerBusiness: false, businessLegalName: "", businessAddress: "", businessContact: "", path: "", vacation: false };
const emptyFilters: Filters = { q: "", game: "", set: "", language: "", condition: "", rarity: "", min: "", max: "", status: "any" };
const VIEWS: { id: View; label: string }[] = [
  { id: "all", label: "All listings" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "drafts", label: "Drafts" },
  { id: "out", label: "Out of stock" }
];

function statusLabel(status: string) {
  if (status === "active" || status === "paused" || status === "out" || status === "removed") return listingStatusLabel(status as ListingAvailability);
  return status;
}

export default function InventoryPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [shop, setShop] = useState(emptyShop);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [view, setView] = useState<View>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [stats, setStats] = useState<InventoryDashboard>(emptyInventoryDashboard());
  const [salesPence, setSalesPence] = useState<number | null>(null);
  const [classificationNote, setClassificationNote] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [allMatching, setAllMatching] = useState(false);
  const [kind, setKind] = useState("price");
  const [priceMode, setPriceMode] = useState("percent");
  const [direction, setDirection] = useState("increase");
  const [percent, setPercent] = useState("10");
  const [amount, setAmount] = useState("0.50");
  const [fixed, setFixed] = useState("0.99");
  const [minimum, setMinimum] = useState("0.20");
  const [stockMode, setStockMode] = useState("increase");
  const [quantity, setQuantity] = useState("1");
  const [preview, setPreview] = useState<Preview[] | null>(null);
  const [summary, setSummary] = useState("");
  const [editing, setEditing] = useState<Row | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editStock, setEditStock] = useState("1");
  const [editCondition, setEditCondition] = useState("Near Mint (NM)");
  const [confirm, setConfirm] = useState<{ kind: "pause" | "resume" | "remove" | "vacation"; id?: string; name?: string } | null>(null);

  const languageChoices = filters.game ? languagesFor(filters.game) : marketLanguages("");
  const conditionChoices = filters.game ? conditionsFor(filters.game) : [...SALE_CONDITIONS];
  const filtersActive = Object.entries(applied).some(([key, value]) => key !== "status" && Boolean(value)) || (view === "all" && applied.status !== "any");
  const pageIds = useMemo(() => rows.map((row) => row.id), [rows]);

  async function loadDashboard(access: string) {
    const response = await fetch("/api/account/inventory?view=dashboard", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The inventory totals could not be loaded.");
      return;
    }
    setStats({
      totalListings: body.totalListings ?? 0,
      activeListings: body.activeListings ?? 0,
      pausedListings: body.pausedListings ?? 0,
      outOfStockListings: body.outOfStockListings ?? 0,
      drafts: body.drafts ?? 0,
      availableStock: body.availableStock ?? 0,
      askingPence: body.askingPence ?? 0
    });
  }

  async function loadSales(access: string) {
    const response = await fetch("/api/account/analytics", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setSalesPence(null);
      return;
    }
    setSalesPence(typeof body.summary?.grossCardPence === "number" ? body.summary.grossCardPence : 0);
  }

  async function loadDrafts(access: string) {
    const response = await fetch("/api/account/bulk/drafts", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The listing drafts could not be loaded.");
      setDrafts([]);
      return;
    }
    setDrafts(body.drafts ?? []);
    setTotal((body.drafts ?? []).length);
    setRows([]);
  }

  async function load(access: string, nextPage = page, nextFilters = applied, nextView = view) {
    if (nextView === "drafts") {
      await loadDrafts(access);
      setPage(1);
      return;
    }
    const params = new URLSearchParams({ page: String(nextPage) });
    for (const [key, value] of Object.entries(nextFilters)) if (value) params.set(key, value);
    const response = await fetch(`/api/account/inventory?${params}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The inventory could not be loaded.");
      return;
    }
    if (body.ready === false) setMessage("Inventory tools are waiting for the seller tools migration.");
    setRows(body.listings ?? []);
    setTotal(body.total ?? 0);
    setPage(body.page ?? nextPage);
    setDrafts([]);
  }

  async function refresh(access = token, nextPage = page, nextFilters = applied, nextView = view) {
    await Promise.all([load(access, nextPage, nextFilters, nextView), loadDashboard(access)]);
  }

  useEffect(() => {
    setPreview(null);
  }, [kind, priceMode, direction, percent, amount, fixed, minimum, stockMode, quantity]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        router.replace("/login");
        return;
      }
      const access = data.session.access_token;
      setToken(access);
      const profile = await fetch("/api/account/shop", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
      const shopBody = await profile.json();
      if (shopBody.classification && typeof shopBody.classification.label === "string") {
        const discount = shopBody.classification.discountApproved === true ? "A discounted business commission is approved for this shop." : "A discounted business commission is not approved for this shop.";
        const conflict = shopBody.classification.conflict === true ? " One or more listings use a different seller type from this shop classification. Public pages use the shop classification." : "";
        setClassificationNote(`This shop is classified as ${String(shopBody.classification.label).toLowerCase()}. ${discount} Discount approval does not change the legal classification.${conflict}`);
      }
      if (shopBody.shop) {
        setShop({
          displayName: shopBody.shop.display_name ?? "",
          description: shopBody.shop.description ?? "",
          imageUrl: shopBody.shop.image_url ?? "",
          imageRight: Boolean(shopBody.shop.image_url),
          sellerBusiness: Boolean(shopBody.shop.seller_business),
          businessLegalName: shopBody.shop.business_legal_name ?? "",
          businessAddress: shopBody.shop.business_address ?? "",
          businessContact: shopBody.shop.business_contact ?? "",
          path: shopBody.shop.path ?? "",
          vacation: Boolean(shopBody.shop.vacation)
        });
      }
      await Promise.all([load(access, 1, emptyFilters, "all"), loadDashboard(access), loadSales(access)]);
      setReady(true);
    }).catch(() => setMessage("Your inventory could not be loaded."));
  }, [router]);

  function queryString() {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(applied)) if (value && value !== "any") params.set(key, value);
    return params;
  }

  function payload(action: "preview" | "apply") {
    const price = priceMode === "percent"
      ? { mode: "percent", direction, basisPoints: parseBasisPoints(percent), minimumPence: parsePounds(minimum) }
      : priceMode === "amount"
        ? { mode: "amount", direction, amountPence: parsePounds(amount), minimumPence: parsePounds(minimum) }
        : { mode: "set", setPence: parsePounds(fixed), minimumPence: parsePounds(minimum) };
    return {
      action,
      kind,
      ids: picked,
      allMatching,
      filter: applied,
      price,
      stock: { mode: stockMode, quantity: Number(quantity) }
    };
  }

  async function runBulk(action: "preview" | "apply") {
    setMessage("");
    const response = await fetch("/api/account/inventory/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload(action))
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The change could not be prepared.");
      return;
    }
    setPreview(body.results ?? []);
    setSummary(action === "apply" ? `${body.updated} updated. ${body.failed} failed.` : `${(body.results ?? []).length} listings in this preview.`);
    if (action === "apply") {
      setPicked([]);
      setAllMatching(false);
      await refresh(token);
    }
  }

  async function saveShop(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/account/shop", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        displayName: shop.displayName,
        description: shop.description,
        imageUrl: shop.imageUrl,
        imageRight: shop.imageRight,
        sellerBusiness: shop.sellerBusiness,
        businessLegalName: shop.businessLegalName,
        businessAddress: shop.businessAddress,
        businessContact: shop.businessContact
      })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The shop profile could not be saved.");
      return;
    }
    setShop({ ...shop, path: body.path });
    if (body.classification?.label) {
      const discount = body.classification.discountApproved === true ? "A discounted business commission is approved for this shop." : "A discounted business commission is not approved for this shop.";
      const conflict = body.classification.conflict === true ? " One or more listings use a different seller type from this shop classification. Those listings were not changed. Public pages use the shop classification." : "";
      setClassificationNote(`This shop is classified as ${String(body.classification.label).toLowerCase()}. ${discount} Discount approval does not change the legal classification.${conflict}`);
    }
    setMessage(body.classification?.conflict ? "Shop profile saved. Existing listings that disagree were left unchanged for administrator review." : "Shop profile saved.");
  }

  async function toggleVacation() {
    const response = await fetch("/api/account/shop", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ vacation: !shop.vacation })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "Vacation mode could not be changed.");
      return;
    }
    setShop({ ...shop, vacation: Boolean(body.vacation) });
    setConfirm(null);
    setMessage(body.vacation ? "Vacation mode is on. New orders are paused." : "Vacation mode is off. Individual paused listings stay paused.");
  }

  async function uploadProfile(file: File) {
    const form = new FormData();
    form.set("photo", file);
    const response = await fetch("/api/account/photos", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The image could not be uploaded.");
      return;
    }
    setShop({ ...shop, imageUrl: body.url, imageRight: false });
  }

  function applyView(next: View) {
    const status = next === "all" ? "any" : next === "drafts" ? applied.status : next;
    const nextFilters = { ...filters, status };
    setView(next);
    setFilters(nextFilters);
    setApplied(nextFilters);
    setAllMatching(false);
    setPicked([]);
    setPreview(null);
    void refresh(token, 1, nextFilters, next);
  }

  function applySearch(event: FormEvent) {
    event.preventDefault();
    const status = filters.status || "any";
    const nextView: View = status === "active" || status === "paused" || status === "out" ? status : "all";
    const nextFilters = { ...filters, status };
    setView(nextView);
    setApplied(nextFilters);
    setAllMatching(false);
    setPicked([]);
    void refresh(token, 1, nextFilters, nextView);
  }

  function clearFilters() {
    setFilters(emptyFilters);
    setApplied(emptyFilters);
    setView("all");
    setAllMatching(false);
    setPicked([]);
    void refresh(token, 1, emptyFilters, "all");
  }

  function togglePick(id: string, checked: boolean) {
    setPreview(null);
    setAllMatching(false);
    setPicked(checked ? [...picked.filter((item) => item !== id), id] : picked.filter((item) => item !== id));
  }

  async function downloadCsv() {
    const response = !allMatching && picked.length > 500
      ? await fetch("/api/account/inventory/export", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ ids: picked }) })
      : await fetch(`/api/account/inventory/export?${!allMatching && picked.length ? new URLSearchParams({ ids: picked.join(",") }) : queryString()}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) {
      setMessage("The inventory could not be downloaded.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "inventory.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function saveListing(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const response = await fetch(`/api/account/listings/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ price: editPrice, stock: Number(editStock), condition: editCondition })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The listing could not be saved.");
      return;
    }
    setEditing(null);
    setMessage("Listing saved.");
    await refresh(token);
  }

  async function runConfirmed() {
    if (!confirm) return;
    if (confirm.kind === "vacation") {
      await toggleVacation();
      return;
    }
    if (!confirm.id) return;
    if (confirm.kind === "remove") {
      const response = await fetch(`/api/account/listings/${confirm.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(body.error || "The listing could not be removed.");
        return;
      }
      setConfirm(null);
      setMessage("Listing removed.");
      await refresh(token);
      return;
    }
    const response = await fetch("/api/account/inventory/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "apply", kind: confirm.kind, ids: [confirm.id], allMatching: false, filter: applied })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The listing could not be updated.");
      return;
    }
    setConfirm(null);
    setMessage(confirm.kind === "pause" ? "Listing paused." : "Listing resumed.");
    await refresh(token);
  }

  if (!ready) return <main className="account inventory-page"><LoadingBlock label="Checking your account." /></main>;
  const pages = Math.max(1, Math.ceil(total / 24));
  const shopPhoto = displayableImage(shop.imageUrl);
  return (
    <main className="account inventory-page">
      <header className="account-top">
        <div>
          <a href="/account">Account</a>
          <h1>Inventory</h1>
          <p>Asking value is the total of your current asking prices multiplied by the copies still in this inventory. Sales revenue is the recorded card sales on the Sales report. Market valuation stays hidden until an approved pricing provider is connected.</p>
        </div>
      </header>
      {message && <p className="inventory-status" role="status">{message}</p>}
      {shop.vacation && <p className="inventory-status" role="status">Vacation mode is on. New orders are paused. Listings that were already paused, removed or out of stock stay that way when vacation ends.</p>}
      {classificationNote ? <p className="inventory-note">{classificationNote}</p> : null}
      {token ? <SellerAlerts token={token} /> : null}

      <div className="inventory-primary-actions">
        <a className="inventory-action" href="/account">Add listing</a>
        <a className="inventory-action" href="/account/bulk?tab=import">Bulk import</a>
        <a className="inventory-action" href="/account/bulk?tab=export">Export inventory</a>
        <a className="inventory-action" href="#bulk-edit">Bulk edit</a>
      </div>
      <div className="inventory-secondary-actions">
        <a className="inventory-quiet" href="/account/analytics">Sales report</a>
        <a className="inventory-quiet" href="/account/bulk?tab=history">Update history</a>
        <a className="inventory-quiet" href="/account/bulk?tab=update">Update existing inventory</a>
        {shop.path ? <a className="inventory-quiet" href={shop.path}>Public shop</a> : null}
      </div>

      <section className="account-panel">
        <h2>Inventory dashboard</h2>
        <div className="inventory-stats">
          <div><strong>{stats.totalListings}</strong> Total listings</div>
          <div><strong>{stats.activeListings}</strong> Active listings</div>
          <div><strong>{stats.pausedListings}</strong> Paused listings</div>
          <div><strong>{stats.drafts}</strong> Drafts</div>
          <div><strong>{stats.availableStock}</strong> Available stock</div>
          <div><strong>{gbp(stats.askingPence)}</strong> Total inventory asking value</div>
        </div>
        <p className="inventory-note">Asking value is not sales revenue and not a market valuation. {salesPence == null ? "Open the Sales report for recorded card sales." : `Recorded sales revenue is ${gbp(salesPence)}.`} Market valuation stays hidden until an approved pricing provider is connected.</p>
      </section>

      <section className="account-panel">
        <h2>Find listings</h2>
        <form className="inventory-search" onSubmit={applySearch}>
          <label>Search listings<input value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} placeholder="Name, number or SKU" /></label>
          <button type="submit">Search</button>
        </form>
        <div className="inventory-filter-actions">
          <button type="button" className="inventory-quiet" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>{filtersOpen ? "Hide filters" : "Filters"}</button>
          <button type="button" className="inventory-quiet" onClick={clearFilters}>Clear filters</button>
        </div>
        {filtersOpen && (
          <form className="inventory-filters" onSubmit={applySearch}>
            <label>Game<select value={filters.game} onChange={(event) => setFilters({ ...filters, game: event.target.value, language: "", rarity: "", condition: "" })}><option value="">Any game</option>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
            <label>Set<input value={filters.set} onChange={(event) => setFilters({ ...filters, set: event.target.value })} /></label>
            <label>Language<select value={filters.language} onChange={(event) => setFilters({ ...filters, language: event.target.value })}><option value="">Any language</option>{languageChoices.map((language) => <option key={language}>{language}</option>)}</select></label>
            <label>Condition<select value={filters.condition} onChange={(event) => setFilters({ ...filters, condition: event.target.value })}><option value="">Any condition</option>{conditionChoices.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
            <label>Rarity<select value={filters.rarity} onChange={(event) => setFilters({ ...filters, rarity: event.target.value })}><option value="">Any rarity</option>{(filters.game ? rarityOptions(filters.game) : ["Other", "Unknown"]).map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Min price (£)<input value={filters.min} onChange={(event) => setFilters({ ...filters, min: event.target.value })} inputMode="decimal" /></label>
            <label>Max price (£)<input value={filters.max} onChange={(event) => setFilters({ ...filters, max: event.target.value })} inputMode="decimal" /></label>
            <label>Listing status<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="any">Any status</option><option value="active">Active</option><option value="paused">Paused</option><option value="out">Out of stock</option><option value="removed">Removed</option></select></label>
            <div className="inventory-filter-actions">
              <button type="submit">Apply filters</button>
              <button type="button" className="inventory-quiet" onClick={clearFilters}>Clear filters</button>
            </div>
          </form>
        )}
        <div className="inventory-views" role="tablist" aria-label="Listing views">
          {VIEWS.map((item) => <button key={item.id} type="button" role="tab" aria-selected={view === item.id} className={view === item.id ? "is-on" : "inventory-quiet"} onClick={() => applyView(item.id)}>{item.label}</button>)}
        </div>
        <p>{view === "drafts" ? `${total} listing draft${total === 1 ? "" : "s"}.` : `${total} matching listing${total === 1 ? "" : "s"}.`}</p>
        {view !== "drafts" && (
          <div className="inventory-actions">
            <button type="button" className="inventory-quiet" onClick={() => { setPreview(null); setAllMatching(false); setPicked(pageIds); }}>Select this page</button>
            <button type="button" className="inventory-quiet" onClick={() => { setPreview(null); setAllMatching(true); setPicked([]); }}>Select all matching</button>
            <button type="button" className="inventory-quiet" onClick={() => { setPreview(null); setAllMatching(false); setPicked([]); }}>Clear selection</button>
            <button type="button" className="inventory-quiet" onClick={() => void downloadCsv()}>{!allMatching && picked.length ? "Download selected CSV" : "Download matching CSV"}</button>
          </div>
        )}
        {view !== "drafts" && <p>{allMatching ? `All ${total} matching listings are selected.` : `${picked.length} listing${picked.length === 1 ? "" : "s"} selected.`}</p>}

        {view === "drafts" && drafts.length === 0 && <div className="inventory-empty"><h3>No listing drafts</h3><p>Import new cards to create listing drafts. Nothing is automatically published.</p></div>}
        {view === "drafts" && drafts.map((draft) => (
          <article className="inventory-card" key={draft.id}>
            <div className="inventory-photo">{displayableImage(draft.image_url) ? <img src={displayableImage(draft.image_url) ?? ""} alt="" /> : "No photograph"}</div>
            <div>
              <h3>{draft.name}</h3>
              <p>{draft.card_number || "Number not recorded"} · {draft.set_name || "Set not recorded"} · {draft.condition || "Condition not recorded"} · {draft.language || "Language not recorded"} · {draft.finish || "Finish not recorded"} · quantity {draft.quantity} · {draft.asking_pence != null ? gbp(draft.asking_pence) : "No asking price"} · Draft</p>
              <p>This draft is not a live listing. Confirm it from Bulk import after the photographs and asking price are ready. Nothing is automatically published.</p>
              <a className="inventory-quiet" href="/account/bulk?tab=import">Open Import new cards</a>
            </div>
          </article>
        ))}

        {view !== "drafts" && rows.length === 0 && <div className="inventory-empty"><h3>{stats.totalListings === 0 && !filtersActive ? "Your inventory is empty" : "No matching listings"}</h3><p>{stats.totalListings === 0 && !filtersActive ? "Add a listing or import new cards. Nothing is automatically published." : "Clear filters or try a different search."}</p></div>}

        {view !== "drafts" && rows.length > 0 && (
          <>
            <div className="inventory-table-wrap">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th className="is-select" scope="col">Select</th>
                    <th className="is-photo" scope="col">Photograph</th>
                    <th className="is-name" scope="col">Card name</th>
                    <th className="is-number" scope="col">Collector number</th>
                    <th className="is-set" scope="col">Set</th>
                    <th className="is-condition" scope="col">Condition</th>
                    <th className="is-language" scope="col">Language</th>
                    <th className="is-finish" scope="col">Finish</th>
                    <th className="is-quantity" scope="col">Quantity</th>
                    <th className="is-price" scope="col">Asking price</th>
                    <th className="is-status" scope="col">Listing status</th>
                    <th className="is-actions" scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td className="is-select"><input type="checkbox" checked={allMatching || picked.includes(row.id)} onChange={(event) => togglePick(row.id, event.target.checked)} aria-label={`Select ${row.name}`} /></td>
                      <td className="is-photo"><div className="inventory-photo is-small">{row.imageUrl ? <img src={row.imageUrl} alt="" /> : "No photograph"}</div></td>
                      <td className="is-name"><strong>{row.name}</strong>{row.rarity ? <> <RarityBadge game={row.game} rarity={row.rarity} /></> : null}</td>
                      <td className="is-number">{row.number || "—"}</td>
                      <td className="is-set">{row.setName || "—"}</td>
                      <td className="is-condition">{row.condition}</td>
                      <td className="is-language">{row.language || "—"}</td>
                      <td className="is-finish">{row.finish || "—"}</td>
                      <td className="is-quantity">{row.stock}</td>
                      <td className="is-price">{gbp(row.pricePence)}</td>
                      <td className="is-status">{statusLabel(row.status)}</td>
                      <td className="is-actions">
                        <div className="inventory-row-actions">
                          {row.status !== "removed" && <button type="button" className="inventory-quiet" onClick={() => { setEditing(row); setEditPrice((row.pricePence / 100).toFixed(2)); setEditStock(String(Math.max(1, row.stock))); setEditCondition(row.condition); }}>Edit</button>}
                          {row.status === "paused" ? <button type="button" className="inventory-quiet" onClick={() => setConfirm({ kind: "resume", id: row.id, name: row.name })}>Resume</button> : row.status !== "removed" ? <button type="button" className="inventory-quiet" onClick={() => setConfirm({ kind: "pause", id: row.id, name: row.name })}>Pause</button> : null}
                          {row.status !== "removed" && <button type="button" className="inventory-danger" onClick={() => setConfirm({ kind: "remove", id: row.id, name: row.name })}>Remove</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="inventory-cards">
              {rows.map((row) => (
                <article className="inventory-card" key={row.id}>
                  <label className="inventory-check"><input type="checkbox" checked={allMatching || picked.includes(row.id)} onChange={(event) => togglePick(row.id, event.target.checked)} /> Select {row.name}</label>
                  <div className="inventory-photo">{row.imageUrl ? <img src={row.imageUrl} alt="" /> : "No photograph"}</div>
                  <h3>{row.name}</h3>
                  <p>{row.number || "Number not recorded"} · {row.setName || "Set not recorded"}</p>
                  <p>{row.condition} · {row.language || "Language not recorded"} · {row.finish || "Finish not recorded"}</p>
                  <p>Quantity {row.stock} · {gbp(row.pricePence)} · {statusLabel(row.status)}</p>
                  <div className="inventory-row-actions">
                    {row.status !== "removed" && <button type="button" className="inventory-quiet" onClick={() => { setEditing(row); setEditPrice((row.pricePence / 100).toFixed(2)); setEditStock(String(Math.max(1, row.stock))); setEditCondition(row.condition); }}>Edit</button>}
                    {row.status === "paused" ? <button type="button" className="inventory-quiet" onClick={() => setConfirm({ kind: "resume", id: row.id, name: row.name })}>Resume</button> : row.status !== "removed" ? <button type="button" className="inventory-quiet" onClick={() => setConfirm({ kind: "pause", id: row.id, name: row.name })}>Pause</button> : null}
                    {row.status !== "removed" && <button type="button" className="inventory-danger" onClick={() => setConfirm({ kind: "remove", id: row.id, name: row.name })}>Remove</button>}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        {view !== "drafts" && (
          <div className="inventory-actions">
            <button type="button" className="inventory-quiet" disabled={page <= 1} onClick={() => { const next = page - 1; void load(token, next); }}>Previous</button>
            <span>Page {page} of {pages}</span>
            <button type="button" className="inventory-quiet" disabled={page >= pages} onClick={() => { const next = page + 1; void load(token, next); }}>Next</button>
          </div>
        )}
      </section>

      {editing && (
        <section className="account-panel inventory-edit" aria-labelledby="edit-listing-title">
          <h2 id="edit-listing-title">Edit {editing.name}</h2>
          <form className="inventory-filters" onSubmit={saveListing}>
            <label>Asking price (£)<input value={editPrice} onChange={(event) => setEditPrice(event.target.value)} inputMode="decimal" required /></label>
            <label>Quantity<input value={editStock} onChange={(event) => setEditStock(event.target.value)} inputMode="numeric" required /></label>
            <label>Condition<select value={editCondition} onChange={(event) => setEditCondition(event.target.value)}>{conditionsFor(editing.game).map((condition) => <option key={condition}>{condition}</option>)}</select></label>
            <p>Marketplace commission {gbp(editing.feePence)} if this is the only card in the basket. You receive {gbp(editing.pricePence - editing.feePence)} before the card processing fee.</p>
            <div className="inventory-filter-actions">
              <button type="submit">Save listing</button>
              <button type="button" className="inventory-quiet" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {confirm && (
        <section className="account-panel inventory-confirm" role="dialog" aria-labelledby="inventory-confirm-title">
          <h2 id="inventory-confirm-title">{confirm.kind === "vacation" ? (shop.vacation ? "End vacation mode?" : "Start vacation mode?") : confirm.kind === "remove" ? `Remove ${confirm.name}?` : confirm.kind === "pause" ? `Pause ${confirm.name}?` : `Resume ${confirm.name}?`}</h2>
          <p>{confirm.kind === "vacation" ? (shop.vacation ? "New orders will be accepted again. Listings that were already paused stay paused." : "New orders will pause. Individual listing pauses stay in place.") : confirm.kind === "remove" ? "This listing will leave the market. This cannot be undone from this page." : confirm.kind === "pause" ? "Buyers will not be able to order this listing until you resume it." : "This listing will be offered again if it still has stock."}</p>
          <div className="inventory-filter-actions">
            <button type="button" className={confirm.kind === "remove" ? "inventory-danger" : undefined} onClick={() => void runConfirmed()}>Confirm</button>
            <button type="button" className="inventory-quiet" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </section>
      )}

      <section className="account-panel" id="bulk-edit">
        <h2>Bulk edit</h2>
        <p>{allMatching ? `All ${total} matching listings.` : `${picked.length} selected.`}</p>
        <div className="inventory-filters">
          <label>Action<select value={kind} onChange={(event) => { setKind(event.target.value); setPreview(null); }}><option value="price">Price</option><option value="stock">Stock</option><option value="pause">Pause</option><option value="resume">Resume</option></select></label>
          {kind === "price" && (
            <>
              <label>Change<select value={priceMode} onChange={(event) => setPriceMode(event.target.value)}><option value="percent">Percentage</option><option value="amount">Fixed amount</option><option value="set">Set one price</option></select></label>
              {priceMode !== "set" && <label>Direction<select value={direction} onChange={(event) => setDirection(event.target.value)}><option value="increase">Increase</option><option value="decrease">Decrease</option></select></label>}
              {priceMode === "percent" && <label>Percent<input value={percent} onChange={(event) => setPercent(event.target.value)} inputMode="decimal" /></label>}
              {priceMode === "amount" && <label>Amount (£)<input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" /></label>}
              {priceMode === "set" && <label>Price (£)<input value={fixed} onChange={(event) => setFixed(event.target.value)} inputMode="decimal" /></label>}
              <label>Minimum (£)<input value={minimum} onChange={(event) => setMinimum(event.target.value)} inputMode="decimal" /></label>
            </>
          )}
          {kind === "stock" && (
            <>
              <label>Change<select value={stockMode} onChange={(event) => setStockMode(event.target.value)}><option value="set">Set quantity</option><option value="increase">Increase</option><option value="decrease">Decrease</option></select></label>
              <label>Quantity<input value={quantity} onChange={(event) => setQuantity(event.target.value)} inputMode="numeric" /></label>
            </>
          )}
        </div>
        <div className="inventory-actions">
          <button type="button" onClick={() => runBulk("preview")}>Preview</button>
          <button type="button" disabled={!preview} onClick={() => runBulk("apply")}>Confirm</button>
        </div>
        {summary && <p>{summary}</p>}
        {preview && preview.map((row) => (
          <p key={row.id}>{row.name}: {row.pricePence != null ? `${gbp(row.pricePence)} to ${row.nextPricePence != null ? gbp(row.nextPricePence) : "unchanged"}` : ""}{row.stock != null ? ` stock ${row.stock} to ${row.nextStock ?? row.stock}` : ""}{row.nextFeePence != null ? `. Marketplace commission ${gbp(row.nextFeePence)} if this is the only card in the basket.` : ""} {row.error || (row.ok ? "Ready." : "")}</p>
        ))}
        <p><CommissionNotice kind="seller" /> It is not a Stripe card-processing fee, not postage, and not your profit. Postage and Stripe’s card fee are charged later, on the real order. A sale that lands while you edit stock is kept. Read the <a href="/fees">fees</a>.</p>
      </section>

      <section className="account-panel">
        <h2>Bulk inventory</h2>
        <p>Import new cards creates listing drafts. Nothing is automatically published. Update existing inventory changes prices, quantities, conditions and listing statuses without creating duplicate listings. Export inventory downloads your existing inventory as a CSV for record keeping or bulk editing.</p>
        <div className="inventory-secondary-actions">
          <a className="inventory-quiet" href="/account/bulk?tab=import">Import new cards</a>
          <a className="inventory-quiet" href="/account/bulk?tab=update">Update existing inventory</a>
          <a className="inventory-quiet" href="/account/bulk?tab=export">Export inventory</a>
          <a className="inventory-quiet" href="/account/bulk?tab=edit">Bulk edit</a>
          <a className="inventory-quiet" href="/account/bulk?tab=history">Update history</a>
        </div>
      </section>

      <details className="account-panel inventory-settings">
        <summary>Shop settings</summary>
        <form className="inventory-settings-form" onSubmit={saveShop}>
          <label>Shop name<input value={shop.displayName} onChange={(event) => setShop({ ...shop, displayName: event.target.value })} required maxLength={40} /></label>
          <label>Description<textarea value={shop.description} onChange={(event) => setShop({ ...shop, description: event.target.value })} maxLength={500} /></label>
          <div className="inventory-photo-field">
            {shopPhoto ? <img src={shopPhoto} alt="Shop profile photograph" /> : <p>No profile photograph</p>}
            <label>Profile photograph<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadProfile(file); }} /></label>
          </div>
          <label className="inventory-check"><input type="checkbox" checked={shop.imageRight} onChange={(event) => setShop({ ...shop, imageRight: event.target.checked })} /> I have the right to use this image</label>
          <label className="inventory-check"><input type="checkbox" checked={shop.sellerBusiness} onChange={(event) => setShop({ ...shop, sellerBusiness: event.target.checked })} /> This is a business shop</label>
          {shop.sellerBusiness && (
            <>
              <label>Legal name<input value={shop.businessLegalName} onChange={(event) => setShop({ ...shop, businessLegalName: event.target.value })} required /></label>
              <label>Postal address<textarea value={shop.businessAddress} onChange={(event) => setShop({ ...shop, businessAddress: event.target.value })} required /></label>
              <label>Contact email<input type="email" value={shop.businessContact} onChange={(event) => setShop({ ...shop, businessContact: event.target.value })} required /></label>
            </>
          )}
          <button type="submit">Save shop</button>
        </form>
        <div className="inventory-vacation">
          <h3>Vacation mode</h3>
          <p>{shop.vacation ? "Vacation mode is on. New orders are paused. Listings that were already paused, removed or out of stock stay that way when vacation ends." : "Vacation mode is off. Individual paused listings stay paused."}</p>
          <button type="button" className="inventory-quiet" onClick={() => setConfirm({ kind: "vacation" })}>{shop.vacation ? "End vacation" : "Start vacation"}</button>
        </div>
      </details>
    </main>
  );
}
