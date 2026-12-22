"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { SALE_GAMES, gbp } from "@/lib/catalog";
import { RarityBadge } from "@/components/rarity-control";
import { rarityOptions } from "@/lib/rarities";
import { parseBasisPoints, parsePounds } from "@/lib/seller-tools";

type Row = {
  id: string;
  name: string;
  game: string;
  setName: string | null;
  number: string | null;
  rarity?: string | null;
  language: string | null;
  condition: string;
  pricePence: number;
  feePence: number;
  stock: number;
  sku: string | null;
  status: string;
};

type Preview = { id: string; name: string; ok: boolean; error?: string; pricePence?: number; nextPricePence?: number | null; feePence?: number; nextFeePence?: number | null; stock?: number; nextStock?: number | null };

const emptyShop = { displayName: "", description: "", imageUrl: "", imageRight: false, sellerBusiness: false, businessLegalName: "", businessAddress: "", businessContact: "", path: "", vacation: false };

export default function InventoryPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [shop, setShop] = useState(emptyShop);
  const [filters, setFilters] = useState({ q: "", game: "", set: "", language: "", condition: "", rarity: "", min: "", max: "", status: "any" });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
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

  async function load(access: string, nextPage = page, nextFilters = filters) {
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
      await load(access, 1, filters);
      setReady(true);
    }).catch(() => setMessage("Your inventory could not be loaded."));
  }, [router]);

  function queryString() {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value && value !== "any") params.set(key, value);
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
      filter: filters,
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
      await load(token);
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
    setMessage("Shop profile saved.");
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

  if (!ready) return <main className="account"><p>Loading inventory...</p></main>;
  const pages = Math.max(1, Math.ceil(total / 24));
  return (
    <main className="account inventory-page">
      <header className="account-top">
        <div>
          <a href="/account">Account</a>
          <h1>Inventory</h1>
          <p><a href="/account/analytics">Sales report</a>{shop.path ? <> · <a href={shop.path}>Public shop</a></> : null} · <a href="/account/bulk?tab=import">Import new cards</a> · <a href="/account/bulk?tab=export">Export inventory</a> · <a href="/account/bulk?tab=update">Update existing inventory</a> · <a href="/account/bulk?tab=edit">Bulk edit</a> · <a href="/account/bulk?tab=history">Update history</a></p>
        </div>
      </header>
      {message && <p role="status">{message}</p>}
      <section className="account-panel">
        <h2>Shop profile</h2>
        <form className="inventory-filters" onSubmit={saveShop}>
          <label>Shop name<input value={shop.displayName} onChange={(event) => setShop({ ...shop, displayName: event.target.value })} required maxLength={40} /></label>
          <label>Description<textarea value={shop.description} onChange={(event) => setShop({ ...shop, description: event.target.value })} maxLength={500} /></label>
          <label>Profile image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadProfile(file); }} /></label>
          <label className="check-row"><input type="checkbox" checked={shop.imageRight} onChange={(event) => setShop({ ...shop, imageRight: event.target.checked })} /> I have the right to use this image</label>
          <label className="check-row"><input type="checkbox" checked={shop.sellerBusiness} onChange={(event) => setShop({ ...shop, sellerBusiness: event.target.checked })} /> This is a business shop</label>
          {shop.sellerBusiness && (
            <>
              <label>Legal name<input value={shop.businessLegalName} onChange={(event) => setShop({ ...shop, businessLegalName: event.target.value })} required /></label>
              <label>Postal address<textarea value={shop.businessAddress} onChange={(event) => setShop({ ...shop, businessAddress: event.target.value })} required /></label>
              <label>Contact email<input type="email" value={shop.businessContact} onChange={(event) => setShop({ ...shop, businessContact: event.target.value })} required /></label>
            </>
          )}
          <button type="submit">Save shop</button>
        </form>
        <button type="button" onClick={toggleVacation}>{shop.vacation ? "End vacation" : "Start vacation"}</button>
        <p>{shop.vacation ? "New orders are paused. Listings that were already paused, removed or out of stock stay that way when vacation ends." : "Vacation mode is off. Individual paused listings stay paused."}</p>
      </section>
      <section className="account-panel">
        <h2>Find listings</h2>
        <form className="inventory-filters" onSubmit={(event) => { event.preventDefault(); setAllMatching(false); setPicked([]); void load(token, 1, filters); }}>
          <label>Search<input value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} placeholder="Name, number or SKU" /></label>
          <label>Game<select value={filters.game} onChange={(event) => setFilters({ ...filters, game: event.target.value })}><option value="">Any game</option>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
          <label>Set<input value={filters.set} onChange={(event) => setFilters({ ...filters, set: event.target.value })} /></label>
          <label>Language<input value={filters.language} onChange={(event) => setFilters({ ...filters, language: event.target.value })} /></label>
          <label>Condition<input value={filters.condition} onChange={(event) => setFilters({ ...filters, condition: event.target.value })} /></label>
          <label>Rarity<select value={filters.rarity} onChange={(event) => setFilters({ ...filters, rarity: event.target.value })}><option value="">Any rarity</option>{(filters.game ? rarityOptions(filters.game) : ["Other", "Unknown"]).map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Min price (£)<input value={filters.min} onChange={(event) => setFilters({ ...filters, min: event.target.value })} inputMode="decimal" /></label>
          <label>Max price (£)<input value={filters.max} onChange={(event) => setFilters({ ...filters, max: event.target.value })} inputMode="decimal" /></label>
          <label>Status<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="any">Any status</option><option value="active">Active</option><option value="paused">Paused</option><option value="out">Out of stock</option><option value="removed">Removed</option></select></label>
          <button type="submit">Apply filters</button>
        </form>
        <p>{total} matching listings.</p>
        <div className="inventory-actions">
          <button type="button" onClick={() => { setPreview(null); setAllMatching(false); setPicked(rows.map((row) => row.id)); }}>Select this page</button>
          <button type="button" onClick={() => { setPreview(null); setAllMatching(true); setPicked([]); }}>Select all matching</button>
          <button type="button" onClick={() => { setPreview(null); setAllMatching(false); setPicked([]); }}>Clear selection</button>
          <button type="button" onClick={async () => {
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
          }}>{!allMatching && picked.length ? "Download selected CSV" : "Download matching CSV"}</button>
        </div>
        <div className="inventory-csv-actions">
          <article>
            <h3>Import new cards</h3>
            <p>Upload a CSV to create new inventory or listing drafts. Nothing is automatically published.</p>
            <p><a href="/account/bulk?tab=import">Open Import new cards</a></p>
          </article>
          <article>
            <h3>Update existing inventory</h3>
            <p>Upload an edited CSV to update existing prices, quantities, conditions and listing statuses without creating duplicate listings.</p>
            <p><a href="/account/bulk?tab=update">Open Update existing inventory</a></p>
          </article>
          <article>
            <h3>Export inventory</h3>
            <p>Download your existing inventory as a CSV for record keeping or bulk editing.</p>
            <p><a href="/account/bulk?tab=export">Open Export inventory</a></p>
          </article>
        </div>
        {rows.map((row) => (
          <label className="inventory-row" key={row.id}>
            <input type="checkbox" checked={allMatching || picked.includes(row.id)} onChange={(event) => {
              setPreview(null);
              setAllMatching(false);
              setPicked(event.target.checked ? [...picked, row.id] : picked.filter((id) => id !== row.id));
            }} />
            <span><strong>{row.name}</strong>{row.setName ? ` · ${row.setName}` : ""}{row.number ? ` · ${row.number}` : ""}{row.language ? ` · ${row.language}` : ""} · {row.condition} <RarityBadge game={row.game} rarity={row.rarity} /> · {row.status}{row.sku ? ` · SKU ${row.sku}` : ""} · stock {row.stock} · fee {gbp(row.feePence)}</span>
            <b>{gbp(row.pricePence)}</b>
          </label>
        ))}
        <div className="inventory-actions">
          <button type="button" disabled={page <= 1} onClick={() => { const next = page - 1; void load(token, next); }}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => { const next = page + 1; void load(token, next); }}>Next</button>
        </div>
      </section>
      <section className="account-panel">
        <h2>Bulk edit</h2>
        <p>{allMatching ? `All ${total} matching listings.` : `${picked.length} selected on this page.`}</p>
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
        <p>The marketplace commission is 3.5% of the card price, capped at £150, for a basket that contains only that card. It is not a Stripe card-processing fee, not postage, and not your profit. Postage and Stripe’s card fee are charged later, on the real order. A sale that lands while you edit stock is kept.</p>
      </section>
    </main>
  );
}
