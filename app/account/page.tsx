"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { POKEMON_NOTES, SALE_GAMES, cardLanguage, conditionLabel, conditionNote, conditionsFor, gbp, languagesFor, saleCondition, setMatchesLanguage } from "@/lib/catalog";
import { SEALED_TRADING_CLOSED_MESSAGE, sealedPurchaseBlocked } from "@/lib/sealed";
import { languageLabel } from "@/lib/language-normalise";
import { DELIVERY_PAYOUT_DAYS, MAX_CARD_MESSAGE, MAX_CARD_PENCE, PAYOUT_REVIEW_PENCE, commissionAtRate } from "@/lib/commission";
import { CommissionNotice } from "@/components/commission-notice";
import { LoadingBlock } from "@/components/loading-block";
import { COMMERCIAL_TRADING_CLOSED_MESSAGE, COMMERCIAL_TRADING_OPEN } from "@/lib/trading";
import { PostageRates } from "@/components/postage-rates";
import { RaritySelect } from "@/components/rarity-control";
import { canonicalRarity, rarityChoices } from "@/lib/rarities";
import { LISTING_DRAFT_KEY } from "@/lib/card-scan";
import { CARRIERS } from "@/lib/shipping";
import { confirmedPrintingLabel } from "@/lib/tcgdex";
import { GRADERS, GRADES } from "@/lib/grades";
import { BuyerDashboard } from "@/components/buyer-dashboard";
import { ListingTemplates } from "@/components/listing-templates";
import { SellerAlerts } from "@/components/seller-alerts";
import type { ListingTemplate } from "@/lib/listing-templates";

type Parcel = {
  id: string;
  sellerName: string;
  shipTo?: string;
  addressLines?: string[];
  carrier: string | null;
  trackingNumber: string | null;
  shippedAt: string | null;
  receivedAt: string | null;
  deliveredAt: string | null;
  arrivalAskedAt?: string | null;
  refundedAt: string | null;
  holdKind: string | null;
  holdReason: string | null;
  proceedsPence: number;
  stripeFeePence?: number;
  paid: boolean;
  payoutError: string | null;
  commissionPence?: number;
  createdAt?: string | null;
  items: { name: string; quantity: number; unitPricePence?: number }[];
};
type Listing = {
  id: string;
  name: string;
  game: string;
  condition: string;
  grader?: string | null;
  price_pence: number;
  stock: number;
  active: boolean;
  seller_business?: boolean | null;
  business_legal_name?: string | null;
  business_address?: string | null;
  business_contact?: string | null;
  language?: string | null;
  rarity?: string | null;
  postage_size?: string | null;
  bundle_size?: number | null;
  sku?: string | null;
  paused?: boolean;
};

const BASKET_KEY = "gmtcg-basket";

