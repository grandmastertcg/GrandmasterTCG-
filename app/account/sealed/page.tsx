"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SALE_GAMES, gbp, marketLanguages } from "@/lib/catalog";
import { SEALED_CONDITIONS, SEALED_KINDS, SEALED_TRADING_CLOSED_MESSAGE, SEALED_TRADING_OPEN, sealedKindLabel, sealedProposalIssues } from "@/lib/sealed";
import { supabase } from "@/lib/supabase-browser";
import { displayableImage } from "@/lib/tcgdex";

type CatalogueHit = {
  id: string;
  slug: string;
  name: string;
  game: string;
  setName: string;
  language: string;
  edition: string;
  kind: string;
  kindLabel: string;
  barcode: string | null;
  manufacturer: string;
};
type ListingRow = { id: string; name: string; condition: string; price_pence: number; stock: number; active: boolean };
type Submission = {
  id: string;
  status: string;
  review_note: string | null;
  payload: {
    name?: string;
    game?: string;
    setName?: string;
    language?: string;
    kind?: string;
    imageUrl?: string;
  };
};

const emptyProposal = {
  name: "",
  game: "Pokémon",
  setName: "",
  language: "English",
  edition: "",
  kind: "booster-box",
  releaseDate: "",
  barcode: "",
  manufacturer: "",
  lengthMm: "",
  widthMm: "",
  heightMm: "",
  grams: "",
  imageUrl: "",
  imageRight: false
};

const STAGES = [
  { id: 1, label: "1 Product identification" },
  { id: 2, label: "2 Package details" },
  { id: 3, label: "3 Review and submit" }
] as const;

function statusLabel(status: string) {
  if (status === "pending") return "Waiting for approval";
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  if (status === "merged") return "Already in the catalogue";
  return status;
}

function recorded(value: string) {
  return value.trim() ? value : "Not recorded";
}

