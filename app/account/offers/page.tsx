"use client";

import { FormEvent, useEffect, useState } from "react";
import { gbp } from "@/lib/catalog";
import { LoadingBlock } from "@/components/loading-block";
import { supabase } from "@/lib/supabase-browser";
import { COMMERCIAL_TRADING_CLOSED_MESSAGE, COMMERCIAL_TRADING_OPEN } from "@/lib/trading";

type OfferEvent = { action: string; amountPence: number; createdAt: string; note?: string };
type Offer = {
  id: string;
  listingId: string;
  listingName: string;
  role: "buyer" | "seller";
  status: string;
  amountPence: number;
  askingPence: number;
  expiresAt: string;
  turn: string;
  createdAt: string;
  events: OfferEvent[];
};
type Note = { id: string; offerId: string; title: string; body: string; createdAt: string; readAt: string | null };
type Listing = { id: string; name: string; askingPence: number; stock: number; enabled: boolean; minimumPence: number | null; autoAcceptPence: number | null; expiryHours: number };

const STATUS: Record<string, string> = {
  pending: "Waiting for the seller",
  countered: "Counteroffer",
  accepted: "Awaiting payment",
  declined: "Declined",
  withdrawn: "Withdrawn",
  expired: "Expired",
  paid: "Paid"
};

const ACTION: Record<string, string> = {
  submit: "Offer sent",
  counter: "Counteroffer",
  accept: "Accepted",
  decline: "Declined",
  withdraw: "Withdrawn",
  expire: "Expired",
  auto_accept: "Accepted automatically",
  pay: "Paid"
};

function pounds(pence: number | null) {
  return pence == null ? "" : (pence / 100).toFixed(2);
}

