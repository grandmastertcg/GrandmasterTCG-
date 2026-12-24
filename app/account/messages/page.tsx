"use client";

import { useEffect, useState } from "react";
import { LoadingBlock } from "@/components/loading-block";
import { supabase } from "@/lib/supabase-browser";
import { REDACTED_NOTE, TRUST_WARNING } from "@/lib/trust";

type Conversation = { id: string; subject: string; otherName: string; updatedAt: string; archived: boolean; unread: number };
type Note = { id: string; kind: string; title: string; body: string; createdAt: string; readAt: string | null };

export default function MessagesPage() {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [rows, setRows] = useState<Conversation[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [unread, setUnread] = useState(0);
  const [message, setMessage] = useState("");

  async function load(access: string) {
    const response = await fetch("/api/account/messages", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Messages could not be loaded.");
    setRows(body.conversations ?? []);
    setNotes(body.notifications ?? []);
    setUnread(body.unread ?? 0);
  }

  useEffect(() => {
    void (async () => {
      const session = await supabase.auth.getSession();
      const access = session.data.session?.access_token ?? "";
      setToken(access);
      setReady(true);
      if (!access) return;
      try {
        const shipment = new URLSearchParams(window.location.search).get("shipment");
        if (shipment) {
          const opened = await fetch("/api/account/messages", {
            method: "POST",
            headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "open-order", shipmentId: shipment })
          });
          const body = await opened.json().catch(() => ({}));
          if (opened.ok && body.id) {
            window.location.replace(`/account/messages/${body.id}`);
            return;
          }
          setMessage(body.error || "That order could not be opened.");
        }
        await load(access);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Messages could not be loaded.");
      }
    })();
  }, []);

  async function markRead(id: string) {
    await fetch("/api/account/messages", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read", notificationId: id })
    });
    await load(token);
  }

  const open = rows.filter((row) => !row.archived);
  const archived = rows.filter((row) => row.archived);
  return (
    <main className="account offer-page">
      <h1>Messages</h1>
      <p><a href="/account">Account</a> · <a href="/account/reviews">Reviews</a>{token ? ` · ${unread} unread` : ""}</p>
      <p>{TRUST_WARNING}</p>
      {!ready ? <LoadingBlock label="Loading your messages." /> : null}
      {ready && !token ? <p className="mk-empty"><a href="/login">Sign in</a> to see your messages.</p> : null}
      {message ? <p className="mk-notice" role="status">{message}</p> : null}
      <section className="account-panel">
        <h2>Inbox</h2>
        {ready && open.length === 0 ? <p className="mk-empty">No open conversations.</p> : open.map((row) => (
          <article className="offer-card" key={row.id}>
            <h3><a href={`/account/messages/${row.id}`}>{row.otherName}</a>{row.unread ? ` · ${row.unread} unread` : ""}</h3>
            <p>{row.subject || "Conversation"} · {new Date(row.updatedAt).toLocaleString("en-GB")}</p>
          </article>
        ))}
      </section>
      <section className="account-panel">
        <h2>Archived</h2>
        {ready && archived.length === 0 ? <p className="mk-empty">No archived conversations.</p> : archived.map((row) => (
          <article className="offer-card" key={row.id}>
            <h3><a href={`/account/messages/${row.id}`}>{row.otherName}</a></h3>
            <p>{row.subject || "Conversation"} · {new Date(row.updatedAt).toLocaleString("en-GB")}</p>
          </article>
        ))}
      </section>
      <section className="account-panel">
        <h2>Updates</h2>
        {ready && notes.length === 0 ? <p className="mk-empty">No message updates yet.</p> : notes.map((note) => (
          <article className="offer-card" key={note.id}>
            <h3>{note.title}</h3>
            <p>{note.body}</p>
            <p>{new Date(note.createdAt).toLocaleString("en-GB")}{note.readAt ? " · Read" : ""}</p>
            {!note.readAt && token ? <button type="button" onClick={() => void markRead(note.id)}>Mark read</button> : null}
          </article>
        ))}
      </section>
      <p>{REDACTED_NOTE} This applies when a message contains an email address or a telephone number.</p>
      {token ? <p><button type="button" onClick={() => void fetch("/api/account/messages?export=1", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "The copy could not be prepared.");
        const file = new Blob([JSON.stringify(body.export ?? {}, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = "grandmastertcg-messages.json";
        link.click();
        URL.revokeObjectURL(url);
      }).catch((error) => setMessage(error instanceof Error ? error.message : "The copy could not be prepared."))}>Download my messages and reviews</button></p> : null}
    </main>
  );
}
