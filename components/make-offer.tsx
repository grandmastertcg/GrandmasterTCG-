"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";

export function MakeOffer({ listingId, askingLabel, minimumNotice = "" }: { listingId: string; askingLabel: string; minimumNotice?: string }) {
  const [enabled, setEnabled] = useState(false);
  const [own, setOwn] = useState(false);
  const [token, setToken] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    void (async () => {
      const session = await supabase.auth.getSession();
      const access = session.data.session?.access_token ?? "";
      if (!gone) setToken(access);
      const response = await fetch(`/api/listings/${listingId}/offer`, {
        headers: access ? { Authorization: `Bearer ${access}` } : {},
        cache: "no-store"
      });
      const body = await response.json().catch(() => ({}));
      if (!gone) {
        setEnabled(body.enabled === true);
        setOwn(body.own === true);
      }
    })();
    return () => {
      gone = true;
    };
  }, [listingId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!token) {
      setMessage("Sign in to make an offer.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/account/offers", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit", listingId, amount })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The offer could not be sent.");
      if (body.status === "accepted") setMessage("The offer was accepted. You can pay from your offers.");
      else if (body.status === "declined") setMessage("That offer was declined.");
      else setMessage("The seller has your offer.");
      setAmount("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The offer could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) return null;
  if (own) {
    return <p className="offer-note"><a href="/account/offers">Manage offers on this listing</a></p>;
  }
  return (
    <form className="offer-box" onSubmit={submit}>
      <h2>Make an offer</h2>
      <p>The asking price is {askingLabel}. An offer is one price for one copy.</p>
      {minimumNotice ? <p>{minimumNotice}</p> : null}
      <label>
        Your offer (£)
        <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" autoComplete="off" required />
      </label>
      <button className="mk-add" type="submit" disabled={busy}>{busy ? "Sending" : "Send offer"}</button>
      {message ? <p role="status">{message}</p> : null}
      {!token ? <p><a href="/login">Sign in</a> to send an offer.</p> : <p><a href="/account/offers">Your offers</a></p>}
    </form>
  );
}