export default function AccountPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [commissionRateBps, setCommissionRateBps] = useState(350);
  const [sellerClassification, setSellerClassification] = useState("");
  const [sellerKind, setSellerKind] = useState("");
  const [classificationConflict, setClassificationConflict] = useState(false);
  const [discountApproved, setDiscountApproved] = useState(false);
  const [label, setLabel] = useState("");
  const [admin, setAdmin] = useState(false);
  const [listings, setListings] = useState<Listing[]>([]);
  const [sales, setSales] = useState<Parcel[]>([]);
  const [purchases, setPurchases] = useState<Parcel[]>([]);
  const [payoutsConnected, setPayoutsConnected] = useState(false);
  const [payoutsReady, setPayoutsReady] = useState(false);
  const [tracking, setTracking] = useState<Record<string, { carrier: string; number: string }>>({});
  const [holds, setHolds] = useState<Record<string, { kind: string; reason: string }>>({});
  const [message, setMessage] = useState("");
  const [purchaseError, setPurchaseError] = useState("");
  const [purchasesReady, setPurchasesReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [batchGame, setBatchGame] = useState("Pokémon");
  const [batchLanguage, setBatchLanguage] = useState("English");
  const [batchSelling, setBatchSelling] = useState("");
  const [batchLegal, setBatchLegal] = useState("");
  const [batchAddress, setBatchAddress] = useState("");
  const [batchContact, setBatchContact] = useState("");
  const [batchSku, setBatchSku] = useState("");
  const [batchSkuMode, setBatchSkuMode] = useState("each");
  const [frontPhoto, setFrontPhoto] = useState<File | null>(null);
  const [backPhoto, setBackPhoto] = useState<File | null>(null);
  const [frontPreview, setFrontPreview] = useState("");
  const [backPreview, setBackPreview] = useState("");
  const [edits, setEdits] = useState<Record<string, { price: string; stock: string; condition: string; condition_note: string; selling: string; language: string; rarity: string; business_legal_name: string; business_address: string; business_contact: string }>>({});
  const [form, setForm] = useState({
    name: "",
    game: "Pokémon",
    set_name: "",
    card_number: "",
    rarity: "",
    condition: "Near Mint (NM)",
    condition_note: "",
    graded: false,
    grader: "PSA",
    grade: "10",
    cert_number: "",
    price: "",
    stock: "1",
    bundle_size: "1",
    seller_business: "",
    business_legal_name: "",
    business_address: "",
    business_contact: "",
    language: "English",
    catalogue_id: ""
  });
  const [findName, setFindName] = useState("");
  const [findSet, setFindSet] = useState("");
  const [findNumber, setFindNumber] = useState("");
  const [catalogueHits, setCatalogueHits] = useState<{ id: string | null; provider?: string | null; cardId?: string | null; source_id?: string | null; name: string; game: string; set_name: string; card_number: string; rarity: string | null; finish: string; edition: string; language?: string | null }[]>([]);
  const [catalogueNote, setCatalogueNote] = useState("");
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);

  useEffect(() => {
    const raw = sessionStorage.getItem(LISTING_DRAFT_KEY);
    if (!raw) return;
    sessionStorage.removeItem(LISTING_DRAFT_KEY);
    try {
      const draft = JSON.parse(raw) as { purpose?: string; catalogueId?: string; game?: string; name?: string; setName?: string; cardNumber?: string; language?: string; edition?: string; finish?: string; rarity?: string; quantity?: number };
      if (draft.purpose !== "listing") return;
      setForm((current) => ({
        ...current,
        catalogue_id: draft.catalogueId || "",
        game: draft.game || current.game,
        name: draft.name || "",
        set_name: draft.setName || "",
        card_number: draft.cardNumber || "",
        rarity: draft.rarity || "",
        language: draft.language || current.language,
        condition: "",
        price: "",
        stock: String(draft.quantity && draft.quantity > 0 ? draft.quantity : 1)
      }));
      setMessage(`Scanned card filled in. Edition: ${draft.edition || "not recognised"}. Finish: ${draft.finish || "not recognised"}. Choose the condition, price and your own photographs. Nothing is listed until you submit this form.`);
    } catch {
      setMessage("The scanned card could not be prepared. You can still list it by hand.");
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const session = data.session;
      if (!session) {
        router.replace("/login");
        return;
      }
      setToken(session.access_token);
      fetch("/api/account/commission", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" }).then(async (response) => {
        const body = await response.json();
        if (response.ok && Number.isInteger(body.rateBps)) setCommissionRateBps(body.rateBps);
        if (response.ok && typeof body.sellerLabel === "string") setSellerClassification(body.sellerLabel);
        if (response.ok && (body.sellerKind === "private" || body.sellerKind === "business")) {
          setSellerKind(body.sellerKind);
          setForm((current) => current.seller_business ? current : { ...current, seller_business: body.sellerKind });
          setBatchSelling((current) => current || body.sellerKind);
        }
        if (response.ok) setClassificationConflict(body.classificationConflict === true);
        if (response.ok) setDiscountApproved(body.discountApproved === true);
      }).catch(() => undefined);
      const display = session.user.user_metadata?.display_name;
      setLabel(typeof display === "string" && display.trim() ? display.trim() : session.user.email ?? "Your account");
      const access = await fetch("/api/admin/check", { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (access.ok) {
        const body = await access.json();
        setAdmin(Boolean(body.admin));
      }
      setReady(true);
      const sessionId = new URLSearchParams(window.location.search).get("session_id");
      if (sessionId) {
        const confirmed = await fetch("/api/checkout/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ sessionId })
        });
        if (confirmed.ok) localStorage.removeItem(BASKET_KEY);
      }
      await refresh(session.access_token);
    }).catch(() => {
      setMessage("Your account could not be loaded. Refresh the page.");
      setReady(true);
    });
  }, [router]);

  useEffect(() => {
    if (!token) return;
    const due = [...sales, ...purchases].flatMap((parcel) => {
      if (parcel.paid || parcel.refundedAt || parcel.holdKind) return [];
      if (parcel.receivedAt) return [new Date(parcel.receivedAt).getTime() + 60 * 60 * 1000];
      if (parcel.deliveredAt) return [new Date(parcel.deliveredAt).getTime() + 2 * 24 * 60 * 60 * 1000];
      return [];
    }).filter((time) => time > Date.now());
    const next = due.sort((a, b) => a - b)[0];
    if (!next) return;
    const timer = window.setTimeout(() => { void refresh(token); }, Math.min(next - Date.now() + 2000, 2_147_000_000));
    return () => window.clearTimeout(timer);
  }, [sales, purchases, token]);

  async function refresh(accessToken: string) {
    try {
      const response = await fetch("/api/account/listings", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store"
      });
      const body = await response.json();
      if (response.ok) setListings(body.listings ?? []);
      else setMessage(body.error || "Listings could not be loaded.");
      const parcels = await fetch("/api/account/shipments", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store"
      });
      const parcelBody = await parcels.json();
      if (parcels.ok) {
        setSales(parcelBody.sales ?? []);
        setPurchases(parcelBody.purchases ?? []);
        setPurchaseError("");
        setPurchasesReady(true);
        setPayoutsConnected(Boolean(parcelBody.payoutsConnected));
        setPayoutsReady(Boolean(parcelBody.payoutsReady));
      } else {
        setPurchaseError(parcelBody.error || "Purchases could not be loaded.");
        setPurchasesReady(true);
        setMessage(parcelBody.error || "Parcels could not be loaded.");
      }
    } catch {
      setMessage("Your account could not be loaded. Refresh the page.");
    }
  }

  async function uploadPhoto(file: File) {
    const upload = new FormData();
    upload.set("photo", file);
    const photoResponse = await fetch("/api/account/photos", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: upload
    });
    const photoBody = await photoResponse.json();
    if (!photoResponse.ok) throw new Error(photoBody.error || "The photo could not be uploaded.");
    return String(photoBody.url ?? "");
  }

  async function uploadBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("batch");
    const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
    if (!file) {
      setMessage("Choose the CSV file.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("game", batchGame);
      body.set("language", batchLanguage);
      body.set("seller_business", batchSelling);
      body.set("business_legal_name", batchLegal);
      body.set("business_address", batchAddress);
      body.set("business_contact", batchContact);
      body.set("sku", batchSku);
      body.set("sku_mode", batchSkuMode);
      const response = await fetch("/api/account/listings/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body
      });
      const result = await response.json();
      const skipped = Array.isArray(result.skipped) ? result.skipped as { row: number; message: string }[] : [];
      const notes = skipped.slice(0, 6).map((item) => `Row ${item.row}: ${item.message}`).join(" ");
      if (!response.ok) throw new Error(notes ? `${result.error} ${notes}` : result.error || "The batch could not be listed.");
      const updated = Number(result.updated ?? 0);
      const added = Number(result.saved ?? 0) - updated;
      const summary = updated ? `Updated ${updated} from their SKU${added > 0 ? ` and listed ${added} new cards` : ""}.` : `Listed ${result.saved} cards.`;
      setMessage([summary, notes, result.error].filter(Boolean).join(" "));
      if (input instanceof HTMLInputElement) input.value = "";
      setBatchSku("");
      await refresh(token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The batch could not be listed.");
    } finally {
      setSaving(false);
    }
  }

  async function createListing(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      let imageUrl = "";
      let backImageUrl = "";
      if (!frontPhoto || !backPhoto) throw new Error("Add a photo of the front and the back.");
      const asked = priceSplit(form.price);
      if (asked && asked.net + asked.fee > MAX_CARD_PENCE) throw new Error(MAX_CARD_MESSAGE);
      imageUrl = await uploadPhoto(frontPhoto);
      backImageUrl = await uploadPhoto(backPhoto);
      const response = await fetch("/api/account/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...form, stock: Number(form.stock), image_url: imageUrl, back_image_url: backImageUrl, confirm_duplicate: confirmDuplicate })
      });
      const body = await response.json();
      if (response.status === 409) {
        setConfirmDuplicate(true);
        throw new Error(`${body.error || "This listing matches an existing printing."} Submit again to keep both listings separate.`);
      }
      if (!response.ok) throw new Error(body.error || "Listing could not be saved.");
      setConfirmDuplicate(false);
      setForm({ ...form, name: "", set_name: "", card_number: "", rarity: "", cert_number: "", price: "", bundle_size: "1", catalogue_id: "" });
      setFindName("");
      setFindSet("");
      setFindNumber("");
      setCatalogueHits([]);
      setCatalogueNote("");
      setFrontPhoto(null);
      setBackPhoto(null);
      setFrontPreview("");
      setBackPreview("");
      setMessage("Listing is live on the market.");
      await refresh(token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Listing could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function searchCatalogue() {
    setCatalogueNote("");
    const params = new URLSearchParams({ game: form.game, name: findName, set: findSet, number: findNumber, language: form.language });
    const response = await fetch(`/api/catalogue?${params.toString()}`);
    const body = await response.json();
    if (!response.ok) {
      setCatalogueHits([]);
      setCatalogueNote(body.error || "The catalogue could not be searched.");
      return;
    }
    const cards = Array.isArray(body.cards) ? body.cards : [];
    setCatalogueHits(cards);
    setCatalogueNote(cards.length ? (body.providerError ? "Cached cards are shown. The card provider could not be reached." : "") : body.manual ? "This game has no catalogue provider yet. Enter the name, set and number yourself." : body.ready === false ? "The catalogue is not switched on yet. You can still list the card." : "No card matches. You can request it, or list this copy anyway.");
  }

  function applyCatalogue(card: { id: string; name: string; game: string; set_name: string; card_number: string; rarity: string | null; language?: string | null; finish?: string | null; source_id?: string | null }) {
    const recorded = languagesFor(card.game).find((item) => item === card.language) ?? null;
    setForm({
      ...form,
      catalogue_id: recorded ? card.id : "",
      name: card.name,
      game: card.game,
      set_name: card.set_name,
      card_number: card.card_number,
      rarity: card.rarity || "",
      language: recorded ?? form.language
    });
    setCatalogueHits([]);
    const printing = confirmedPrintingLabel(card.finish, card.source_id);
    setCatalogueNote(recorded
      ? `${card.name} selected in ${recorded}. Finish: ${printing}. Add your price, condition and photos. The catalogue does not change those.`
      : "That catalogue card has no language yet, so it was not attached. You can still list your copy.");
  }

  async function chooseCatalogue(card: { id: string | null; provider?: string | null; cardId?: string | null; name: string; game: string; set_name: string; card_number: string; rarity: string | null; language?: string | null }) {
    if (card.id) {
      applyCatalogue({ ...card, id: card.id });
      return;
    }
    setCatalogueNote("Importing that card into the catalogue.");
    const response = await fetch("/api/catalogue/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ provider: card.provider, cardId: card.cardId, language: card.language || form.language })
    });
    const body = await response.json();
    if (!response.ok) {
      setCatalogueNote(body.error || "That card could not be imported.");
      return;
    }
    const imported = Array.isArray(body.cards) ? body.cards : [];
    if (imported.length > 1) {
      setCatalogueHits(imported);
      setCatalogueNote("Choose the printing. Each printing is kept separately.");
      return;
    }
    if (imported[0]?.id) applyCatalogue(imported[0]);
  }

  async function requestCatalogue() {
    setCatalogueNote("");
    const response = await fetch("/api/catalogue/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        game: form.game,
        name: form.name,
        set_name: form.set_name,
        card_number: form.card_number,
        rarity: form.rarity,
        product_type: Number(form.bundle_size) > 1 ? "bundle" : "single",
        language: form.language
      })
    });
    const body = await response.json();
    setCatalogueNote(response.ok ? "Request sent. The shop will check it before it joins the catalogue." : body.error || "That request could not be sent.");
  }

  function listingDraft(listing: Listing) {
    return edits[listing.id] ?? {
      price: (listing.price_pence / 100).toFixed(2),
      stock: String(listing.stock),
      condition: saleCondition(listing.condition, listing.game) ?? conditionLabel(listing.condition),
      condition_note: conditionNote(listing.condition),
      selling: listing.seller_business ? "business" : "private",
      language: languageLabel(listing.language) ?? "",
      business_legal_name: listing.business_legal_name ?? "",
      business_address: listing.business_address ?? "",
      business_contact: listing.business_contact ?? "",
      rarity: listing.rarity ?? ""
    };
  }

  function rawListing(listing: Listing) {
    return !listing.grader && saleCondition(listing.condition) != null;
  }

  async function saveListing(listing: Listing) {
    const draft = listingDraft(listing);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/account/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ price: draft.price, stock: Number(draft.stock), condition: draft.condition, condition_note: draft.condition_note, seller_business: draft.selling, language: draft.language, business_legal_name: draft.business_legal_name, business_address: draft.business_address, business_contact: draft.business_contact, rarity: draft.rarity })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Listing could not be updated.");
      setEdits((current) => {
        const next = { ...current };
        delete next[listing.id];
        return next;
      });
      setMessage("Listing updated.");
      await refresh(token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Listing could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function removeListing(id: string) {
    const response = await fetch(`/api/account/listings/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "Listing could not be removed.");
      return;
    }
    await refresh(token);
  }

  function priceSplit(price: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(price)) return null;
  const [pounds, pennies = ""] = price.split(".");
  const pence = Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
  const fee = commissionAtRate(pence, commissionRateBps);
  return { fee, net: pence - fee };
}

function SetField({ game, language, value, onChange }: { game: string; language: string; value: string; onChange: (value: string) => void }) {
  const [known, setKnown] = useState<string[] | null>(null);
  const [custom, setCustom] = useState(false);
  useEffect(() => {
    let active = true;
    setCustom(false);
    setKnown(null);
    fetch(`/api/sets?game=${encodeURIComponent(game)}`)
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        setKnown(Array.isArray(data.sets) ? data.sets.filter((set: unknown) => typeof set === "string") : []);
      })
      .catch(() => {
        if (active) setKnown([]);
      });
    return () => { active = false; };
  }, [game]);
  const visible = (known ?? []).filter((name) => setMatchesLanguage(name, language, languagesFor(game)));
  useEffect(() => {
    if (!known || !value || !known.includes(value)) return;
    if (setMatchesLanguage(value, language, languagesFor(game))) return;
    onChange("");
  }, [known, language, game, value, onChange]);
  if (known === null) return <label>Set<input value={value} disabled placeholder="Loading sets" /></label>;
  if (visible.length === 0) {
    return <label>Set<input value={value} onChange={(event) => onChange(event.target.value)} required /></label>;
  }
  const listed = visible.includes(value);
  return (
    <>
      <label>Set
        <select
          value={custom ? "__custom" : listed ? value : ""}
          onChange={(event) => {
            if (event.target.value === "__custom") {
              setCustom(true);
              if (listed) onChange("");
              return;
            }
            setCustom(false);
            onChange(event.target.value);
          }}
          required={!custom}
        >
          <option value="">Choose a set</option>
          {visible.map((set) => <option key={set}>{set}</option>)}
          <option value="__custom">A set that is not in this list</option>
        </select>
      </label>
      {custom && (
        <label>Set name<input value={value} onChange={(event) => onChange(event.target.value)} required placeholder="Type the set name" /></label>
      )}
    </>
  );
}

function needsLabel(parcel: Parcel) {
  return !parcel.trackingNumber && !parcel.refundedAt && !parcel.holdKind;
}

function labelLines(parcel: Parcel) {
  if (parcel.addressLines && parcel.addressLines.length > 0) return parcel.addressLines;
  return (parcel.shipTo ?? "").split(", ").map((line) => line.trim()).filter(Boolean);
}

function parcelRef(parcel: Parcel) {
  return parcel.id.replace(/-/g, "").slice(0, 6).toUpperCase();
}

function escapeLabel(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character] ?? character));
}

function money(pence: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
}

function openPrint(title: string, body: string, style: string) {
  const sheet = window.open("", "_blank", "noopener,noreferrer");
  if (!sheet) return false;
  sheet.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><style>
    body { margin: 0; background: #fff; color: #111; font-family: Arial, sans-serif; }
    h1 { font-size: 16px; margin: 0 0 12px; }
    @media print { body { padding: 0; } h1 { display: none; } }
    ${style}
  </style></head><body><h1>${title}</h1>${body}<script>window.addEventListener("load", () => window.print());</script></body></html>`);
  sheet.document.close();
  return true;
}

function printLabels(parcels: Parcel[]) {
  const labels = parcels.map((parcel) => {
    const lines = labelLines(parcel).map((line) => escapeLabel(line)).join("<br>");
    return `<section class="label"><p class="kind">GrandmasterTCG</p><p class="to">${lines || "No delivery address on this order"}</p><p class="ref">Ref ${escapeLabel(parcelRef(parcel))}</p></section>`;
  }).join("");
  return openPrint("Address labels", `<div class="sheet">${labels}</div>`, `
    .sheet { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .label { background: #fff; color: #111; border: 1px dashed #222; min-height: 150px; padding: 16px; break-inside: avoid; page-break-inside: avoid; }
    .kind { margin: 0 0 10px; font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; }
    .to { margin: 0; font-size: 18px; line-height: 1.35; }
    .ref { margin: 14px 0 0; font-size: 12px; letter-spacing: 0.04em; }
    @media (max-width: 700px) { .sheet { grid-template-columns: 1fr; } }
  `);
}

function printInvoices(parcels: Parcel[]) {
  const invoices = parcels.map((parcel) => {
    const lines = labelLines(parcel).map((line) => escapeLabel(line)).join("<br>");
    const cards = parcel.items.reduce((sum, item) => sum + (item.unitPricePence ?? 0) * item.quantity, 0);
    const postage = parcel.proceedsPence + (parcel.commissionPence ?? 0) - cards;
    const rows = parcel.items.map((item) => {
      const line = (item.unitPricePence ?? 0) * item.quantity;
      return `<tr><td>${escapeLabel(item.name)}</td><td>${item.quantity}</td><td>${escapeLabel(money(item.unitPricePence ?? 0))}</td><td>${escapeLabel(money(line))}</td></tr>`;
    }).join("");
    const when = parcel.createdAt ? new Date(parcel.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
    const postageRow = postage > 0 ? `<tr><td colspan="3">Postage</td><td>${escapeLabel(money(postage))}</td></tr>` : "";
    return `<article class="invoice"><p class="kind">GrandmasterTCG</p><h2>Invoice</h2><p class="meta">Ref ${escapeLabel(parcelRef(parcel))} · ${escapeLabel(parcel.sellerName)}${when ? ` · ${escapeLabel(when)}` : ""}</p><p class="to">${lines || "No delivery address on this order"}</p><table><thead><tr><th>Card</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${rows || "<tr><td colspan=\"4\">Cards</td></tr>"}${postageRow}<tr class="sum"><td colspan="3">Total</td><td>${escapeLabel(money(cards + Math.max(postage, 0)))}</td></tr></tbody></table></article>`;
  }).join("");
  return openPrint("Invoices", invoices, `
    .invoice { background: #fff; color: #111; max-width: 680px; margin: 0 auto 24px; padding: 8px 4px 20px; break-after: page; page-break-after: always; }
    .kind { margin: 0 0 8px; font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; }
    h2 { margin: 0 0 6px; font-size: 28px; }
    .meta, .to { margin: 0 0 14px; line-height: 1.4; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #ddd; }
    th:nth-child(n+2), td:nth-child(n+2) { text-align: right; }
    .sum td { font-weight: 700; border-bottom: 0; }
  `);
}

function canUndo(parcel: Parcel) {
  if (!parcel.receivedAt || parcel.paid || parcel.refundedAt) return false;
  return Date.now() - new Date(parcel.receivedAt).getTime() < 60 * 60 * 1000;
}

function needsShopApproval(parcel: Parcel) {
  const cards = parcel.items.reduce((sum, item) => sum + (item.unitPricePence ?? 0) * item.quantity, 0);
  return cards > PAYOUT_REVIEW_PENCE;
}

async function parcelAction(id: string, action: "ship" | "receive" | "undo", carrier?: string, trackingNumber?: string) {
    const response = await fetch(`/api/account/shipments/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, carrier, trackingNumber })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "That parcel could not be updated.");
      return;
    }
    setMessage(body.message || (action === "ship" ? `Tracking saved. You are paid when the buyer confirms, or ${DELIVERY_PAYOUT_DAYS} days after the courier shows it delivered. A parcel over £500 also waits for the shop to approve it.` : action === "undo" ? "Confirmation removed." : "Marked as received."));
    await refresh(token);
  }

  function payOn(deliveredAt: string | null) {
    if (!deliveredAt) return "";
    return new Date(new Date(deliveredAt).getTime() + DELIVERY_PAYOUT_DAYS * 24 * 60 * 60 * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  }

  function saleStatus(parcel: Parcel) {
    if (parcel.refundedAt) return "Refunded to the buyer.";
    if (parcel.holdKind === "unposted") return "No tracking number within 5 days. The buyer is refunded automatically.";
    if (parcel.holdKind === "oversold") return "This card sold out before payment finished. The buyer is refunded automatically.";
    if (parcel.holdKind === "refund") return `Buyer requested a refund. ${parcel.holdReason || ""}`;
    if (parcel.holdKind) return `Buyer opened a dispute. ${parcel.holdReason || ""}`;
    if (needsShopApproval(parcel) && !parcel.paid) return `This parcel is over £500. The shop has to approve it. You are still paid an hour after the buyer confirms, or ${DELIVERY_PAYOUT_DAYS} days after delivery.`;
    if (parcel.paid && parcel.receivedAt) return "Buyer received it. Paid out.";
    if (parcel.paid && parcel.deliveredAt) return `Paid out ${DELIVERY_PAYOUT_DAYS} days after the courier showed it delivered.`;
    if (parcel.paid && parcel.arrivalAskedAt) return "Paid out after the shop checked this parcel.";
    if (parcel.paid) return "Paid out.";
    if (parcel.receivedAt) return "Buyer confirmed receipt. Paid about an hour later, unless they undo it.";
    if (parcel.deliveredAt) return `Courier shows this delivered. Pays on ${payOn(parcel.deliveredAt)} unless the buyer disputes or requests a refund.`;
    if (parcel.arrivalAskedAt) return "The buyer has been asked if this arrived. The seller is not paid until the buyer confirms, the courier shows a delivery, or the shop checks it.";
    if (parcel.trackingNumber) return `Posted by ${parcel.carrier}: ${parcel.trackingNumber}. Paid when the buyer confirms, or ${DELIVERY_PAYOUT_DAYS} days after the courier shows it delivered.`;
    return "Needs a tracking number within 5 days of payment.";
  }

  async function openHold(id: string) {
    const entry = holds[id] ?? { kind: "dispute", reason: "" };
    const response = await fetch(`/api/account/shipments/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "hold", kind: entry.kind, reason: entry.reason })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "That request could not be saved.");
      return;
    }
    setMessage(body.message || "The payout is on hold.");
    await refresh(token);
  }

  async function connectPayouts() {
    const response = await fetch("/api/account/connect", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();
    if (!response.ok || !body.url) {
      setMessage(body.error || "Stripe payouts could not be started.");
      return;
    }
    window.location.href = body.url;
  }

  async function signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      router.push("/");
    } catch {
      setMessage("Sign-out failed. Check your connection and try again.");
    }
  }

  if (!ready) return <main className="account"><LoadingBlock label="Checking your account." /></main>;

  return (
    <main className="account">
      <header className="account-top">
        <div>
          <a href="/">GrandmasterTCG</a>
          <h1>{label}</h1>
          <BuyerDashboard ready={purchasesReady} purchaseCount={purchases.length} purchaseError={purchaseError} />
          <p>Buy from the market, and sell cards under this name. <CommissionNotice kind="seller" /> Read the <a href="/terms">terms for sellers</a> and the <a href="/fees">fees</a> before you list a card.</p>
          {sellerClassification ? <p>This shop is classified as {sellerClassification.toLowerCase()}. {discountApproved ? "A discounted business commission is approved for this shop." : "A discounted business commission is not approved for this shop."} Discount approval does not change the legal classification.{classificationConflict ? " One or more listings use a different seller type from this shop classification. Public pages use the shop classification." : ""}</p> : null}
          {!COMMERCIAL_TRADING_OPEN ? <p className="mk-banner" role="status">{COMMERCIAL_TRADING_CLOSED_MESSAGE}</p> : null}
          <nav className="account-nav" aria-label="Seller tools">
            <a href="/account/collection">Collection</a>
            <a href="/account/scan" onClick={openScanner}>Scan a card</a>
            <a href="/account/collection?tab=Wishlist">Wishlist</a>
            <a href="/account/offers">Offers</a>
            <a href="/account/messages">Messages</a>
            <a href="/account/reviews">Reviews</a>
            <a href="/account/orders">Orders</a>
            <a href="/account/cases">Protection cases</a>
            <a href="/account/notifications">Notifications</a>
            <a href="/account/inventory">Inventory</a>
            <a href="/account#listing-templates">Listing templates</a>
            <a href="/account/bulk">Bulk upload</a>
            <a href="/account/sealed">Sealed products</a>
            <a href="/#market">Market</a>
            <a href="/account/analytics">Sales reports</a>
            <a href="/account/security">Authenticator</a>
            <a href="/support">Support centre</a>
          </nav>
        </div>
        <div>
          {admin && <a href="/admin">Shop admin</a>}
          <button type="button" onClick={signOut}>Sign out</button>
        </div>
      </header>
      {message && <p className="join-error" role="status">{message}</p>}
      <section className="account-panel parcel-panel">
        <h2>Payouts and parcels</h2>
        <p>Every sale must be posted with tracking within 5 days of payment. If it is not, the buyer is refunded and you are not paid. Once the number is saved, you and the buyer can both open Track parcel and follow where it is. A buyer cannot pay you until Stripe has confirmed your identity and bank account. Stripe pays the seller an hour after the buyer presses “I received this”, or {DELIVERY_PAYOUT_DAYS} days after the courier shows the parcel delivered. A parcel whose cards are over £500 also needs the shop to approve it, and that approval still waits for the same timer. If there is still no delivery scan after 7 days, the buyer is asked once. The seller is not paid because the buyer stays silent. A dispute or refund request holds that payout until the shop decides it. A legal refund or chargeback after you have been paid is taken back from your Stripe balance. If that money is already in your bank, Stripe debits the bank account. If it does not come back, the shop takes it from your next payout and new listings stay off until it is repaid. Stripe's chargeback fee is shared across the parcels in that payment and taken from the next payout. If Stripe returns the fee before then, it is not kept. Your 3.5% fee stays with the shop.</p>
        <button type="button" onClick={connectPayouts}>{payoutsConnected ? "Open Stripe payouts" : "Set up Stripe payouts"}</button>
        <div className="parcel-head">
          <h3>Sales to post</h3>
          {sales.some(needsLabel) && (
            <div className="parcel-actions">
              <button type="button" onClick={() => { if (!printLabels(sales.filter(needsLabel))) setMessage("Allow pop-up windows to print."); }}>Print labels</button>
              <button type="button" onClick={() => { if (!printInvoices(sales.filter(needsLabel))) setMessage("Allow pop-up windows to print."); }}>Print invoices</button>
            </div>
          )}
        </div>
        {sales.length === 0 ? <p>No paid sales waiting.</p> : sales.map((parcel) => (
          <article className="my-listing" key={parcel.id}>
            <div>
              <strong>{parcel.items.map((item) => `${item.quantity} × ${item.name}`).join(", ") || "Cards"}</strong>
              {parcel.shipTo && <span>Ship to {parcel.shipTo}</span>}
              <span>{saleStatus(parcel)}</span>
              {parcel.payoutError && <span>{parcel.payoutError}</span>}
              {parcel.trackingNumber && <a href={`/account/parcels/${parcel.id}`}>Track parcel</a>}
            </div>
            <div>
              <b>{gbp(parcel.proceedsPence)}</b>
              {(parcel.stripeFeePence ?? 0) > 0 && <span>Card fee {gbp(parcel.stripeFeePence ?? 0)}</span>}
              {needsLabel(parcel) && (
                <div className="parcel-print">
                  <button type="button" onClick={() => { if (!printLabels([parcel])) setMessage("Allow pop-up windows to print."); }}>Print label</button>
                  <button type="button" onClick={() => { if (!printInvoices([parcel])) setMessage("Allow pop-up windows to print."); }}>Print invoice</button>
                </div>
              )}
              {!parcel.receivedAt && !parcel.refundedAt && (
                <form className="track-form" onSubmit={(event) => { event.preventDefault(); const entry = tracking[parcel.id] ?? { carrier: parcel.carrier || "Royal Mail", number: parcel.trackingNumber || "" }; parcelAction(parcel.id, "ship", entry.carrier, entry.number); }}>
                  <select value={tracking[parcel.id]?.carrier ?? parcel.carrier ?? "Royal Mail"} onChange={(event) => setTracking({ ...tracking, [parcel.id]: { carrier: event.target.value, number: tracking[parcel.id]?.number ?? parcel.trackingNumber ?? "" } })}>
                    {CARRIERS.map((item) => <option key={item}>{item}</option>)}
                  </select>
                  <input placeholder="Tracking number" value={tracking[parcel.id]?.number ?? parcel.trackingNumber ?? ""} onChange={(event) => setTracking({ ...tracking, [parcel.id]: { carrier: tracking[parcel.id]?.carrier ?? parcel.carrier ?? "Royal Mail", number: event.target.value } })} required />
                  <button type="submit">{parcel.trackingNumber ? "Update tracking" : "Mark posted"}</button>
                </form>
              )}
            </div>
          </article>
        ))}
        <h3>Purchases</h3>
        {!purchasesReady ? <p>Loading your order history.</p> : purchaseError ? <p className="mk-empty" role="alert">{purchaseError}</p> : purchases.length === 0 ? <p className="mk-empty">No paid purchases yet.</p> : purchases.map((parcel) => (
          <article className="my-listing" key={parcel.id}>
            <div>
              <strong>{parcel.items.map((item) => `${item.quantity} × ${item.name}`).join(", ") || "Cards"}</strong>
              <span>{parcel.sellerName} · {parcel.trackingNumber ? `${parcel.carrier} ${parcel.trackingNumber}` : "Waiting for tracking"}</span>
              {parcel.refundedAt ? <span>Refunded to your card.</span> : parcel.holdKind === "unposted" ? <span>No tracking was added within 5 days. The refund is going back to your card.</span> : parcel.holdKind === "oversold" ? <span>This card sold out before payment finished. The refund is going back to your card.</span> : parcel.holdKind ? <span>{parcel.holdKind === "refund" ? "Refund requested. The seller is not paid while the shop looks at this." : "Dispute open. The seller is not paid while the shop looks at this."} {parcel.holdReason}</span> : needsShopApproval(parcel) ? <span>This parcel is over £500. The shop has to approve it, and the seller is still paid an hour after you confirm or {DELIVERY_PAYOUT_DAYS} days after delivery.</span> : parcel.paid ? <span>{parcel.receivedAt ? "Received. The seller has been paid." : parcel.deliveredAt ? `The seller was paid ${DELIVERY_PAYOUT_DAYS} days after the courier showed it delivered.` : "The seller has been paid."}</span> : parcel.receivedAt ? <span>You confirmed this. You can undo it for an hour. The seller is paid after that.</span> : parcel.deliveredAt ? <span>The courier shows this delivered. The seller is paid on {payOn(parcel.deliveredAt)} unless you dispute or request a refund.</span> : parcel.arrivalAskedAt ? <span>The courier has not shown a delivery. Confirm it if it has arrived, or dispute it if it has not. The seller is not paid while you stay silent.</span> : parcel.trackingNumber ? <span>The seller is paid when you confirm, or {DELIVERY_PAYOUT_DAYS} days after the courier shows it delivered.</span> : <span>Waiting for tracking. The seller has 5 days from payment to add it.</span>}
            </div>
            {parcel.trackingNumber && <a href={`/account/parcels/${parcel.id}`}>Track parcel</a>}
            {parcel.paid && !parcel.refundedAt && <span>Paying the seller does not remove a legal right. Email <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a> to cancel a business sale or reject a faulty card.</span>}
            {!parcel.paid && !parcel.refundedAt && !parcel.holdKind && parcel.trackingNumber && !parcel.receivedAt && <button type="button" onClick={() => parcelAction(parcel.id, "receive")}>I received this</button>}
            {canUndo(parcel) && <button type="button" onClick={() => parcelAction(parcel.id, "undo")}>Undo</button>}
            {!parcel.paid && !parcel.refundedAt && !parcel.holdKind && (
              <form className="track-form" onSubmit={(event) => { event.preventDefault(); openHold(parcel.id); }}>
                <select value={holds[parcel.id]?.kind ?? "dispute"} onChange={(event) => setHolds({ ...holds, [parcel.id]: { kind: event.target.value, reason: holds[parcel.id]?.reason ?? "" } })}>
                  <option value="dispute">Dispute</option>
                  <option value="refund">Refund</option>
                </select>
                <input placeholder="What is wrong with this order?" value={holds[parcel.id]?.reason ?? ""} onChange={(event) => setHolds({ ...holds, [parcel.id]: { kind: holds[parcel.id]?.kind ?? "dispute", reason: event.target.value } })} required minLength={8} maxLength={500} />
                <button type="submit">Hold the payout</button>
              </form>
            )}
            {parcel.receivedAt && !parcel.paid && !parcel.holdKind && !canUndo(parcel) && <span>Received</span>}
          </article>
        ))}
      </section>
      {token ? <SellerAlerts token={token} /> : null}
      <div id="listing-templates">
        {token ? <ListingTemplates token={token} game={form.game} onApply={(template: ListingTemplate) => {
          setForm((current) => ({
            ...current,
            game: template.game || current.game,
            language: template.language || current.language,
            condition: template.condition && template.condition !== "Graded" ? template.condition : current.condition,
            rarity: template.rarity || current.rarity,
            price: template.pricePence != null ? (template.pricePence / 100).toFixed(2) : current.price,
            stock: template.stock != null ? String(template.stock) : current.stock
          }));
          setMessage(`Template ${template.name} applied. Card identity was left unchanged.`);
        }} /> : null}
      </div>
      <div className="account-grid">
        <section className="account-panel">
          <h2>Sell a card</h2>
          <ol className="seller-steps">
            <li><strong>Account.</strong> You are signed in{label ? ` as ${label}` : ""}.</li>
            <li><strong>Payouts.</strong> {payoutsReady ? "Stripe has confirmed this account for payouts." : "Set up Stripe payouts and finish the identity and bank check before a buyer can pay."}</li>
            <li><strong>First listing.</strong> {listings.length > 0 ? `${listings.length} listing${listings.length === 1 ? "" : "s"} on this account.` : "Create a listing with the form below. It is not published until you submit it."}</li>
          </ol>
          {!payoutsReady && <p>Set up Stripe payouts and finish the identity and bank check before a buyer can pay for a card you list.</p>}
          <form className="sell-form" onSubmit={createListing}>
            <fieldset>
            <legend>Catalogue</legend>
            <label>Catalogue card name<input value={findName} onChange={(event) => setFindName(event.target.value)} placeholder="Card name" /></label>
            <label>Catalogue set<input value={findSet} onChange={(event) => setFindSet(event.target.value)} placeholder="Set name" /></label>
            <label>Catalogue number<input value={findNumber} onChange={(event) => setFindNumber(event.target.value)} placeholder="Collector number" /></label>
            <button type="button" onClick={searchCatalogue}>Search catalogue</button>
            {catalogueHits.map((card) => (
              <button type="button" key={card.id || card.cardId} onClick={() => chooseCatalogue(card)}>{card.name} · {card.set_name} · {card.card_number}{card.language ? ` · ${card.language}` : ""}{card.id ? ` · ${confirmedPrintingLabel(card.finish, card.source_id)}` : ""}{card.id ? "" : " · Import"}</button>
            ))}
            {catalogueNote && <p role="status">{catalogueNote}</p>}
            </fieldset>
            <fieldset>
            <legend>Card</legend>
            <label>Card name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value, catalogue_id: "" })} required /></label>
            <label>Game
              <select value={form.game} onChange={(event) => {
                const game = event.target.value;
                const options = languagesFor(game);
                const conditions = conditionsFor(game);
                setForm({
                  ...form,
                  game,
                  language: options.includes(form.language) ? form.language : (options[0] ?? "English"),
                  condition: conditions.includes(form.condition) ? form.condition : "Near Mint (NM)",
                  condition_note: game === "Pokémon" ? form.condition_note : "",
                  set_name: "",
                  catalogue_id: ""
                });
              }}>
                {SALE_GAMES.map((game) => <option key={game}>{game}</option>)}
              </select>
            </label>
            {languagesFor(form.game).length > 1 && (
              <label>Language
                <select value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value, catalogue_id: "" })}>
                  {languagesFor(form.game).map((language) => <option key={language}>{language}</option>)}
                </select>
              </label>
            )}
            <SetField game={form.game} language={form.language} value={form.set_name} onChange={(set_name) => setForm({ ...form, set_name, catalogue_id: "" })} />
            <label>Number<input value={form.card_number} onChange={(event) => setForm({ ...form, card_number: event.target.value, catalogue_id: "" })} /></label>
            <button type="button" onClick={requestCatalogue}>Request this card for the catalogue</button>
            <RaritySelect game={form.game} value={form.rarity} onChange={(rarity) => setForm({ ...form, rarity })} />
            <label className="check-row"><input type="checkbox" checked={form.graded} onChange={(event) => setForm({ ...form, graded: event.target.checked, stock: event.target.checked ? "1" : form.stock })} /> This card is graded</label>
            {form.graded ? (
              <>
                <label>Grading company
                  <select value={form.grader} onChange={(event) => setForm({ ...form, grader: event.target.value })}>
                    {GRADERS.map((grader) => <option key={grader}>{grader}</option>)}
                  </select>
                </label>
                <label>Grade
                  <select value={form.grade} onChange={(event) => setForm({ ...form, grade: event.target.value })}>
                    {GRADES.map((grade) => <option key={grade}>{grade}</option>)}
                  </select>
                </label>
                <label>Certificate number<input value={form.cert_number} onChange={(event) => setForm({ ...form, cert_number: event.target.value })} placeholder="From the slab label" /></label>
                {form.game === "Pokémon" && (
                  <label>Condition
                    <select value={form.condition_note} onChange={(event) => setForm({ ...form, condition_note: event.target.value })}>
                      <option value="">Graded condition only</option>
                      {POKEMON_NOTES.map((condition) => <option key={condition}>{condition}</option>)}
                    </select>
                  </label>
                )}
              </>
            ) : (
              <label>Condition
                <select value={form.condition} onChange={(event) => setForm({ ...form, condition: event.target.value })}>
                  <option value="">Choose a condition</option>
                  {conditionsFor(form.game).map((condition) => <option key={condition}>{condition}</option>)}
                </select>
              </label>
            )}
            </fieldset>
            <fieldset>
            <legend>Photographs</legend>
            <div className="photo-pair">
              <label>Front
                <input type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setFrontPhoto(file);
                  setFrontPreview(file ? URL.createObjectURL(file) : "");
                }} />
              </label>
              <label>Back
                <input type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setBackPhoto(file);
                  setBackPreview(file ? URL.createObjectURL(file) : "");
                }} />
              </label>
            </div>
            <div className="photo-pair">
              {frontPreview && <img className="photo-preview" src={frontPreview} alt="Front of the card" />}
              {backPreview && <img className="photo-preview" src={backPreview} alt="Back of the card" />}
            </div>
            </fieldset>
            <fieldset>
            <legend>Seller</legend>
            <label>Who is selling
              <select value={form.seller_business} onChange={(event) => setForm({ ...form, seller_business: event.target.value })} required>
                <option value="">Choose</option>
                <option value="private">I am a private seller</option>
                <option value="business">I am selling as a business</option>
              </select>
            </label>
            <p>You must be 18 or over to list a card. Choose business if you sell in the course of a business. Choosing private does not change that.</p>
            {form.seller_business === "business" && (
              <>
                <label>Legal name<input value={form.business_legal_name} onChange={(event) => setForm({ ...form, business_legal_name: event.target.value })} required /></label>
                <label>Postal address<textarea value={form.business_address} onChange={(event) => setForm({ ...form, business_address: event.target.value })} required /></label>
                <label>Contact email<input type="email" value={form.business_contact} onChange={(event) => setForm({ ...form, business_contact: event.target.value })} required /></label>
                <p>Buyers see this name, address and email on the listing before they pay.</p>
              </>
            )}
            </fieldset>
            <fieldset>
            <legend>Price and stock</legend>
            <label>Price (£)<input inputMode="decimal" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} required /></label>
            <PostageRates />
            <p>You do not choose the postage. The shop adds it for the buyer. Cards from you in the same order go in one parcel and the buyer pays postage once. A Large Letter can be no more than 25mm thick. Up to 7 raw cards stay a Large Letter. An 8th raw card, a 3rd graded card, or a mix that is too thick, such as 5 raw cards and 1 graded card, moves the parcel to a Small Parcel. Under £75, that label is Royal Mail Tracked 48. If your cards in the order are over £75, the buyer pays Special Delivery by 1pm instead, at the 100g price when the parcel is under 100g, or the 500g price when it is thicker or heavier. That includes cover up to £750. Buy the label online. For Royal Mail Tracked 48, a Post Office counter costs more, and that difference is yours. Packaging, such as a sleeve, a toploader and an envelope, is not included. The postage the buyer paid is added to your payout.</p>
            {priceSplit(form.price) && <p>You receive {gbp(priceSplit(form.price)!.net)} before the card processing fee when this is the only card in the basket. <CommissionNotice kind="seller" /> Postage is added on top when the buyer pays, and it is included in your payout. A card cannot be more than £2,500.</p>}
            <label>Cards in this listing<input type="number" min={1} max={40} value={form.graded ? "1" : form.bundle_size} onChange={(event) => setForm({ ...form, bundle_size: event.target.value })} required disabled={form.graded} /></label>
            <p>Use 1 for a single card. Use 10 to sell ten commons as one bundle, for one price. A bundle is posted as one stack, with one tracking number. The buyer pays postage once for all of your cards in the order.</p>
            <label>Quantity<input type="number" min={1} max={99} value={form.graded ? "1" : form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} required disabled={form.graded} /></label>
            </fieldset>
            <aside className="listing-preview" aria-label="Listing preview">
              <h3>Preview</h3>
              <p>{form.name.trim() || "Card name not entered"}</p>
              <p>{[form.set_name, form.card_number, form.graded ? `${form.grader} ${form.grade}` : form.condition || "Condition not chosen"].filter(Boolean).join(" · ")}</p>
              <p>{form.price.trim() ? `£${form.price}` : "Price not entered"} · {form.graded ? "1" : form.stock} in stock</p>
              {priceSplit(form.price) && <p>Marketplace commission {gbp(priceSplit(form.price)!.fee)} if this is the only card in the basket. You receive {gbp(priceSplit(form.price)!.net)} before the card processing fee.</p>}
              {frontPreview ? <img className="photo-preview" src={frontPreview} alt="Front preview" /> : <p>Add a front photograph to see it here.</p>}
              <p>This preview is not a listing. Nothing is saved until you list the card.</p>
            </aside>
            <button type="submit" disabled={saving}>{saving ? "Saving..." : "List this card"}</button>
          </form>
        </section>
        <section className="account-panel">
          <h2>Upload a batch</h2>
          <p>On Card Uploader, open List / Export, then Export CSV, and choose Export Basic. An eBay, TCGplayer, Shopify or Whatnot CSV works as well. Prices in the file are read as pounds, and each row needs a front photo link. The cards in the file can add up to more than £2,500. A single card over £2,500 is left out and the rest are listed. Choose No SKU to list the cards without one. Or type a SKU and give each card its own, with -2 and -3 when more than one row needs it, or use that same SKU on every card.</p>
          <p>This older batch form creates new listings. It does not update existing listings, even when a listing id is included. Each imported row still needs a front photograph. To create inventory or listing drafts, use <a href="/account/bulk?tab=import">Import new cards</a>. Nothing is automatically published. To change existing prices, quantities, conditions and listing statuses, use <a href="/account/bulk?tab=update">Update existing inventory</a>. To download your current inventory, use <a href="/account/bulk?tab=export">Export inventory</a>.</p>
          <form className="sell-form" onSubmit={uploadBatch}>
            <label>CSV file<input name="batch" type="file" accept=".csv,text/csv" required /></label>
            <label>SKU for this batch
              <select value={batchSkuMode} onChange={(event) => setBatchSkuMode(event.target.value)}>
                <option value="none">No SKU</option>
                <option value="each">Give each card its own SKU</option>
                <option value="same">Use this SKU on every card</option>
              </select>
            </label>
            {batchSkuMode !== "none" && <label>SKU<input value={batchSku} onChange={(event) => setBatchSku(event.target.value)} maxLength={40} placeholder="Optional" required={batchSkuMode === "same"} /></label>}
            <label>Game when the file does not say
              <select value={batchGame} onChange={(event) => {
                const game = event.target.value;
                const options = languagesFor(game);
                setBatchGame(game);
                if (!options.includes(batchLanguage)) setBatchLanguage(options[0] ?? "English");
              }}>
                {SALE_GAMES.map((game) => <option key={game}>{game}</option>)}
              </select>
            </label>
            {languagesFor(batchGame).length > 1 && (
              <label>Language when the file does not say
                <select value={batchLanguage} onChange={(event) => setBatchLanguage(event.target.value)}>
                  {languagesFor(batchGame).map((language) => <option key={language}>{language}</option>)}
                </select>
              </label>
            )}
            <label>Who is selling
              <select value={batchSelling} onChange={(event) => setBatchSelling(event.target.value)} required>
                <option value="">Choose</option>
                <option value="private">I am a private seller</option>
                <option value="business">I am selling as a business</option>
              </select>
            </label>
            {batchSelling === "business" && (
              <>
                <label>Legal name<input value={batchLegal} onChange={(event) => setBatchLegal(event.target.value)} required /></label>
                <label>Postal address<textarea value={batchAddress} onChange={(event) => setBatchAddress(event.target.value)} required /></label>
                <label>Contact email<input type="email" value={batchContact} onChange={(event) => setBatchContact(event.target.value)} required /></label>
              </>
            )}
            <button type="submit" disabled={saving}>{saving ? "Saving..." : "List this batch"}</button>
          </form>
        </section>
        <section className="account-panel">
          <h2>Your listings</h2>
          {listings.length === 0 ? <p className="mk-empty">You have not listed a card yet.</p> : listings.map((listing) => (
            <article className="my-listing" key={listing.id}>
              <div>
                <strong>{listing.name}</strong>
                <span>{listing.game}{languagesFor(listing.game).length > 1 ? ` · ${cardLanguage(listing.game, listing.language) ?? "Language not recorded"}` : ""} · {conditionLabel(listing.condition)}{(listing.bundle_size ?? 1) > 1 ? ` · bundle of ${listing.bundle_size} cards` : ""}{listing.sku ? ` · SKU ${listing.sku}` : ""} · {sellerClassification || (listing.seller_business ? "Business seller" : "Private seller")}{classificationConflict && ((sellerKind === "business") !== Boolean(listing.seller_business)) ? " · listing type differs" : ""} · {!listing.active ? "Removed" : listing.paused ? "Paused" : listing.stock > 0 ? `${listing.stock} in stock` : "Out of stock"} · you receive {gbp(listing.price_pence - commissionAtRate(listing.price_pence, commissionRateBps))} when this is the only card in the basket</span>
              </div>
              <div>
                <b>{gbp(listing.price_pence)}</b>
                {listing.active && sealedPurchaseBlocked(listing) ? (
                  <p>{SEALED_TRADING_CLOSED_MESSAGE} <button type="button" onClick={() => removeListing(listing.id)}>Remove</button></p>
                ) : listing.active && (
                  <form className="track-form" onSubmit={(event) => { event.preventDefault(); saveListing(listing); }}>
                    {languagesFor(listing.game).length > 1 && (
                      <select aria-label={`Language for ${listing.name}`} value={listingDraft(listing).language} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), language: event.target.value } })}>
                        <option value="">Language not recorded</option>
                        {(listingDraft(listing).language && !languagesFor(listing.game).includes(listingDraft(listing).language) ? [listingDraft(listing).language, ...languagesFor(listing.game)] : languagesFor(listing.game)).map((language) => <option key={language}>{language}</option>)}
                      </select>
                    )}
                    <select aria-label={`Seller type for ${listing.name}`} value={listingDraft(listing).selling} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), selling: event.target.value } })}>
                      <option value="private">Private seller</option>
                      <option value="business">Business seller</option>
                    </select>
                    {listingDraft(listing).selling === "business" && (
                      <>
                        <input aria-label={`Legal name for ${listing.name}`} placeholder="Legal name" value={listingDraft(listing).business_legal_name} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), business_legal_name: event.target.value } })} required />
                        <input aria-label={`Postal address for ${listing.name}`} placeholder="Postal address" value={listingDraft(listing).business_address} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), business_address: event.target.value } })} required />
                        <input type="email" aria-label={`Contact email for ${listing.name}`} placeholder="Contact email" value={listingDraft(listing).business_contact} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), business_contact: event.target.value } })} required />
                      </>
                    )}
                    <select aria-label={`Rarity for ${listing.name}`} value={canonicalRarity(listing.game, listingDraft(listing).rarity) ?? listingDraft(listing).rarity} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), rarity: event.target.value } })}>
                      <option value="">Choose a rarity</option>
                      {rarityChoices(listing.game, listing.rarity).map((item) => <option key={item}>{item}</option>)}
                    </select>
                    <input inputMode="decimal" aria-label={`Price for ${listing.name}`} value={listingDraft(listing).price} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), price: event.target.value } })} />
                    {rawListing(listing) && (
                      <>
                        <select aria-label={`Condition for ${listing.name}`} value={listingDraft(listing).condition} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), condition: event.target.value } })}>
                          {conditionsFor(listing.game).map((condition) => <option key={condition}>{condition}</option>)}
                        </select>
                        <input type="number" min={1} max={99} aria-label={`Quantity for ${listing.name}`} value={listingDraft(listing).stock} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), stock: event.target.value } })} />
                      </>
                    )}
                    {!rawListing(listing) && listing.game === "Pokémon" && (
                      <select aria-label={`Condition for ${listing.name}`} value={listingDraft(listing).condition_note} onChange={(event) => setEdits({ ...edits, [listing.id]: { ...listingDraft(listing), condition_note: event.target.value } })}>
                        <option value="">Graded condition only</option>
                        {POKEMON_NOTES.map((condition) => <option key={condition}>{condition}</option>)}
                      </select>
                    )}
                    <button className="listing-save" type="submit" disabled={saving}>Save</button>
                    <button type="button" onClick={() => removeListing(listing.id)}>Remove</button>
                  </form>
                )}
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

function openScanner(event: { preventDefault(): void }) {
  event.preventDefault();
  window.location.assign("/account/scan");
}
