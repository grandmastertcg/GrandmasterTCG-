"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import { TRUST_WARNING } from "@/lib/trust";

export function ContactSeller({ listingId, slug, available = false, label = "Message the seller" }: { listingId?: string; slug?: string; available?: boolean; label?: string }) {
  const [ready, setReady] = useState(available);
  const [own, setOwn] = useState(false);
  const [token, setToken] = useState("");
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    void (async () => {
      const session = await supabase.auth.getSession();
      const access = session.data.session?.access_token ?? "";
      if (!gone) setToken(access);
      if (!listingId) return;
      const response = await fetch(`/api/listings/${listingId}/contact`, {
        headers: access ? { Authorization: `Bearer ${access}` } : {},
        cache: "no-store"
      });
      const payload = await response.json().catch(() => ({}));
      if (!gone) {
        setReady(payload.ready === true);
        setOwn(payload.own === true);
      }
    })();
    return () => {
      gone = true;
    };
  }, [listingId, slug]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!token) {
      setMessage("Sign in to message the seller.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const opened = await fetch("/api/account/messages", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(listingId ? { action: "open-listing", listingId } : { action: "open-seller", slug })
      });
      const openBody = await opened.json().catch(() => ({}));
      if (!opened.ok || !openBody.id) throw new Error(openBody.error || "The conversation could not be opened.");
      if (body.trim()) {
        const sent = await fetch("/api/account/messages", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "send", conversationId: openBody.id, body })
        });
        const sentBody = await sent.json().catch(() => ({}));
        if (!sent.ok) throw new Error(sentBody.error || "The message could not be sent.");
      }
      window.location.assign(`/account/messages/${openBody.id}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The message could not be sent.");
      setBusy(false);
    }
  }

  if (!ready) return null;
  if (own) return <p className="offer-note"><a href="/account/messages">Your messages</a></p>;
  return (
    <form className="offer-box" onSubmit={submit}>
      <h2>{label}</h2>
      <p>{TRUST_WARNING}</p>
      <label>
        Message
        <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={3} />
      </label>
      <button className="mk-add" type="submit" disabled={busy}>{busy ? "Opening" : "Open conversation"}</button>
      {message ? <p role="status">{message}</p> : null}
      {!token ? <p><a href="/login">Sign in</a> to send a message.</p> : null}
    </form>
  );
}
