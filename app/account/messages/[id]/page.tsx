"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { REDACTED_NOTE, TRUST_WARNING } from "@/lib/trust";

type Message = { id: string; mine: boolean; body: string; createdAt: string; hidden: boolean };

export default function ConversationPage() {
  const params = useParams<{ id: string }>();
  const [token, setToken] = useState("");
  const [subject, setSubject] = useState("");
  const [other, setOther] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [reason, setReason] = useState("spam");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("Loading this conversation.");
  const [busy, setBusy] = useState(false);

  async function load(access: string) {
    const response = await fetch(`/api/account/messages/${params.id}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "That conversation could not be loaded.");
    setSubject(payload.conversation.subject);
    setOther(payload.conversation.otherName);
    setMessages(payload.conversation.messages);
    setStatus("");
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const access = data.session?.access_token ?? "";
      setToken(access);
      if (!access) {
        setStatus("Sign in to see this conversation.");
        return;
      }
      try {
        await load(access);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "That conversation could not be loaded.");
      }
    });
  }, [params.id]);

  async function post(payload: Record<string, unknown>) {
    const response = await fetch("/api/account/messages", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "That change could not be saved.");
    return result;
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const result = await post({ action: "send", conversationId: params.id, body });
      setBody("");
      if (result.redacted) setStatus(REDACTED_NOTE);
      await load(token);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The message could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="account offer-page">
      <p><a href="/account/messages">Messages</a></p>
      <h1>{other || "Conversation"}</h1>
      <p>{subject}</p>
      <p>{TRUST_WARNING}</p>
      {status ? <p role="status">{status}</p> : null}
      <section className="account-panel">
        {messages.length === 0 ? <p>No messages yet.</p> : messages.map((item) => (
          <article className="offer-card" key={item.id}>
            <h3>{item.mine ? "You" : other}</h3>
            <p>{item.body}</p>
            <p>{new Date(item.createdAt).toLocaleString("en-GB")}</p>
            {!item.mine && !item.hidden && token ? (
              <form className="offer-actions" onSubmit={(event) => {
                event.preventDefault();
                void post({ action: "report", messageId: item.id, reason, note }).then(() => setStatus("The report was sent.")).catch((error) => setStatus(error instanceof Error ? error.message : "The report could not be sent."));
              }}>
                <select value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Report reason">
                  <option value="spam">Spam</option>
                  <option value="scam">Scam</option>
                  <option value="abuse">Abuse</option>
                  <option value="other">Other</option>
                </select>
                <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="What should a moderator know?" aria-label="Report note" />
                <button type="submit">Report</button>
              </form>
            ) : null}
          </article>
        ))}
      </section>
      {token ? (
        <form className="offer-box" onSubmit={send}>
          <label>
            Reply
            <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={4} required />
          </label>
          <div className="offer-actions">
            <button type="submit" disabled={busy}>{busy ? "Sending" : "Send"}</button>
            <button type="button" onClick={() => void post({ action: "archive", conversationId: params.id }).then(() => { window.location.assign("/account/messages"); })}>Archive</button>
            <button type="button" onClick={() => void post({ action: "block", conversationId: params.id }).then(() => setStatus("You will not receive new messages from this person.")).catch((error) => setStatus(error instanceof Error ? error.message : "That person could not be blocked."))}>Block</button>
          </div>
        </form>
      ) : <p><a href="/login">Sign in</a></p>}
    </main>
  );
}
