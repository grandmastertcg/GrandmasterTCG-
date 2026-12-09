"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";

type MessageReport = { id: string; conversation_id: string; reason: string; note: string; created_at: string };
type ReviewReport = { id: string; review_id: string; reason: string; note: string; created_at: string };
type Restriction = { user_id: string; reason: string; restricted_until: string };
type History = { id: string; action: string; target_type: string; note: string; created_at: string };

export default function ModerationPage() {
  const [token, setToken] = useState("");
  const [messageReports, setMessageReports] = useState<MessageReport[]>([]);
  const [reviewReports, setReviewReports] = useState<ReviewReport[]>([]);
  const [restrictions, setRestrictions] = useState<Restriction[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("Checking your account...");
  const [thread, setThread] = useState<{ body: string; createdAt: string }[]>([]);

  async function load(access: string) {
    const response = await fetch("/api/admin/moderation", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (response.status === 403) throw new Error("Administrator access required.");
    if (!response.ok) throw new Error(body.error || "Moderation could not be loaded.");
    setMessageReports(body.messageReports ?? []);
    setReviewReports(body.reviewReports ?? []);
    setRestrictions(body.restrictions ?? []);
    setHistory(body.history ?? []);
    setStatus("");
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const access = data.session?.access_token ?? "";
      if (!access) {
        setStatus("Sign in as an administrator.");
        return;
      }
      setToken(access);
      try {
        await load(access);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Moderation could not be loaded.");
      }
    });
  }, []);

  async function act(action: string, targetId: string) {
    const response = await fetch("/api/admin/moderation", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action, targetId, note, days: 30 })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setStatus(body.error || "That decision could not be saved.");
      return;
    }
    setNote("");
    setThread([]);
    await load(token);
  }

  async function openThread(conversationId: string) {
    const response = await fetch(`/api/admin/moderation?conversation=${conversationId}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setStatus(body.error || "That conversation could not be opened.");
      return;
    }
    setThread(body.messages ?? []);
  }

  const scam = messageReports.filter((row) => row.reason === "scam");
  const abuse = messageReports.filter((row) => row.reason === "abuse");
  return (
    <main className="account offer-page">
      <p><a href="/admin">Transactions</a></p>
      <h1>Moderation</h1>
      <p>Reported conversations are visible here. Each decision is written to the moderation history.</p>
      {status ? <p role="status">{status}</p> : null}
      <label>Reason for the next decision
        <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={3} />
      </label>
      <section className="account-panel">
        <h2>Reported messages</h2>
        {messageReports.length === 0 ? <p>No open message reports.</p> : messageReports.map((row) => (
          <article className="offer-card" key={row.id}>
            <h3>{row.reason}</h3>
            <p>{row.note}</p>
            <p>{new Date(row.created_at).toLocaleString("en-GB")}</p>
            <div className="offer-actions">
              <button type="button" onClick={() => void openThread(row.conversation_id)}>Open conversation</button>
              <button type="button" onClick={() => void act("keep-message", row.id)}>Keep</button>
              <button type="button" onClick={() => void act("hide-message", row.id)}>Hide message</button>
              <button type="button" onClick={() => void act("restrict", row.id)}>Restrict for 30 days</button>
            </div>
          </article>
        ))}
        {thread.length > 0 ? thread.map((item) => <p key={item.createdAt}>{item.body}</p>) : null}
      </section>
      <section className="account-panel">
        <h2>Reported reviews</h2>
        {reviewReports.length === 0 ? <p>No open review reports.</p> : reviewReports.map((row) => (
          <article className="offer-card" key={row.id}>
            <h3>{row.reason}</h3>
            <p>{row.note}</p>
            <div className="offer-actions">
              <button type="button" onClick={() => void act("keep-review", row.id)}>Keep</button>
              <button type="button" onClick={() => void act("hide-review", row.id)}>Hide review</button>
            </div>
          </article>
        ))}
      </section>
      <section className="account-panel">
        <h2>Suspected scams</h2>
        {scam.length === 0 ? <p>No open scam reports.</p> : scam.map((row) => <p key={row.id}>{row.note || "Scam report"} · {new Date(row.created_at).toLocaleString("en-GB")}</p>)}
      </section>
      <section className="account-panel">
        <h2>Abusive behaviour</h2>
        {abuse.length === 0 ? <p>No open abuse reports.</p> : abuse.map((row) => <p key={row.id}>{row.note || "Abuse report"} · {new Date(row.created_at).toLocaleString("en-GB")}</p>)}
      </section>
      <section className="account-panel">
        <h2>User restrictions</h2>
        {restrictions.length === 0 ? <p>No messaging restrictions are active.</p> : restrictions.map((row) => (
          <article className="offer-card" key={row.user_id}>
            <p>{row.reason}</p>
            <p>Until {new Date(row.restricted_until).toLocaleString("en-GB")}</p>
            <button type="button" onClick={() => void act("lift", row.user_id)}>Lift restriction</button>
          </article>
        ))}
      </section>
      <section className="account-panel">
        <h2>Moderation history</h2>
        {history.length === 0 ? <p>No moderation decisions are recorded.</p> : history.map((row) => (
          <p key={row.id}>{row.action} · {row.target_type} · {row.note} · {new Date(row.created_at).toLocaleString("en-GB")}</p>
        ))}
      </section>
    </main>
  );
}
