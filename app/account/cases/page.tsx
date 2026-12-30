"use client";

import { FormEvent, useEffect, useState } from "react";
import { LoadingBlock } from "@/components/loading-block";
import { supabase } from "@/lib/supabase-browser";

type CaseRow = { id: string; shipmentId: string; kind: string; kindLabel: string; status: string; reason: string; sellerResponse: string; decision: string; timeline: { kind: string; detail: string; at: string }[] };

const KINDS = [
  ["missing_card", "Missing card"],
  ["incorrect_card", "Incorrect card"],
  ["condition", "Condition disagreement"],
  ["damaged", "Damaged card"],
  ["counterfeit", "Counterfeit report"],
  ["undelivered", "Undelivered parcel"],
  ["support", "Support request"]
] as const;

export default function CasesPage() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [rows, setRows] = useState<CaseRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [message, setMessage] = useState("");
  const [shipmentId, setShipmentId] = useState("");
  const [kind, setKind] = useState("missing_card");
  const [reason, setReason] = useState("");
  const [responses, setResponses] = useState<Record<string, string>>({});

  async function load(access: string) {
    const response = await fetch("/api/account/cases", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Cases could not be loaded.");
    setRows(body.cases ?? []);
  }

  useEffect(() => {
    const parcel = new URLSearchParams(window.location.search).get("parcel") ?? "";
    setShipmentId(parcel);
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
        setMessage(error instanceof Error ? error.message : "Cases could not be loaded.");
        setState("error");
      }
    });
  }, []);

  async function open(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/account/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ shipmentId, kind, reason })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(body.error || "The case could not be opened.");
      return;
    }
    setReason("");
    setMessage("Case opened. The seller payout stays on hold.");
    await load(token);
  }

  async function respond(id: string) {
    const response = await fetch(`/api/account/cases/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "respond", response: responses[id] ?? "" })
    });
    const body = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Response saved." : body.error || "The response could not be saved.");
    if (response.ok) await load(token);
  }

  async function review(id: string) {
    const response = await fetch(`/api/account/cases/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "review" })
    });
    const body = await response.json().catch(() => ({}));
    setMessage(response.ok ? "The case is waiting for an administrator." : body.error || "The case could not be sent for review.");
    if (response.ok) await load(token);
  }

  async function upload(id: string, file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.set("photo", file);
    const response = await fetch(`/api/account/cases/${id}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
    const body = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Evidence saved." : body.error || "The evidence could not be saved.");
    if (response.ok) await load(token);
  }

  if (!ready || state === "loading") return <main className="account"><LoadingBlock label="Loading cases." /></main>;
  if (state === "signed-out") return <main className="account"><header className="account-top"><div><h1>Protection cases</h1><p>Please sign in.</p></div><a href="/login">Sign in</a></header></main>;
  if (state === "error") return <main className="account"><header className="account-top"><div><h1>Protection cases</h1><p role="alert">{message}</p></div><a href="/account">Account</a></header></main>;

  return (
    <main className="account">
      <header className="account-top">
        <div>
          <h1>Protection cases</h1>
          <p>A case holds the seller payout. It does not create a new legal policy. Existing refund rules still apply.</p>
        </div>
        <a href="/account/orders">Orders</a>
      </header>
      {message ? <p role="status">{message}</p> : null}
      <section className="account-panel">
        <h2>Open a case</h2>
        <form className="desk-form" onSubmit={open}>
          <label>Parcel<input value={shipmentId} onChange={(event) => setShipmentId(event.target.value)} required /></label>
          <label>Problem<select value={kind} onChange={(event) => setKind(event.target.value)}>{KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>What happened<textarea value={reason} onChange={(event) => setReason(event.target.value)} required minLength={8} maxLength={500} /></label>
          <button type="submit">Open case</button>
        </form>
      </section>
      {rows.length === 0 ? <section className="account-panel"><h2>No cases</h2><p>Open cases for this account appear here.</p></section> : null}
      {rows.map((row) => (
        <article className="account-panel" key={row.id}>
          <h2>{row.kindLabel}</h2>
          <p>Status: {row.status.replaceAll("_", " ")}.</p>
          <p>{row.reason}</p>
          {row.sellerResponse ? <p>Seller: {row.sellerResponse}</p> : null}
          {row.decision ? <p>Decision: {row.decision}</p> : null}
          {row.status === "open" ? (
            <form className="desk-form" onSubmit={(event) => { event.preventDefault(); void respond(row.id); }}>
              <label>Seller response<textarea value={responses[row.id] ?? ""} onChange={(event) => setResponses({ ...responses, [row.id]: event.target.value })} /></label>
              <button type="submit">Send response</button>
            </form>
          ) : null}
          {row.status === "open" || row.status === "seller_responded" ? <button type="button" onClick={() => void review(row.id)}>Send to administrator</button> : null}
          <label>Evidence<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void upload(row.id, event.target.files?.[0])} /></label>
          <ol>{row.timeline.map((event, index) => <li key={`${event.kind}-${index}`}>{event.detail}</li>)}</ol>
        </article>
      ))}
    </main>
  );
}