export default function OffersPage() {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [offers, setOffers] = useState<Offer[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [minimum, setMinimum] = useState("");
  const [autoAccept, setAutoAccept] = useState("");
  const [hours, setHours] = useState("48");
  const [counter, setCounter] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [shopMinimumNotice, setShopMinimumNotice] = useState("");

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      const access = data.session?.access_token ?? "";
      setToken(access);
      setReady(true);
      if (access) void load(access);
    });
  }, []);

  async function call(access: string, init?: RequestInit) {
    const response = await fetch("/api/account/offers", {
      ...init,
      headers: { Authorization: `Bearer ${access}`, ...(init?.body ? { "Content-Type": "application/json" } : {}) },
      cache: "no-store"
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Offers could not be loaded.");
    return body;
  }

  async function load(access = token) {
    try {
      const body = await call(access);
      const nextOffers = (body.offers ?? []) as Offer[];
      const nextListings = (body.listings ?? []) as Listing[];
      setOffers(nextOffers);
      setNotes((body.notifications ?? []) as Note[]);
      setListings(nextListings);
      setShopMinimumNotice(typeof body.shopMinimumNotice === "string" ? body.shopMinimumNotice : "");
      setListingId((current) => current || nextListings[0]?.id || "");
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Offers could not be loaded.");
    }
  }

  useEffect(() => {
    const listing = listings.find((item) => item.id === listingId);
    if (!listing) return;
    setEnabled(listing.enabled);
    setMinimum(pounds(listing.minimumPence));
    setAutoAccept(pounds(listing.autoAcceptPence));
    setHours(String(listing.expiryHours));
  }, [listingId, listings]);

  async function act(offerId: string, action: string, amount?: string) {
    setBusy(offerId + action);
    setMessage("");
    try {
      const body = await call(token, { method: "POST", body: JSON.stringify({ action, offerId, amount }) });
      if (action === "accept" && body.status === "accepted") setMessage("The offer was accepted.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The offer could not be changed.");
    } finally {
      setBusy("");
    }
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    setBusy("settings");
    setMessage("");
    try {
      await call(token, { method: "POST", body: JSON.stringify({ action: "settings", listingId, enabled, minimum, autoAccept, expiryHours: Number(hours) }) });
      setMessage("Offer settings saved.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The settings could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function pay(offer: Offer) {
    setBusy(offer.id + "pay");
    setMessage("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ offerId: offer.id, items: [{ product_id: offer.listingId, quantity: 1 }] })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.url) throw new Error(body.error || "Checkout could not start.");
      window.location.assign(body.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout could not start.");
      setBusy("");
    }
  }

  async function markRead(id: string) {
    setBusy(id);
    try {
      await call(token, { method: "POST", body: JSON.stringify({ action: "read", notificationId: id }) });
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That update could not be marked read.");
    } finally {
      setBusy("");
    }
  }

  const sent = offers.filter((offer) => offer.role === "buyer" && (offer.status === "pending" || offer.status === "withdrawn"));
  const received = offers.filter((offer) => offer.role === "seller" && offer.status === "pending");
  const countered = offers.filter((offer) => offer.status === "countered");
  const awaiting = offers.filter((offer) => offer.status === "accepted");
  const declined = offers.filter((offer) => offer.status === "declined");
  const expired = offers.filter((offer) => offer.status === "expired");
  const paid = offers.filter((offer) => offer.status === "paid");

  return (
    <main className="account offer-page">
      <h1>Offers</h1>
      <p><a href="/account">Account</a> · A private offer is one price for one copy.</p>
      {shopMinimumNotice ? <p>{shopMinimumNotice}</p> : null}
      {!ready ? <LoadingBlock label="Loading your offers." /> : null}
      {ready && !token ? <p className="mk-empty"><a href="/login">Sign in</a> to see offers you sent or received.</p> : null}
      {!COMMERCIAL_TRADING_OPEN ? <p className="mk-banner" role="status">{COMMERCIAL_TRADING_CLOSED_MESSAGE}</p> : null}
      {message ? <p className="mk-notice" role="status">{message}</p> : null}
      <div className="offer-grid">
        <Section title="Sent offers" offers={sent} empty="You have not sent an offer." busy={busy} onAct={act} />
        <section className="account-panel">
          <h2>Received offers</h2>
          {received.length === 0 ? <p>No offers are waiting for you.</p> : received.map((offer) => (
            <OfferCard key={offer.id} offer={offer} busy={busy} counter={counter[offer.id] ?? ""} onCounter={(value) => setCounter({ ...counter, [offer.id]: value })} onAct={act} onPay={pay} />
          ))}
        </section>
        <section className="account-panel">
          <h2>Pending counteroffers</h2>
          {countered.length === 0 ? <p>No counteroffers are open.</p> : countered.map((offer) => (
            <OfferCard key={offer.id} offer={offer} busy={busy} counter={counter[offer.id] ?? ""} onCounter={(value) => setCounter({ ...counter, [offer.id]: value })} onAct={act} onPay={pay} />
          ))}
        </section>
        <Section title="Offers awaiting payment" offers={awaiting} empty="No accepted offer is waiting for payment." pay onAct={act} onPay={pay} busy={busy} />
        <Section title="Declined offers" offers={declined} empty="No offers have been declined." />
        <Section title="Expired offers" offers={expired} empty="No offers have expired." />
        <Section title="Paid offers" offers={paid} empty="No accepted offer has been paid." />
        <section className="account-panel">
          <h2>Updates</h2>
          {notes.length === 0 ? <p>No offer updates yet.</p> : notes.map((note) => (
            <article key={note.id} className="offer-card">
              <h3>{note.title}</h3>
              <p>{note.body}</p>
              <p>{new Date(note.createdAt).toLocaleString()}{note.readAt ? " · Read" : ""}</p>
              {!note.readAt && token ? <button type="button" onClick={() => void markRead(note.id)} disabled={busy === note.id}>Mark read</button> : null}
            </article>
          ))}
        </section>
        <section className="account-panel">
          <h2>Listing offer settings</h2>
          <p>Buyers cannot see your minimum or the price that is accepted automatically.</p>
          {!token ? <p>Sign in to choose which listings take offers.</p> : listings.length === 0 ? <p>You have no active listings.</p> : (
            <form className="offer-settings" onSubmit={saveSettings}>
              <label>
                Listing
                <select value={listingId} onChange={(event) => setListingId(event.target.value)}>
                  {listings.map((listing) => <option key={listing.id} value={listing.id}>{listing.name} · {gbp(listing.askingPence)} · {listing.stock} in stock</option>)}
                </select>
              </label>
              <label className="offer-check"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Take offers on this listing</label>
              <label>Minimum offer (£)<input value={minimum} onChange={(event) => setMinimum(event.target.value)} inputMode="decimal" autoComplete="off" /></label>
              <label>Accept automatically at (£)<input value={autoAccept} onChange={(event) => setAutoAccept(event.target.value)} inputMode="decimal" autoComplete="off" /></label>
              <label>Offer expires after (hours)<input value={hours} onChange={(event) => setHours(event.target.value)} inputMode="numeric" min={1} max={168} required /></label>
              <button type="submit" disabled={!token || busy === "settings"}>{busy === "settings" ? "Saving" : "Save offer settings"}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

function Section({ title, offers, empty, pay, busy, onAct, onPay }: {
  title: string;
  offers: Offer[];
  empty: string;
  pay?: boolean;
  busy?: string;
  onAct?: (offerId: string, action: string, amount?: string) => Promise<void>;
  onPay?: (offer: Offer) => Promise<void>;
}) {
  return (
    <section className="account-panel">
      <h2>{title}</h2>
      {offers.length === 0 ? <p>{empty}</p> : offers.map((offer) => (
        <OfferCard key={offer.id} offer={offer} busy={busy ?? ""} counter="" onCounter={() => undefined} onAct={onAct ?? (async () => undefined)} onPay={onPay ?? (async () => undefined)} pay={pay} />
      ))}
    </section>
  );
}

function OfferCard({ offer, busy, counter, onCounter, onAct, onPay, pay }: {
  offer: Offer;
  busy: string;
  counter: string;
  onCounter: (value: string) => void;
  onAct: (offerId: string, action: string, amount?: string) => Promise<void>;
  onPay: (offer: Offer) => Promise<void>;
  pay?: boolean;
}) {
  const sellerTurn = offer.role === "seller" && offer.status === "pending";
  const buyerCounter = offer.role === "buyer" && offer.status === "countered";
  const canWithdraw = offer.role === "buyer" && (offer.status === "pending" || offer.status === "countered" || offer.status === "accepted");
  return (
    <article className="offer-card">
      <h3>{offer.listingName}</h3>
      <p>{gbp(offer.amountPence)} · {STATUS[offer.status] ?? offer.status} · Asking price {gbp(offer.askingPence)}</p>
      <p>{offer.status === "accepted" ? `Pay by ${new Date(offer.expiresAt).toLocaleString()}` : `Open until ${new Date(offer.expiresAt).toLocaleString()}`}</p>
      <ol className="offer-history">
        {offer.events.map((event, index) => (
          <li key={`${event.createdAt}-${index}`}>{ACTION[event.action] ?? event.action} · {gbp(event.amountPence)}{event.note ? ` · ${event.note}` : ""}</li>
        ))}
      </ol>
      <div className="offer-actions">
        {sellerTurn ? <button type="button" onClick={() => void onAct(offer.id, "accept")} disabled={busy === offer.id + "accept"}>Accept</button> : null}
        {sellerTurn ? <button type="button" onClick={() => void onAct(offer.id, "decline")} disabled={busy === offer.id + "decline"}>Decline</button> : null}
        {sellerTurn ? (
          <>
            <input value={counter} onChange={(event) => onCounter(event.target.value)} inputMode="decimal" aria-label={`Counteroffer for ${offer.listingName}`} placeholder="Counteroffer £" />
            <button type="button" onClick={() => void onAct(offer.id, "counter", counter)} disabled={busy === offer.id + "counter"}>Counter</button>
          </>
        ) : null}
        {buyerCounter ? <button type="button" onClick={() => void onAct(offer.id, "accept")} disabled={busy === offer.id + "accept"}>Accept counteroffer</button> : null}
        {buyerCounter ? <button type="button" onClick={() => void onAct(offer.id, "decline")} disabled={busy === offer.id + "decline"}>Decline counteroffer</button> : null}
        {canWithdraw ? <button type="button" onClick={() => void onAct(offer.id, "withdraw")} disabled={busy === offer.id + "withdraw"}>Withdraw</button> : null}
        {pay && offer.role === "buyer" ? <button className="mk-add" type="button" onClick={() => void onPay(offer)} disabled={busy === offer.id + "pay"}>Pay accepted price</button> : null}
      </div>
    </article>
  );
}
