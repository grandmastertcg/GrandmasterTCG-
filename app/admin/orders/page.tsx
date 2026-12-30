"use client";

import { useEffect, useState } from "react";
import { LoadingBlock } from "@/components/loading-block";
import { supabase } from "@/lib/supabase-browser";

type Parcel = { id: string; orderId: string; sellerName: string; trackingNumber: string | null; deliveryLabel: string; paymentLabel: string; disputeLabel: string; payoutLabel: string; payoutEligible: boolean };

export default function AdminOrdersPage() {
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [message, setMessage] = useState("");
  const [rows, setRows] = useState<Parcel[]>([]);
  const [q, setQ] = useState("");

  async function load(access: string, query = q) {
    const response = await fetch(`/api/admin/orders?q=${encodeURIComponent(query)}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Orders could not be loaded.");
    setRows(body.parcels ?? []);
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const access = data.session?.access_token ?? "";
      if (!access) {
        setState("signed-out");
        return;
      }
      try {
        await load(access);
        setState("ready");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Orders could not be loaded.");
        setState("error");
      }
    });
  }, []);

  if (state === "loading") return <main className="account"><LoadingBlock label="Loading shop orders." /></main>;
  if (state === "signed-out") return <main className="account"><p>Please sign in.</p></main>;
  if (state === "error") return <main className="account"><p role="alert">{message}</p></main>;

  return (
    <main className="account">
      <header className="account-top">
        <div>
          <h1>Shop orders</h1>
          <p>Administrator view of paid parcels. Delivery, payment, disputes and payouts stay separate.</p>
          <p><a href="/admin">Transactions</a> · <a href="/admin/cases">Protection cases</a></p>
        </div>
      </header>
      <section className="account-panel">
        <label>Search<input value={q} onChange={(event) => setQ(event.target.value)} /></label>
        <button type="button" onClick={() => void supabase.auth.getSession().then(({ data }) => load(data.session?.access_token ?? "", q).catch((error) => setMessage(error instanceof Error ? error.message : "Orders could not be loaded.")))}>Apply search</button>
      </section>
      {rows.length === 0 ? <section className="account-panel"><h2>No paid parcels</h2><p>Paid orders appear here after checkout.</p></section> : null}
      {rows.map((row) => (
        <article className="account-panel" key={row.id}>
          <h2>{row.sellerName}</h2>
          <p>Order {row.orderId.slice(0, 8).toUpperCase()}. Tracking {row.trackingNumber || "not posted"}.</p>
          <p>Delivery: {row.deliveryLabel}. Payment: {row.paymentLabel}. Dispute: {row.disputeLabel}. Payout: {row.payoutLabel}.</p>
          <p>{row.payoutEligible ? "This parcel currently meets the payout rules." : "This parcel is not eligible for payout."}</p>
        </article>
      ))}
    </main>
  );
}
