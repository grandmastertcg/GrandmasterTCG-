"use client";

import { useEffect, useState } from "react";
import { LoadingBlock } from "@/components/loading-block";
import { supabase } from "@/lib/supabase-browser";

type Notice = { id: string; category: string; title: string; body: string; href: string; read_at: string | null; created_at: string };
const CATEGORIES = ["", "orders", "refunds", "disputes", "payouts", "stock", "collection", "support"];
const OPTIONAL = ["stock", "collection", "support"];

export default function NotificationsPage() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [rows, setRows] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [muted, setMuted] = useState<string[]>([]);
  const [category, setCategory] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [message, setMessage] = useState("");

  async function load(access: string, nextCategory = category) {
    const response = await fetch(`/api/account/notifications?category=${encodeURIComponent(nextCategory)}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Notifications could not be loaded.");
    setRows(body.notices ?? []);
    setUnread(body.unread ?? 0);
    setMuted(body.muted ?? []);
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const access = data.session?.access_token ?? "";
      setToken(access);
      setReady(true);
      if (!access) {
        setState("signed-out");
        return;
      }
      try {
        await load(access);
        setState("ready");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Notifications could not be loaded.");
        setState("error");
      }
    });
  }, []);

  async function mark(id?: string) {
    const response = await fetch("/api/account/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(id ? { action: "read", id } : { action: "read-all" })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(body.error || "Notifications could not be updated.");
      return;
    }
    await load(token);
  }

  async function toggle(next: string) {
    const mutedNext = muted.includes(next) ? muted.filter((value) => value !== next) : [...muted, next];
    const response = await fetch("/api/account/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "prefs", muted: mutedNext })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(body.error || "Preferences could not be saved.");
      return;
    }
    setMuted(body.muted ?? mutedNext);
    await load(token);
  }

  if (!ready || state === "loading") return <main className="account"><LoadingBlock label="Loading notifications." /></main>;
  if (state === "signed-out") return <main className="account"><header className="account-top"><div><h1>Notifications</h1><p>Please sign in.</p></div><a href="/login">Sign in</a></header></main>;
  if (state === "error") return <main className="account"><header className="account-top"><div><h1>Notifications</h1><p role="alert">{message}</p></div><a href="/account">Account</a></header></main>;

  return (
    <main className="account">
      <header className="account-top">
        <div>
          <h1>Notifications</h1>
          <p>{unread} unread. Order and dispute details stay in this account. Email is not sent.</p>
        </div>
        <button type="button" onClick={() => void mark()}>Mark all as read</button>
      </header>
      {message ? <p role="status">{message}</p> : null}
      <section className="account-panel desk-form">
        <label>Category<select value={category} onChange={(event) => { setCategory(event.target.value); void load(token, event.target.value); }}>{CATEGORIES.map((value) => <option key={value || "all"} value={value}>{value || "All"}</option>)}</select></label>
        <p>Order, refund, dispute and payout notices stay on. Optional alerts can be muted.</p>
        {OPTIONAL.map((value) => (
          <label key={value} className="desk-check"><input type="checkbox" checked={!muted.includes(value)} onChange={() => void toggle(value)} /> {value}</label>
        ))}
      </section>
      {rows.length === 0 ? <section className="account-panel"><h2>No notifications</h2><p>New order, delivery, refund and collection alerts for this account appear here.</p></section> : null}
      {rows.map((row) => (
        <article className="account-panel" key={`${row.category}-${row.id}`}>
          <h2>{row.title}</h2>
          <p>{row.body}</p>
          <p>{row.category} · {row.read_at ? "Read" : "Unread"}</p>
          <p><a href={row.href}>Open</a></p>
          {!row.read_at ? <button type="button" onClick={() => void mark(row.id)}>Mark as read</button> : null}
        </article>
      ))}
    </main>
  );
}
