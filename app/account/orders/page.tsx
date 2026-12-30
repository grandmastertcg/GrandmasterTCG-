"use client";

import { FormEvent, useEffect, useState } from "react";
import { LoadingBlock } from "@/components/loading-block";
import { supabase } from "@/lib/supabase-browser";
import { CARRIERS, validTracking } from "@/lib/shipping";

type Item = { name: string; quantity: number; unitPricePence: number };
type Parcel = {
  id: string;
  orderId: string;
  role: string;
  sellerName: string;
  trackingNumber: string | null;
  delivery: string;
  deliveryLabel: string;
  paymentLabel: string;
  disputeLabel: string;
  payoutLabel: string;
  payoutEligible: boolean;
  nextActions: string[];
  items: Item[];
  timeline: { kind: string; at: string | null; detail: string }[];
};
type Desk = { orders: { orderId: string; parcelCount: number; partial: boolean; parcels: Parcel[] }[]; counts: { awaitingDispatch: number; delayed: number; held: number } };

function money(pence: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character] ?? character));
}

function printPackingSlips(parcels: Parcel[]) {
  const sheet = window.open("", "_blank", "noopener,noreferrer");
  if (!sheet) return false;
  const body = parcels.map((parcel) => {
    const rows = parcel.items.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${item.quantity}</td><td>${money(item.unitPricePence)}</td></tr>`).join("");
    return `<article class="slip"><p>GrandmasterTCG packing slip</p><h1>Parcel ${escapeHtml(parcel.id.slice(0, 8).toUpperCase())}</h1><p>${escapeHtml(parcel.sellerName)}</p><p>${escapeHtml(parcel.deliveryLabel)}</p><table><thead><tr><th>Card</th><th>Qty</th><th>Price</th></tr></thead><tbody>${rows}</tbody></table></article>`;
  }).join("");
  sheet.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Packing slips</title><style>body{font-family:Arial,sans-serif;color:#111} .slip{break-after:page;padding:16px} table{width:100%;border-collapse:collapse} td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}</style></head><body>${body}<script>window.addEventListener("load",()=>window.print())</script></body></html>`);
  sheet.document.close();
  return true;
}

export default function OrdersPage() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [desk, setDesk] = useState<Desk | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [message, setMessage] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [delivery, setDelivery] = useState("");
  const [carrier, setCarrier] = useState("Royal Mail");
  const [tracking, setTracking] = useState<Record<string, string>>({});

  async function load(access: string, nextQ = q, nextRole = role, nextDelivery = delivery) {
    const params = new URLSearchParams();
    if (nextQ) params.set("q", nextQ);
    if (nextRole) params.set("role", nextRole);
    if (nextDelivery) params.set("delivery", nextDelivery);
    const response = await fetch(`/api/account/orders?${params}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Orders could not be loaded.");
    setDesk(body);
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
        setMessage(error instanceof Error ? error.message : "Orders could not be loaded.");
        setState("error");
      }
    });
  }, []);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    setState("loading");
    try {
      await load(token);
      setState("ready");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Orders could not be loaded.");
      setState("error");
    }
  }

  async function act(id: string, action: "ship" | "receive" | "undo") {
    const trackingNumber = (tracking[id] ?? "").trim();
    if (action === "ship" && !validTracking(trackingNumber)) {
      setMessage("Enter a tracking number. Every parcel must be tracked.");
      return;
    }
    const response = await fetch(`/api/account/shipments/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, carrier, trackingNumber })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(body.error || "That parcel could not be updated.");
      return;
    }
    setMessage(body.message || "Parcel updated.");
    await load(token);
  }

  if (!ready || state === "loading") return <main className="account"><LoadingBlock label="Loading orders." /></main>;
  if (state === "signed-out") return <main className="account"><header className="account-top"><div><h1>Orders</h1><p>Please sign in to see orders.</p></div><a href="/login">Sign in</a></header></main>;
  if (state === "error") return <main className="account"><header className="account-top"><div><h1>Orders</h1><p role="alert">{message || "Orders could not be loaded."}</p></div><a href="/account">Account</a></header></main>;

  const parcels = desk?.orders.flatMap((order) => order.parcels) ?? [];
  return (
    <main className="account">
      <header className="account-top">
        <div>
          <h1>Orders</h1>
          <p>Buyer and seller parcels stay separate. Delivery, payment, disputes and payouts are shown as different statuses.</p>
        </div>
        <div>
          <a href="/account">Account</a>
          <a href="/account/cases">Protection cases</a>
          <a href="/account/notifications">Notifications</a>
        </div>
      </header>
      {message ? <p role="status">{message}</p> : null}
      <section className="account-panel">
        <p>Awaiting dispatch: {desk?.counts.awaitingDispatch ?? 0}. Delayed: {desk?.counts.delayed ?? 0}. Payout holds: {desk?.counts.held ?? 0}.</p>
        <form className="desk-form" onSubmit={search}>
          <label>Search orders<input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Parcel, tracking, seller or card" /></label>
          <label>View<select value={role} onChange={(event) => setRole(event.target.value)}><option value="all">All</option><option value="buyer">Purchases</option><option value="seller">Sales</option></select></label>
          <label>Delivery<select value={delivery} onChange={(event) => setDelivery(event.target.value)}><option value="">Any delivery status</option><option value="awaiting_dispatch">Awaiting dispatch</option><option value="posted">Posted</option><option value="delayed">Delayed</option><option value="delivered">Delivered</option><option value="received">Buyer confirmed receipt</option><option value="refunded">Refunded</option></select></label>
          <button type="submit">Apply filters</button>
        </form>
        {parcels.some((parcel) => parcel.nextActions.includes("print_packing_slip")) ? <button type="button" onClick={() => { if (!printPackingSlips(parcels.filter((parcel) => parcel.nextActions.includes("print_packing_slip")))) setMessage("Allow pop-up windows to print."); }}>Print packing slips</button> : null}
      </section>
      {(!desk || desk.orders.length === 0) ? <section className="account-panel"><h2>No orders match</h2><p>Paid purchases and sales appear here. Nothing is waiting in this view.</p></section> : null}
      {desk?.orders.map((order) => (
        <section className="account-panel" key={order.orderId}>
          <h2>Order {order.orderId.slice(0, 8).toUpperCase()}</h2>
          <p>{order.parcelCount} parcel{order.parcelCount === 1 ? "" : "s"}{order.partial ? ". This order is partly posted." : "."}</p>
          {order.parcels.map((parcel) => (
            <article key={parcel.id}>
              <h3>{parcel.sellerName}</h3>
              <p>Delivery: {parcel.deliveryLabel}. Payment: {parcel.paymentLabel}. Dispute: {parcel.disputeLabel}. Payout: {parcel.payoutLabel}.</p>
              <p>{parcel.payoutEligible ? "This parcel currently meets the payout rules." : "This parcel is not eligible for payout."}</p>
              <ul>{parcel.items.map((item) => <li key={item.name}>{item.name} × {item.quantity}</li>)}</ul>
              {parcel.nextActions.includes("confirm_dispatch") || parcel.nextActions.includes("update_tracking") ? (
                <form className="desk-form" onSubmit={(event) => { event.preventDefault(); void act(parcel.id, "ship"); }}>
                  <label>Courier<select value={carrier} onChange={(event) => setCarrier(event.target.value)}>{CARRIERS.map((name) => <option key={name}>{name}</option>)}</select></label>
                  <label>Tracking number<input value={tracking[parcel.id] ?? parcel.trackingNumber ?? ""} onChange={(event) => setTracking({ ...tracking, [parcel.id]: event.target.value })} /></label>
                  <button type="submit">{parcel.trackingNumber ? "Update tracking" : "Confirm dispatch"}</button>
                </form>
              ) : null}
              {parcel.nextActions.includes("confirm_receipt") ? <button type="button" onClick={() => void act(parcel.id, "receive")}>Confirm receipt</button> : null}
              {parcel.nextActions.includes("undo_receipt") ? <button type="button" onClick={() => void act(parcel.id, "undo")}>Undo receipt</button> : null}
              {parcel.nextActions.includes("print_packing_slip") ? <button type="button" onClick={() => { if (!printPackingSlips([parcel])) setMessage("Allow pop-up windows to print."); }}>Print packing slip</button> : null}
              {parcel.nextActions.includes("open_case") ? <p><a href={`/account/cases?parcel=${parcel.id}`}>Report a problem</a></p> : null}
              <p><a href={`/account/parcels/${parcel.id}`}>Open tracking</a></p>
              <ol>{parcel.timeline.map((event, index) => <li key={`${event.kind}-${index}`}>{event.detail}{event.at ? ` ${new Date(event.at).toLocaleString("en-GB")}` : ""}</li>)}</ol>
            </article>
          ))}
        </section>
      ))}
    </main>
  );
}
