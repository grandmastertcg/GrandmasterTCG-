"use client";

import { useEffect, useState } from "react";
import { AdminNav } from "@/components/admin-nav";
import { LoadingBlock } from "@/components/loading-block";
import { freshAuth, stepHeaders } from "@/lib/fresh-auth";
import { poundsFromPence } from "@/lib/finance-definitions";
import { supabase } from "@/lib/supabase-browser";

type Overview = {
  overview: Record<string, number>;
  sellers: Record<string, number>;
  orders: Record<string, number>;
  finance: { environment: string; pendingTransfers: number; financialHolds: number; lines: { key: string; label: string; pence: number | null; status: string; note: string }[] };
  system: Record<string, string | number>;
  alerts: string[];
  recentActions: { action: string; createdAt: string; detail: string }[];
};

export default function AdminOverviewPage() {
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out" | "mfa">("loading");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [data, setData] = useState<Overview | null>(null);

  async function load(headers: HeadersInit) {
    const response = await fetch("/api/admin/overview", { headers, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (response.status === 403 && body.code === "step_up_required") {
      setState("mfa");
      return;
    }
    if (!response.ok) throw new Error(body.error || "The overview could not be loaded.");
    setData(body as Overview);
    setState("ready");
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data: session }) => {
      const access = session.session?.access_token ?? "";
      if (!access) {
        setState("signed-out");
        return;
      }
      try {
        await load({ Authorization: `Bearer ${access}` });
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "The overview could not be loaded.");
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
      setMessage(error instanceof Error ? error.message : "The overview could not be loaded.");
      setState("error");
    }
  }

  if (state === "loading") return <main className="desk"><LoadingBlock label="Loading the administrator overview." /></main>;
  if (state === "signed-out") return <main className="desk"><p>Please sign in as an administrator.</p></main>;
  if (state === "mfa") {
    return (
      <main className="desk">
        <h1>Administrator overview</h1>
        <p>A fresh authenticator code is required before these figures can be read.</p>
        <label className="desk-code">Authenticator code<input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" /></label>
        <button type="button" onClick={() => void confirm()}>Confirm</button>
        {message ? <p role="alert">{message}</p> : null}
      </main>
    );
  }
  if (state === "error" || !data) return <main className="desk"><p role="alert">{message || "The overview could not be loaded."}</p></main>;

  const cards = [
    ["Accounts", data.overview.accounts],
    ["Private sellers", data.overview.privateSellers],
    ["Business sellers", data.overview.businessSellers],
    ["Verified business sellers", data.overview.verifiedBusinessSellers],
    ["Active accounts", data.overview.activeAccounts],
    ["Suspended accounts", data.overview.suspendedAccounts],
    ["Listings", data.overview.listings],
    ["Available stock", data.overview.availableStock],
    ["Catalogue coverage %", data.overview.catalogueCoverage],
    ["Paid orders", data.overview.paidOrders],
    ["Completed sales", data.overview.completedSales],
    ["Pending approvals", data.overview.pendingApprovals],
    ["Support notes", data.overview.openSupport]
  ] as const;

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Administrator overview</h1>
          <p>Read-only marketplace figures. Refunds, payouts and other money actions stay on Transactions.</p>
        </div>
        <AdminNav current="/admin/overview" />
      </header>
      {data.alerts.length ? <section className="desk-alert" role="status"><h2>Unresolved alerts</h2><ul>{data.alerts.map((alert) => <li key={alert}>{alert}</li>)}</ul></section> : <p className="desk-empty">No unresolved alerts.</p>}
      <section className="overview-grid">
        {cards.map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </section>
      <section className="desk-table">
        <h2>Seller management</h2>
        <p>Read-only seller figures. Verification, restrictions and payouts stay on Support and Transactions.</p>
        <article><div><strong>Pending business discount approvals</strong><span>Unapproved seller commission rows.</span></div><b>{data.sellers.verificationPending}</b></article>
        <article><div><strong>Verified business sellers</strong><span>Approved business discount.</span></div><b>{data.sellers.businessDiscountApprovals}</b></article>
        <article><div><strong>Suspended accounts</strong><span>Selling is suspended.</span></div><b>{data.sellers.suspendedAccounts}</b></article>
        <article><div><strong>Restricted accounts</strong><span>Selling is restricted.</span></div><b>{data.sellers.restrictedAccounts}</b></article>
        <article><div><strong>Outstanding seller debt</strong><span>{data.sellers.outstandingDebtAccounts} accounts.</span></div><b>{poundsFromPence(data.sellers.outstandingDebtPence)}</b></article>
        <article><div><strong>Seller financial exposure</strong><span>Unreleased seller proceeds. Not marketplace revenue.</span></div><b>{poundsFromPence(data.sellers.financialExposurePence)}</b></article>
        <article><div><strong>Listing moderation</strong><span>Pending catalogue reviews.</span></div><b>{data.sellers.listingModeration}</b></article>
        <article><div><strong>Counterfeit reports</strong><span>Protection cases marked counterfeit.</span></div><b>{data.sellers.counterfeitReports}</b></article>
        <article><div><strong>Seller performance</strong><span>{data.sellers.sellersWithSales} sellers with completed sales. Average completed sales {data.sellers.averageCompletedSales}. {data.sellers.sellersWithRefunds} sellers with refunds.</span></div><b>{data.sellers.averageCompletedSales}</b></article>
        <p><a href="/admin/support">Seller support</a> · <a href="/admin/moderation">Moderation</a> · <a href="/admin/orders">Orders</a></p>
      </section>
      <section className="desk-table">
        <h2>Orders</h2>
        <article><div><strong>Awaiting dispatch</strong><span>{data.orders.missingDispatch}</span></div><div><strong>Delayed</strong><span>{data.orders.delayed}</span></div></article>
        <article><div><strong>Refunds</strong><span>{data.orders.refunds}</span></div><div><strong>Failed refunds</strong><span>{data.orders.failedRefunds}</span></div></article>
        <article><div><strong>Disputes</strong><span>{data.orders.disputes}</span></div><div><strong>Open cases</strong><span>{data.orders.openCases}</span></div></article>
        <article><div><strong>Payout eligible</strong><span>{data.orders.payoutEligible}</span></div></article>
        <article><div><strong>Pending seller transfers</strong><span>{data.orders.pendingTransfers}</span></div><div><strong>Financial holds</strong><span>{data.orders.financialHolds}</span></div></article>
      </section>
      <section className="desk-table">
        <h2>Financial overview</h2>
        <p>Environment: {data.finance.environment}. Seller proceeds are not marketplace revenue. Pending transfers: {data.finance.pendingTransfers}. Financial holds: {data.finance.financialHolds}.</p>
        {data.finance.lines.map((item) => (
          <article key={item.key}>
            <div><strong>{item.label}</strong><span>{item.note}</span></div>
            <b>{poundsFromPence(item.pence)}<small>{item.status}</small></b>
          </article>
        ))}
      </section>
      <section className="bar-chart" aria-label="Order status chart">
        <h2>Order status</h2>
        {[["Awaiting dispatch", data.orders.missingDispatch], ["Delayed", data.orders.delayed], ["Open cases", data.orders.openCases]].map(([label, value]) => (
          <p key={String(label)}><span>{label}</span><i style={{ width: `${Math.min(100, Number(value) * 12)}%` }} /><b>{value}</b></p>
        ))}
      </section>
      <section className="desk-table">
        <h2>System</h2>
        <article><div><strong>Webhook errors</strong><span>{String(data.system.webhookErrors)}</span></div></article>
        <article><div><strong>Catalogue reviews</strong><span>{String(data.system.catalogueReviews)}</span></div></article>
        <article><div><strong>Backup</strong><span>{String(data.system.backupNote)}</span></div></article>
        <article><div><strong>Database</strong><span>{String(data.system.databaseHealth)}</span></div></article>
      </section>
      <section className="desk-table">
        <h2>Recent administrator actions</h2>
        {data.recentActions.length === 0 ? <p className="desk-empty">No Round 3 audit events yet.</p> : data.recentActions.map((row) => (
          <article key={`${row.action}-${row.createdAt}`}><div><strong>{row.action}</strong><span>{row.detail}</span></div><b>{new Date(row.createdAt).toLocaleString("en-GB")}</b></article>
        ))}
      </section>
    </main>
  );
}
