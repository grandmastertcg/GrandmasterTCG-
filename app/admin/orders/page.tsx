"use client";

import { useEffect, useState } from "react";
import { AdminNav } from "@/components/admin-nav";
import { LoadingBlock } from "@/components/loading-block";
import { freshAuth, stepHeaders } from "@/lib/fresh-auth";
import { supabase } from "@/lib/supabase-browser";

type Parcel = { id: string; orderId: string; sellerName: string; trackingNumber: string | null; deliveryLabel: string; paymentLabel: string; disputeLabel: string; payoutLabel: string; payoutEligible: boolean };

export default function AdminOrdersPage() {
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out" | "mfa">("loading");
  const [message, setMessage] = useState("");
  const [rows, setRows] = useState<Parcel[]>([]);
  const [q, setQ] = useState("");
  const [delivery, setDelivery] = useState("");
  const [payout, setPayout] = useState("");
  const [code, setCode] = useState("");
  const [headers, setHeaders] = useState<HeadersInit>({});

  async function load(nextHeaders: HeadersInit, query = q, deliveryFilter = delivery, payoutFilter = payout) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (deliveryFilter) params.set("delivery", deliveryFilter);
    if (payoutFilter) params.set("payout", payoutFilter);
    const response = await fetch(`/api/admin/orders?${params.toString()}`, { headers: nextHeaders, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (response.status === 403 && body.code === "step_up_required") {
      setState("mfa");
      return;
    }
    if (!response.ok) throw new Error(body.error || "Orders could not be loaded.");
    setHeaders(nextHeaders);
    setRows(body.parcels ?? []);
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
        setMessage(error instanceof Error ? error.message : "Orders could not be loaded.");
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
      setMessage(error instanceof Error ? error.message : "Orders could not be loaded.");
      setState("error");
    }
  }

  if (state === "loading") return <main className="desk"><LoadingBlock label="Loading shop orders." /></main>;
  if (state === "signed-out") return <main className="desk"><p>Please sign in.</p></main>;
  if (state === "mfa") {
    return (
      <main className="desk">
        <h1>Shop orders</h1>
        <label className="desk-code">Authenticator code<input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" /></label>
        <button type="button" onClick={() => void confirm()}>Confirm</button>
        {message ? <p role="alert">{message}</p> : null}
      </main>
    );
  }
  if (state === "error") return <main className="desk"><p role="alert">{message}</p></main>;

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <h1>Shop orders</h1>
          <p>Administrator view of paid parcels. Delivery, payment, disputes and payouts stay separate. Refunds stay on Transactions.</p>
        </div>
        <AdminNav current="/admin/orders" />
      </header>
      <section className="desk-form">
        <label>Search<input value={q} onChange={(event) => setQ(event.target.value)} /></label>
        <label>Delivery
          <select value={delivery} onChange={(event) => setDelivery(event.target.value)}>
            <option value="">All delivery states</option>
            <option value="awaiting_dispatch">Awaiting dispatch</option>
            <option value="posted">Posted</option>
            <option value="delayed">Delayed</option>
            <option value="delivered">Delivered</option>
            <option value="refunded">Refunded</option>
          </select>
        </label>
        <label>Payout
          <select value={payout} onChange={(event) => setPayout(event.target.value)}>
            <option value="">All payout states</option>
            <option value="held">Held</option>
            <option value="waiting_review">Waiting review</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </select>
        </label>
        <button type="button" onClick={() => void load(headers, q, delivery, payout).catch((error) => setMessage(error instanceof Error ? error.message : "Orders could not be loaded."))}>Apply filters</button>
      </section>
      {message ? <p role="alert">{message}</p> : null}
      {rows.length === 0 ? <section className="desk-table"><h2>No paid parcels</h2><p className="desk-empty">Paid orders appear here after checkout.</p></section> : null}
      <section className="desk-table">
        {rows.map((row) => (
          <article key={row.id}>
            <div>
              <strong>{row.sellerName}</strong>
              <span>Order {row.orderId.slice(0, 8).toUpperCase()}. Tracking {row.trackingNumber || "not posted"}.</span>
              <span>Delivery: {row.deliveryLabel}. Payment: {row.paymentLabel}. Dispute: {row.disputeLabel}. Payout: {row.payoutLabel}.</span>
              <span>{row.payoutEligible ? "This parcel currently meets the payout rules." : "This parcel is not eligible for payout."}</span>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
