"use client";

import { useEffect, useState } from "react";
import { AdminNav } from "@/components/admin-nav";
import { LoadingBlock } from "@/components/loading-block";
import { poundsFromPence } from "@/lib/finance-definitions";
import { freshAuth, stepHeaders } from "@/lib/fresh-auth";
import { supabase } from "@/lib/supabase-browser";

type Report = {
  ledger: {
    environment: string;
    paidOrderCount: number;
    lines: { key: string; label: string; pence: number | null; status: string; note: string }[];
    monthly: { month: string; gmvPence: number; commissionPence: number; postagePence: number; orderCount: number }[];
    annual: { year: string; gmvPence: number; commissionPence: number; postagePence: number; orderCount: number }[];
    notes: string[];
  };
  reconciliation?: {
    environment: string;
    stripeApiQueried: boolean;
    paidOrders: number;
    ordersMissingFee: number;
    ordersMissingSource: number;
    incomplete: boolean;
    parcelsMissingTransfer: number;
    refundsMissingId: number;
    failedWebhooks: number;
    issues: { kind: string; record: string; detail: string }[];
    notes: string[];
  };
};

export default function AdminReportsPage() {
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out" | "mfa">("loading");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [headers, setHeaders] = useState<HeadersInit>({});

  async function load(nextHeaders: HeadersInit) {
    const response = await fetch("/api/admin/reports", { headers: nextHeaders, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (response.status === 403 && body.code === "step_up_required") {
      setState("mfa");
      return;
    }
    if (!response.ok) throw new Error(body.error || "The report could not be loaded.");
    setHeaders(nextHeaders);
    setReport(body as Report);
    setState("ready");
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const access = data.session?.access_token ?? "";
      if (!access) {
        setState("signed-out");
        return;
      }
      try {
        await load({ Authorization: `Bearer ${access}` });
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "The report could not be loaded.");
        setState("error");
      }
    });
  }, []);

  async function confirm() {
    const proof = await freshAuth("sensitive-export", code);
    if ("error" in proof) {
      setMessage(proof.error || "That authenticator code was not accepted.");
      return;
    }
    try {
      await load(stepHeaders(proof));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The report could not be loaded.");
      setState("error");
    }
  }

  async function download() {
    const response = await fetch("/api/admin/reports?format=csv", { headers, cache: "no-store" });
    if (!response.ok) {
      setMessage("The CSV export needs a fresh authenticator confirmation.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "grandmastertcg-accounts.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (state === "loading") return <main className="desk"><LoadingBlock label="Loading financial reports." /></main>;
  if (state === "signed-out") return <main className="desk"><p>Please sign in as an administrator.</p></main>;
  if (state === "mfa") {
    return (
      <main className="desk">
        <h1>Financial reports</h1>
        <label className="desk-code">Authenticator code<input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" /></label>
        <button type="button" onClick={() => void confirm()}>Confirm</button>
        {message ? <p role="alert">{message}</p> : null}
      </main>
    );
  }
  if (state === "error" || !report) return <main className="desk"><p role="alert">{message || "The report could not be loaded."}</p></main>;

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Financial reports</h1>
          <p>Recorded figures stay separate from estimates and unconfirmed Stripe costs. Environment: {report.ledger.environment}.</p>
        </div>
        <div>
          <AdminNav current="/admin/reports" />
          <button type="button" onClick={() => void download()}>Download accounting CSV</button>
        </div>
      </header>
      {report.ledger.paidOrderCount === 0 ? <p className="desk-empty">No paid orders are recorded. Empty reports stay at zero rather than inventing sales.</p> : null}
      <section className="desk-table">
        {report.ledger.lines.map((item) => (
          <article key={item.key}>
            <div><strong>{item.label}</strong><span>{item.note}</span></div>
            <b>{poundsFromPence(item.pence)}<small>{item.status}</small></b>
          </article>
        ))}
      </section>
      <section className="desk-table">
        <h2>Monthly</h2>
        {report.ledger.monthly.length === 0 ? <p className="desk-empty">No monthly sales yet.</p> : report.ledger.monthly.map((row) => (
          <article key={row.month}><div><strong>{row.month}</strong><span>{row.orderCount} paid orders</span></div><b>{poundsFromPence(row.gmvPence)}<small>commission {poundsFromPence(row.commissionPence)}</small></b></article>
        ))}
      </section>
      <section className="desk-table">
        <h2>Annual</h2>
        {report.ledger.annual.length === 0 ? <p className="desk-empty">No annual sales yet.</p> : report.ledger.annual.map((row) => (
          <article key={row.year}><div><strong>{row.year}</strong><span>{row.orderCount} paid orders</span></div><b>{poundsFromPence(row.gmvPence)}</b></article>
        ))}
      </section>
      <section className="desk-table">
        <h2>Notes</h2>
        {report.ledger.notes.map((note) => <p key={note}>{note}</p>)}
      </section>
      {report.reconciliation ? (
        <section className="desk-table">
          <h2>Stripe reconciliation</h2>
          <p>Environment: {report.reconciliation.environment}. Stripe API queried: {report.reconciliation.stripeApiQueried ? "yes" : "no"}.</p>
          {report.reconciliation.incomplete ? <p role="alert">Incomplete reconciliation. Missing Stripe source records and missing fees are flagged. No missing amount was invented.</p> : null}
          <article><div><strong>Paid orders missing a fee</strong><span>A missing reading is not treated as zero.</span></div><b>{report.reconciliation.ordersMissingFee}</b></article>
          <article><div><strong>Paid orders missing a Stripe source</strong><span>A local order without a Stripe checkout or charge stays unmatched.</span></div><b>{report.reconciliation.ordersMissingSource}</b></article>
          <article><div><strong>Released parcels missing a transfer</strong></div><b>{report.reconciliation.parcelsMissingTransfer}</b></article>
          <article><div><strong>Refunds missing a Stripe id</strong></div><b>{report.reconciliation.refundsMissingId}</b></article>
          <article><div><strong>Webhook errors</strong></div><b>{report.reconciliation.failedWebhooks}</b></article>
          {report.reconciliation.issues.length === 0 ? <p className="desk-empty">No mismatched stored records.</p> : report.reconciliation.issues.map((issue) => (
            <article key={`${issue.kind}-${issue.record}`}><div><strong>{issue.kind}</strong><span>{issue.detail}</span></div></article>
          ))}
          {report.reconciliation.notes.map((note) => <p key={note}>{note}</p>)}
        </section>
      ) : null}
    </main>
  );
}