export default function SellerSealedPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"status" | "ok" | "bad">("status");
  const [ready, setReady] = useState(true);
  const [stage, setStage] = useState(1);
  const [proposal, setProposal] = useState(emptyProposal);
  const [preview, setPreview] = useState("");
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [matches, setMatches] = useState<CatalogueHit[]>([]);
  const [listings, setListings] = useState<ListingRow[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [listing, setListing] = useState({ sealedProductId: "", condition: "Factory sealed", price: "", stock: "1", imageUrl: "", sellerBusiness: "private", businessLegalName: "", businessAddress: "", businessContact: "", packedLength: "", packedWidth: "", packedHeight: "", packedGrams: "", cannotStack: false });
  const [catalogue, setCatalogue] = useState<{ id: string; name: string; game: string; set_name: string; language: string }[]>([]);

  const languages = marketLanguages(proposal.game);
  const issues = useMemo(() => sealedProposalIssues({
    ...proposal,
    lengthMm: proposal.lengthMm === "" ? "" : Number(proposal.lengthMm),
    widthMm: proposal.widthMm === "" ? "" : Number(proposal.widthMm),
    heightMm: proposal.heightMm === "" ? "" : Number(proposal.heightMm),
    grams: proposal.grams === "" ? "" : Number(proposal.grams)
  }), [proposal]);
  const issueFor = (field: string) => issues.find((item) => item.field === field)?.message ?? "";
  const photo = preview || displayableImage(proposal.imageUrl) || "";

  async function load(access: string) {
    const response = await fetch("/api/account/sealed", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "Sealed products could not be loaded.");
      setMessageKind("bad");
      return;
    }
    setReady(body.ready !== false);
    setCatalogue(body.catalogue ?? []);
    setListings(body.listings ?? []);
    setSubmissions(body.submissions ?? []);
    if (body.ready === false) {
      setMessage("The sealed catalogue is not installed on this database yet.");
      setMessageKind("bad");
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setToken(data.session.access_token);
      fetch("/api/account/commission", { headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store" }).then(async (response) => {
        const body = await response.json();
        if (response.ok && (body.sellerKind === "private" || body.sellerKind === "business")) {
          setListing((current) => ({ ...current, sellerBusiness: body.sellerKind }));
        }
      }).catch(() => undefined);
      load(data.session.access_token).catch(() => {
        setMessage("Sealed products could not be loaded.");
        setMessageKind("bad");
      });
    }).catch(() => router.replace("/login"));
  }, [router]);

  useEffect(() => () => {
    if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
  }, [preview]);

  function change(next: Partial<typeof emptyProposal>) {
    setProposal((current) => ({ ...current, ...next }));
  }

  async function searchCatalogue(event: FormEvent) {
    event.preventDefault();
    setSearching(true);
    setMessage("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      const response = await fetch(`/api/sealed?${params.toString()}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        setMessage(body.error || "The sealed catalogue could not be searched.");
        setMessageKind("bad");
        setMatches([]);
        return;
      }
      setMatches((body.products ?? []).slice(0, 12));
      setSearched(true);
    } catch {
      setMessage("The sealed catalogue could not be searched.");
      setMessageKind("bad");
      setMatches([]);
    } finally {
      setSearching(false);
    }
  }

  function goTo(next: number) {
    setStage(next);
    setMessage("");
    window.scrollTo(0, 0);
  }

  function continueFromIdentity() {
    const blocked = issues.filter((item) => ["name", "game", "setName", "language", "kind", "edition", "barcode", "releaseDate", "manufacturer"].includes(item.field));
    if (blocked.length) {
      setMessage("Check the highlighted product details before continuing.");
      setMessageKind("bad");
      return;
    }
    goTo(2);
  }

  function continueFromPackage() {
    const blocked = issues.filter((item) => ["lengthMm", "widthMm", "heightMm", "grams", "imageRight"].includes(item.field));
    if (blocked.length) {
      setMessage("Check the highlighted package details before continuing.");
      setMessageKind("bad");
      return;
    }
    goTo(3);
  }

  async function sendProposal(event: FormEvent) {
    event.preventDefault();
    if (issues.length) {
      setMessage("Check the highlighted details before sending this proposal.");
      setMessageKind("bad");
      return;
    }
    setMessage("");
    const response = await fetch("/api/account/sealed", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        action: "propose",
        name: proposal.name,
        game: proposal.game,
        setName: proposal.setName,
        language: proposal.language,
        edition: proposal.edition,
        kind: proposal.kind,
        releaseDate: proposal.releaseDate,
        barcode: proposal.barcode,
        manufacturer: proposal.manufacturer,
        lengthMm: Number(proposal.lengthMm),
        widthMm: Number(proposal.widthMm),
        heightMm: Number(proposal.heightMm),
        grams: Number(proposal.grams),
        imageUrl: proposal.imageUrl,
        imageRight: proposal.imageRight
      })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The proposal could not be sent.");
      setMessageKind("bad");
      return;
    }
    setMessage("Proposal sent. It is not public until the shop approves it.");
    setMessageKind("ok");
    setProposal(emptyProposal);
    setPreview("");
    setStage(1);
    await load(token);
  }

  async function uploadPhoto(file: File, target: "proposal" | "listing") {
    if (target === "proposal") {
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(file));
      change({ imageUrl: "", imageRight: false });
    }
    const form = new FormData();
    form.set("photo", file);
    const response = await fetch("/api/account/photos", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
    const body = await response.json();
    if (!response.ok || !body.url) {
      setMessage(body.error || "The photograph could not be saved.");
      setMessageKind("bad");
      return;
    }
    if (target === "proposal") change({ imageUrl: body.url, imageRight: false });
    else setListing((current) => ({ ...current, imageUrl: body.url }));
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
    setMessageKind(response.ok ? "ok" : "bad");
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
    setMessageKind(response.ok ? "ok" : "bad");
    if (response.ok) await load(token);
  }

  if (!token) {
    return <main className="account sealed-page"><p className="sealed-status" role="status">Checking your account...</p></main>;
  }

  const identityInvalid = (field: string) => stage === 1 && Boolean(issueFor(field)) && (field !== "name" && field !== "setName" && field !== "manufacturer" ? true : Boolean(proposal[field as "name" | "setName" | "manufacturer"]));
  const packageInvalid = (field: string) => stage >= 2 && Boolean(issueFor(field));

  return (
    <main className="account sealed-page">
      <header className="account-top">
        <div>
          <a href="/account">Account</a>
          <h1>Sealed products</h1>
          <p>Search the catalogue, then propose a sealed product for administrator approval. This does not add an individual card printing. Listing a sealed product for sale stays closed. <a href="/account/inventory">Inventory</a> also shows any sealed stock already on this account.</p>
        </div>
      </header>
      {SEALED_TRADING_OPEN ? null : <p className="sealed-status" role="status">{SEALED_TRADING_CLOSED_MESSAGE}</p>}
      {message ? <p className={`sealed-status${messageKind === "bad" ? " is-bad" : messageKind === "ok" ? " is-ok" : ""}`} role={messageKind === "ok" ? "status" : "alert"}>{message}</p> : null}
      {ready ? null : <p className="sealed-status" role="status">Apply the local sealed catalogue migration before proposals can be saved.</p>}

      <nav className="sealed-stages" aria-label="Sealed proposal stages">
        {STAGES.map((item) => (
          <button key={item.id} type="button" className={stage === item.id ? "is-current" : ""} aria-current={stage === item.id ? "step" : undefined} onClick={() => goTo(item.id)}>{item.label}</button>
        ))}
      </nav>

      {stage === 1 ? (
        <section className="account-panel" id="sealed-identify">
          <h2>Product identification</h2>
          <p className="sealed-note">Search the existing sealed catalogue first. If the product is already listed there, it does not need a new proposal. Enter only facts printed on the package. Leave a blank field blank.</p>
          <form className="sealed-search" onSubmit={searchCatalogue}>
            <label>Search the sealed catalogue
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, set, barcode or manufacturer" />
            </label>
            <button type="submit" className="sealed-action" disabled={searching}>{searching ? "Searching…" : "Search catalogue"}</button>
          </form>
          {searched && matches.length === 0 ? <p className="sealed-note">No approved sealed products match that search. You can propose a new product below.</p> : null}
          {matches.length ? (
            <ul className="sealed-matches">
              {matches.map((item) => (
                <li key={item.id} className="sealed-match">
                  <strong>{item.name}</strong>
                  <small>{item.game} · {item.setName} · {item.kindLabel} · {item.language}{item.edition ? ` · ${item.edition}` : ""}</small>
                  <small>{item.manufacturer}{item.barcode ? ` · ${item.barcode}` : ""}</small>
                  <a href={`/sealed/${item.slug}`}>Open catalogue entry</a>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="sealed-fields">
            <label className={identityInvalid("name") || (stage === 1 && !proposal.name.trim() && messageKind === "bad") ? "is-invalid" : ""}>Product name
              <input value={proposal.name} onChange={(event) => change({ name: event.target.value })} required />
              <small>As printed on the package.</small>
            </label>
            <label className={issueFor("game") && messageKind === "bad" ? "is-invalid" : ""}>Game
              <select value={proposal.game} onChange={(event) => change({ game: event.target.value, language: marketLanguages(event.target.value)[0] ?? "English" })}>
                {SALE_GAMES.map((game) => <option key={game} value={game}>{game}</option>)}
              </select>
            </label>
            <label className={identityInvalid("setName") || (stage === 1 && !proposal.setName.trim() && messageKind === "bad") ? "is-invalid" : ""}>Set
              <input value={proposal.setName} onChange={(event) => change({ setName: event.target.value })} required />
              <small>As printed on the package.</small>
            </label>
            <label>Product type
              <select value={proposal.kind} onChange={(event) => change({ kind: event.target.value })}>
                {SEALED_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
              </select>
            </label>
            <label>Language
              <select value={proposal.language} onChange={(event) => change({ language: event.target.value })}>
                {languages.map((language) => <option key={language} value={language}>{language}</option>)}
              </select>
            </label>
            <label className={identityInvalid("manufacturer") || (stage === 1 && !proposal.manufacturer.trim() && messageKind === "bad") ? "is-invalid" : ""}>Manufacturer
              <input value={proposal.manufacturer} onChange={(event) => change({ manufacturer: event.target.value })} required />
              <small>As printed on the package. The shop does not fill this in.</small>
            </label>
          </div>

          <details className="sealed-optional">
            <summary>Optional identification</summary>
            <div className="sealed-fields">
              <label className={issueFor("edition") ? "is-invalid" : ""}>Edition
                <input value={proposal.edition} onChange={(event) => change({ edition: event.target.value })} placeholder="As printed, or leave blank" />
              </label>
              <label className={issueFor("barcode") && proposal.barcode ? "is-invalid" : ""}>Barcode
                <input value={proposal.barcode} onChange={(event) => change({ barcode: event.target.value })} placeholder="Digits only, if printed" />
              </label>
              <label className={issueFor("releaseDate") && proposal.releaseDate ? "is-invalid" : ""}>Release date
                <input type="date" value={proposal.releaseDate} onChange={(event) => change({ releaseDate: event.target.value })} />
                <small>Leave blank if the date is not printed or known.</small>
              </label>
            </div>
          </details>

          <div className="sealed-actions">
            <button type="button" className="sealed-action" onClick={continueFromIdentity}>Continue to package details</button>
          </div>
        </section>
      ) : null}

      {stage === 2 ? (
        <section className="account-panel" id="sealed-package">
          <h2>Package details</h2>
          <p className="sealed-note">Measure the sealed package itself. Enter the length, width and height in millimetres, and the weight in grams. Do not estimate a missing measurement.</p>
          <div className="sealed-fields">
            <label className={packageInvalid("lengthMm") && (proposal.lengthMm !== "" || messageKind === "bad") ? "is-invalid" : ""}>Length mm
              <input inputMode="numeric" value={proposal.lengthMm} onChange={(event) => change({ lengthMm: event.target.value })} required />
            </label>
            <label className={packageInvalid("widthMm") && (proposal.widthMm !== "" || messageKind === "bad") ? "is-invalid" : ""}>Width mm
              <input inputMode="numeric" value={proposal.widthMm} onChange={(event) => change({ widthMm: event.target.value })} required />
            </label>
            <label className={packageInvalid("heightMm") && (proposal.heightMm !== "" || messageKind === "bad") ? "is-invalid" : ""}>Height mm
              <input inputMode="numeric" value={proposal.heightMm} onChange={(event) => change({ heightMm: event.target.value })} required />
            </label>
            <label className={packageInvalid("grams") && (proposal.grams !== "" || messageKind === "bad") ? "is-invalid" : ""}>Weight g
              <input inputMode="numeric" value={proposal.grams} onChange={(event) => change({ grams: event.target.value })} required />
            </label>
          </div>
          <details className="sealed-optional" open={Boolean(photo)}>
            <summary>Optional product photograph</summary>
            <div className={`sealed-photo-field${issueFor("imageRight") ? " is-invalid" : ""}`}>
              <div className="sealed-preview">{photo ? <img src={photo} alt="Product photograph preview" /> : "No photograph yet"}</div>
              <label>Product photograph
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadPhoto(file, "proposal").catch(() => { setMessage("The photograph could not be saved."); setMessageKind("bad"); }); event.currentTarget.value = ""; }} />
                <small>JPG, PNG or WebP, up to 4 MB. A photograph is optional for a catalogue proposal.</small>
              </label>
              {proposal.imageUrl || preview ? (
                <label className="sealed-check">
                  <input type="checkbox" checked={proposal.imageRight} onChange={(event) => change({ imageRight: event.target.checked })} />
                  I have the right to use this image
                </label>
              ) : null}
            </div>
          </details>
          <div className="sealed-actions">
            <button type="button" className="sealed-quiet" onClick={() => goTo(1)}>Back</button>
            <button type="button" className="sealed-action" onClick={continueFromPackage}>Continue to review</button>
          </div>
        </section>
      ) : null}

      {stage === 3 ? (
        <section className="account-panel" id="sealed-review">
          <h2>Review and submit</h2>
          <p className="sealed-note">Check every fact against the package. Missing or invalid information is highlighted. A proposal stays private until an administrator approves it.</p>
          {issues.length ? (
            <div className="sealed-issues" role="alert">
              <strong>This proposal still needs attention.</strong>
              <ul>{issues.map((item) => <li key={`${item.field}-${item.message}`}>{item.message}</li>)}</ul>
            </div>
          ) : <p className="sealed-status is-ok" role="status">The required details are complete. Optional blanks will stay blank.</p>}
          <dl className="sealed-review">
            <div className={issueFor("name") ? "is-invalid" : ""}><dt>Product name</dt><dd>{recorded(proposal.name)}</dd></div>
            <div className={issueFor("game") ? "is-invalid" : ""}><dt>Game</dt><dd>{recorded(proposal.game)}</dd></div>
            <div className={issueFor("setName") ? "is-invalid" : ""}><dt>Set</dt><dd>{recorded(proposal.setName)}</dd></div>
            <div className={issueFor("kind") ? "is-invalid" : ""}><dt>Product type</dt><dd>{sealedKindLabel(proposal.kind)}</dd></div>
            <div className={issueFor("language") ? "is-invalid" : ""}><dt>Language</dt><dd>{recorded(proposal.language)}</dd></div>
            <div className={issueFor("manufacturer") ? "is-invalid" : ""}><dt>Manufacturer</dt><dd>{recorded(proposal.manufacturer)}</dd></div>
            <div className={issueFor("edition") ? "is-invalid" : ""}><dt>Edition</dt><dd>{recorded(proposal.edition)}</dd></div>
            <div className={issueFor("barcode") ? "is-invalid" : ""}><dt>Barcode</dt><dd>{recorded(proposal.barcode)}</dd></div>
            <div className={issueFor("releaseDate") ? "is-invalid" : ""}><dt>Release date</dt><dd>{recorded(proposal.releaseDate)}</dd></div>
            <div className={issueFor("lengthMm") ? "is-invalid" : ""}><dt>Length</dt><dd>{proposal.lengthMm ? `${proposal.lengthMm} mm` : "Not recorded"}</dd></div>
            <div className={issueFor("widthMm") ? "is-invalid" : ""}><dt>Width</dt><dd>{proposal.widthMm ? `${proposal.widthMm} mm` : "Not recorded"}</dd></div>
            <div className={issueFor("heightMm") ? "is-invalid" : ""}><dt>Height</dt><dd>{proposal.heightMm ? `${proposal.heightMm} mm` : "Not recorded"}</dd></div>
            <div className={issueFor("grams") ? "is-invalid" : ""}><dt>Weight</dt><dd>{proposal.grams ? `${proposal.grams} g` : "Not recorded"}</dd></div>
            <div className={issueFor("imageRight") ? "is-invalid" : ""}>
              <dt>Photograph</dt>
              <dd>{photo ? "Photograph attached" : "Not recorded"}{proposal.imageUrl && !proposal.imageRight ? " · permission not confirmed" : ""}</dd>
            </div>
          </dl>
          {photo ? <div className="sealed-preview"><img src={photo} alt="Product photograph preview" /></div> : null}
          <form onSubmit={sendProposal}>
            <div className="sealed-actions">
              <button type="button" className="sealed-quiet" onClick={() => goTo(2)}>Back</button>
              <button type="submit" className="sealed-action" disabled={!ready || issues.length > 0}>Submit for administrator approval</button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="account-panel">
        <h2>Your submissions</h2>
        {submissions.length === 0 ? <p className="sealed-note">No submissions yet.</p> : (
          <ul className="sealed-submissions">
            {submissions.map((item) => (
              <li key={item.id} className="sealed-submission">
                <strong>{item.payload?.name || "Proposal"}</strong>
                <small>{item.payload?.game || "Game not recorded"}{item.payload?.setName ? ` · ${item.payload.setName}` : ""}{item.payload?.kind ? ` · ${sealedKindLabel(item.payload.kind)}` : ""}</small>
                <span>{statusLabel(item.status)}{item.review_note ? ` · ${item.review_note}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {SEALED_TRADING_OPEN ? (
        <section className="account-panel">
          <h2>List an approved product</h2>
          <form className="sealed-fields" onSubmit={sendListing}>
            <label className="sealed-span">Catalogue product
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
            <label className="sealed-check sealed-span"><input type="checkbox" checked={listing.cannotStack} onChange={(event) => setListing({ ...listing, cannotStack: event.target.checked })} /> These cannot be stacked</label>
            <p className="sealed-help sealed-span">Leave the packed size blank to use the catalogue size plus the shop’s mailer and void fill. A measurement has to include your packaging and cannot be smaller than the product.</p>
            <label className="sealed-span">Photograph of the package<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadPhoto(file, "listing").catch(() => { setMessage("The photograph could not be saved."); setMessageKind("bad"); }); }} /></label>
            {listing.imageUrl ? <p className="sealed-span">Photograph saved.</p> : <p className="sealed-span">A photograph is required. The shop does not supply one.</p>}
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
            <button type="submit" className="sealed-action sealed-span">Save listing</button>
          </form>
        </section>
      ) : null}

      <section className="account-panel">
        <h2>Your sealed stock</h2>
        {listings.length === 0 ? <p className="sealed-note">No sealed listings yet.</p> : (
          <ul className="sealed-stock-list">
            {listings.map((row) => (
              <li key={row.id} className="sealed-stock-item">
                {SEALED_TRADING_OPEN ? <StockEditor row={row} onSave={saveStock} /> : <strong>{row.name}</strong>}
                <span>{!SEALED_TRADING_OPEN ? "Not for sale" : row.active ? gbp(row.price_pence) : "Removed"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function StockEditor({ row, onSave }: { row: ListingRow; onSave: (row: ListingRow, price: string, stock: string, condition: string) => Promise<void> }) {
  const [price, setPrice] = useState((row.price_pence / 100).toFixed(2));
  const [stock, setStock] = useState(String(row.stock));
  const [condition, setCondition] = useState(row.condition);
  return (
    <form className="sealed-fields" onSubmit={(event) => { event.preventDefault(); onSave(row, price, stock, condition).catch(() => undefined); }}>
      <strong className="sealed-span">{row.name}</strong>
      <label>Price<input value={price} onChange={(event) => setPrice(event.target.value)} /></label>
      <label>Stock<input value={stock} onChange={(event) => setStock(event.target.value)} /></label>
      <label>Condition
        <select value={condition} onChange={(event) => setCondition(event.target.value)}>
          {SEALED_CONDITIONS.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <button type="submit" className="sealed-action">Save</button>
    </form>
  );
}
