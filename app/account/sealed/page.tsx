"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SALE_GAMES, gbp, marketLanguages } from "@/lib/catalog";
import { SEALED_CONDITIONS, SEALED_KINDS, SEALED_TRADING_CLOSED_MESSAGE, SEALED_TRADING_OPEN } from "@/lib/sealed";
import { supabase } from "@/lib/supabase-browser";

type CatalogueRow = { id: string; name: string; game: string; set_name: string; language: string; edition: string; product_kind: string };
type ListingRow = { id: string; name: string; condition: string; price_pence: number; stock: number; active: boolean };
type Submission = { id: string; status: string; review_note: string | null; payload: { name?: string; game?: string; setName?: string } };

const emptyProposal = { name: "", game: "Pokémon", setName: "", language: "English", edition: "", kind: "booster-box", releaseDate: "", barcode: "", manufacturer: "", lengthMm: "", widthMm: "", heightMm: "", grams: "" };

export default function SellerSealedPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(true);
  const [proposal, setProposal] = useState(emptyProposal);
  const [catalogue, setCatalogue] = useState<CatalogueRow[]>([]);
  const [listings, setListings] = useState<ListingRow[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [listing, setListing] = useState({ sealedProductId: "", condition: "Factory sealed", price: "", stock: "1", imageUrl: "", sellerBusiness: "private", businessLegalName: "", businessAddress: "", businessContact: "", packedLength: "", packedWidth: "", packedHeight: "", packedGrams: "", cannotStack: false });

  async function load(access: string) {
    const response = await fetch("/api/account/sealed", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "Sealed products could not be loaded.");
      return;
    }
    setReady(body.ready !== false);
    setCatalogue(body.catalogue ?? []);
    setListings(body.listings ?? []);
    setSubmissions(body.submissions ?? []);
    if (body.ready === false) setMessage("The sealed catalogue is not installed on this database yet.");
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setToken(data.session.access_token);
      load(data.session.access_token).catch(() => setMessage("Sealed products could not be loaded."));
    }).catch(() => router.replace("/login"));
  }, [router]);

  async function sendProposal(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/account/sealed", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "propose", ...proposal, lengthMm: Number(proposal.lengthMm), widthMm: Number(proposal.widthMm), heightMm: Number(proposal.heightMm), grams: Number(proposal.grams) })
    });
    const body = await response.json();
    setMessage(response.ok ? "Proposal sent. It is not public until the shop approves it." : body.error || "The proposal could not be sent.");
    if (response.ok) {
      setProposal(emptyProposal);
      await load(token);
    }
  }

  async function uploadPhoto(file: File) {
    const form = new FormData();
    form.set("photo", file);
    const response = await fetch("/api/account/photos", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
    const body = await response.json();
    if (!response.ok || !body.url) {
      setMessage(body.error || "The photograph could not be saved.");
      return;
    }
    setListing((current) => ({ ...current, imageUrl: body.url }));
  }

  async function sendListing(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/account/sealed", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        action: "list",
        sealedProductId: listing.sealedProductId,
        condition: listing.condition,
        price: listing.price,
        stock: Number(listing.stock),
        image_url: listing.imageUrl,
        seller_business: listing.sellerBusiness,
        business_legal_name: listing.businessLegalName,
        business_address: listing.businessAddress,
        business_contact: listing.businessContact,
        packed_length_mm: listing.packedLength,
        packed_width_mm: listing.packedWidth,
        packed_height_mm: listing.packedHeight,
        packed_weight_g: listing.packedGrams,
        cannot_stack: listing.cannotStack
      })
    });
    const body = await response.json();
    setMessage(response.ok ? "Listing saved. Stock is reserved by the same checkout hold as a card." : body.error || "The listing could not be saved.");
    if (response.ok) await load(token);
  }

  async function saveStock(row: ListingRow, price: string, stock: string, condition: string) {
    const response = await fetch(`/api/account/sealed/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ price, stock: Number(stock), condition })
    });
    const body = await response.json();
    setMessage(response.ok ? "Stock and price saved." : body.error || "The listing could not be updated.");
    if (response.ok) await load(token);
  }

  const languages = marketLanguages(proposal.game);

  if (!token) {
    return <main className="mk-shell mk-main"><h1>Sealed products</h1><p>Checking your sign-in.</p></main>;
  }

  return (
    <main className="mk-shell mk-main">
      <h1>Sealed products</h1>
      <p>{SEALED_TRADING_OPEN ? "Propose a sealed product for the catalogue, or list one the shop has already approved." : "Propose a sealed product for the catalogue. Listing one for sale is closed."} This does not add an individual card printing. <a href="/account/inventory">Inventory</a> also shows these listings.</p>
      {SEALED_TRADING_OPEN ? null : <p>{SEALED_TRADING_CLOSED_MESSAGE}</p>}
      {message ? <p role="status">{message}</p> : null}
      {ready ? null : <p>Apply the local sealed catalogue migration before proposals can be saved.</p>}
      <form className="sealed-form" onSubmit={sendProposal}>
        <h2>Propose a catalogue product</h2>
        <label>Product name<input value={proposal.name} onChange={(event) => setProposal({ ...proposal, name: event.target.value })} required /></label>
        <label>Game
          <select value={proposal.game} onChange={(event) => setProposal({ ...proposal, game: event.target.value, language: marketLanguages(event.target.value)[0] ?? "English" })}>
            {SALE_GAMES.map((game) => <option key={game} value={game}>{game}</option>)}
          </select>
        </label>
        <label>Set<input value={proposal.setName} onChange={(event) => setProposal({ ...proposal, setName: event.target.value })} required /></label>
        <label>Language
          <select value={proposal.language} onChange={(event) => setProposal({ ...proposal, language: event.target.value })}>
            {languages.map((language) => <option key={language} value={language}>{language}</option>)}
          </select>
        </label>
        <label>Edition<input value={proposal.edition} onChange={(event) => setProposal({ ...proposal, edition: event.target.value })} placeholder="As printed, or leave blank" /></label>
        <label>Product type
          <select value={proposal.kind} onChange={(event) => setProposal({ ...proposal, kind: event.target.value })}>
            {SEALED_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
          </select>
        </label>
        <label>Release date<input type="date" value={proposal.releaseDate} onChange={(event) => setProposal({ ...proposal, releaseDate: event.target.value })} /></label>
        <label>Barcode<input value={proposal.barcode} onChange={(event) => setProposal({ ...proposal, barcode: event.target.value })} placeholder="Digits only, if printed" /></label>
        <label>Manufacturer<input value={proposal.manufacturer} onChange={(event) => setProposal({ ...proposal, manufacturer: event.target.value })} required /></label>
        <label>Length mm<input inputMode="numeric" value={proposal.lengthMm} onChange={(event) => setProposal({ ...proposal, lengthMm: event.target.value })} required /></label>
        <label>Width mm<input inputMode="numeric" value={proposal.widthMm} onChange={(event) => setProposal({ ...proposal, widthMm: event.target.value })} required /></label>
        <label>Height mm<input inputMode="numeric" value={proposal.heightMm} onChange={(event) => setProposal({ ...proposal, heightMm: event.target.value })} required /></label>
        <label>Weight g<input inputMode="numeric" value={proposal.grams} onChange={(event) => setProposal({ ...proposal, grams: event.target.value })} required /></label>
        <button type="submit">Send proposal</button>
      </form>
      <h2>Your proposals</h2>
      {submissions.length === 0 ? <p>No proposals yet.</p> : (
        <ul>{submissions.map((item) => <li key={item.id}>{item.payload?.name || "Proposal"} · {item.payload?.game} · {item.status}{item.review_note ? ` · ${item.review_note}` : ""}</li>)}</ul>
      )}
      {SEALED_TRADING_OPEN ? <form className="sealed-form" onSubmit={sendListing}>
        <h2>List an approved product</h2>
        <label>Catalogue product
          <select value={listing.sealedProductId} onChange={(event) => setListing({ ...listing, sealedProductId: event.target.value })} required>
            <option value="">Choose</option>
            {catalogue.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.game} · {item.set_name} · {item.language}</option>)}
          </select>
        </label>
        <label>Condition
          <select value={listing.condition} onChange={(event) => setListing({ ...listing, condition: event.target.value })}>
            {SEALED_CONDITIONS.map((condition) => <option key={condition} value={condition}>{condition}</option>)}
          </select>
        </label>
        <label>Price in pounds<input value={listing.price} onChange={(event) => setListing({ ...listing, price: event.target.value })} required /></label>
        <label>Quantity<input inputMode="numeric" value={listing.stock} onChange={(event) => setListing({ ...listing, stock: event.target.value })} required /></label>
        <label>Packed length mm<input inputMode="numeric" value={listing.packedLength} onChange={(event) => setListing({ ...listing, packedLength: event.target.value })} placeholder="After your mailer" /></label>
        <label>Packed width mm<input inputMode="numeric" value={listing.packedWidth} onChange={(event) => setListing({ ...listing, packedWidth: event.target.value })} /></label>
        <label>Packed height mm<input inputMode="numeric" value={listing.packedHeight} onChange={(event) => setListing({ ...listing, packedHeight: event.target.value })} /></label>
        <label>Packed weight g<input inputMode="numeric" value={listing.packedGrams} onChange={(event) => setListing({ ...listing, packedGrams: event.target.value })} /></label>
        <label><input type="checkbox" checked={listing.cannotStack} onChange={(event) => setListing({ ...listing, cannotStack: event.target.checked })} /> These cannot be stacked</label>
        <p>Leave the packed size blank to use the catalogue size plus the shop’s mailer and void fill. A measurement has to include your packaging and cannot be smaller than the product.</p>
        <label>Photograph of the package<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadPhoto(file).catch(() => setMessage("The photograph could not be saved.")); }} /></label>
        {listing.imageUrl ? <p>Photograph saved.</p> : <p>A photograph is required. The shop does not supply one.</p>}
        <label>Seller
          <select value={listing.sellerBusiness} onChange={(event) => setListing({ ...listing, sellerBusiness: event.target.value })}>
            <option value="private">Private seller</option>
            <option value="business">Business</option>
          </select>
        </label>
        {listing.sellerBusiness === "business" ? (
          <>
            <label>Legal name<input value={listing.businessLegalName} onChange={(event) => setListing({ ...listing, businessLegalName: event.target.value })} /></label>
            <label>Address<input value={listing.businessAddress} onChange={(event) => setListing({ ...listing, businessAddress: event.target.value })} /></label>
            <label>Contact email<input value={listing.businessContact} onChange={(event) => setListing({ ...listing, businessContact: event.target.value })} /></label>
          </>
        ) : null}
        <button type="submit">Save listing</button>
      </form> : null}
      <h2>Your sealed stock</h2>
      {listings.length === 0 ? <p>No sealed listings yet.</p> : (
        <ul className="sealed-stock">
          {listings.map((row) => (
            <li key={row.id}>
              {SEALED_TRADING_OPEN ? <StockEditor row={row} onSave={saveStock} /> : <strong>{row.name}</strong>}
              <span>{!SEALED_TRADING_OPEN ? "Not for sale" : row.active ? gbp(row.price_pence) : "Removed"}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function StockEditor({ row, onSave }: { row: ListingRow; onSave: (row: ListingRow, price: string, stock: string, condition: string) => Promise<void> }) {
  const [price, setPrice] = useState((row.price_pence / 100).toFixed(2));
  const [stock, setStock] = useState(String(row.stock));
  const [condition, setCondition] = useState(row.condition);
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSave(row, price, stock, condition).catch(() => undefined); }}>
      <strong>{row.name}</strong>
      <label>Price<input value={price} onChange={(event) => setPrice(event.target.value)} /></label>
      <label>Stock<input value={stock} onChange={(event) => setStock(event.target.value)} /></label>
      <label>Condition
        <select value={condition} onChange={(event) => setCondition(event.target.value)}>
          {SEALED_CONDITIONS.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <button type="submit">Save</button>
    </form>
  );
}
