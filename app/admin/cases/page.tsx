"use client";

import { useEffect, useState } from "react";
import { LoadingBlock } from "@/components/loading-block";
import { supabase } from "@/lib/supabase-browser";

type CaseRow = { id: string; kind: string; status: string; reason: string; seller_response: string; decision: string };

export default function AdminCasesPage() {
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [message, setMessage] = useState("");
  const [token, setToken] = useState("");
  const [rows, setRows] = useState<CaseRow[]>([]);
  const [decision, setDecision] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState<Record<string, string>>({});

  async function load(access: string) {
    const response = await fetch("/api/admin/cases", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Cases could not be loaded.");
    setRows(body.cases ?? []);
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const access = data.session?.access_token ?? "";
      setToken(access);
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

  async function decide(id: string, status: string) {
    const response = await fetch("/api/admin/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ caseId: id, status, decision: decision[id] ?? "", refundPence: amount[id] ? Number(amount[id]) : null })
    });
    const body = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Decision saved." : body.error || "The decision could not be saved.");
    if (response.ok) await load(token);
  }

  if (state === "loading") return <main className="account"><LoadingBlock label="Loading protection cases." /></main>;
  if (state === "signed-out") return <main className="account"><p>Please sign in.</p></main>;
  if (state === "error") return <main className="account"><p role="alert">{message}</p></main>;

  return (
    <main className="account">
      <header className="account-top">
        <div>
          <h1>Protection cases</h1>
          <p>Administrator review uses the existing refund rules. A decision does not create a new customer policy.</p>
          <p><a href="/admin">Transactions</a> · <a href="/admin/orders">Shop orders</a></p>
        </div>
      </header>
      {message ? <p role="status">{message}</p> : null}
      {rows.length === 0 ? <section className="account-panel"><h2>No cases</h2><p>Open protection cases appear here.</p></section> : null}
      {rows.map((row) => (
        <article className="account-panel" key={row.id}>
          <h2>{row.kind.replaceAll("_", " ")}</h2>
          <p>Status: {row.status.replaceAll("_", " ")}.</p>
          <p>{row.reason}</p>
          {row.seller_response ? <p>Seller: {row.seller_response}</p> : null}
          {row.status === "awaiting_admin" ? (
            <>
              <label>Decision<textarea value={decision[row.id] ?? ""} onChange={(event) => setDecision({ ...decision, [row.id]: event.target.value })} /></label>
              <label>Partial refund pence<input value={amount[row.id] ?? ""} onChange={(event) => setAmount({ ...amount, [row.id]: event.target.value })} /></label>
              <button type="button" onClick={() => void decide(row.id, "decided_refund")}>Full refund</button>
              <button type="button" onClick={() => void decide(row.id, "decided_partial_refund")}>Partial refund</button>
              <button type="button" onClick={() => void decide(row.id, "decided_release")}>Release hold</button>
            </>
          ) : null}
        </article>
      ))}
    </main>
  );
}
