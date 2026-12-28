"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { gbp } from "@/lib/catalog";
import type { SellerAnalytics } from "@/lib/seller-analytics";

const empty: SellerAnalytics = {
  grossCardPence: 0,
  postagePence: 0,
  commissionPence: 0,
  stripeFeePence: 0,
  stripeFeesMissing: 0,
  refundedPence: 0,
  pendingPence: 0,
  completedPence: 0,
  orders: 0,
  refundedOrders: 0,
  bestsellers: [],
  history: []
};

export default function AnalyticsPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [summary, setSummary] = useState(empty);
  const [message, setMessage] = useState("");

  async function load(access: string, start = from, end = to) {
    const params = new URLSearchParams();
    if (start) params.set("from", start);
    if (end) params.set("to", end);
    const response = await fetch(`/api/account/analytics?${params}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The sales report could not be loaded.");
      return;
    }
    setSummary(body.summary ?? empty);
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setToken(data.session.access_token);
      await load(data.session.access_token, "", "");
    }).catch(() => setMessage("The sales report could not be loaded."));
  }, [router]);

  const report = `/api/account/analytics?format=csv${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`;
  return (
    <main className="account">
      <header className="account-top">
        <div>
          <a href="/account">Account</a>
          <h1>Sales</h1>
          <p><a href="/account/inventory">Inventory</a></p>
        </div>
      </header>
      {message && <p role="status">{message}</p>}
      <section className="account-panel">
        <h2>Period</h2>
        <form className="inventory-filters" onSubmit={(event) => { event.preventDefault(); void load(token); }}>
          <label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
          <label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
          <button type="submit">Apply</button>
          <button type="button" onClick={async () => {
            const response = await fetch(report, { headers: { Authorization: `Bearer ${token}` } });
            if (!response.ok) {
              setMessage("The report could not be downloaded.");
              return;
            }
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "sales.csv";
            link.click();
            URL.revokeObjectURL(url);
          }}>Download report</button>
        </form>
        <p>Completed payouts are money already released or transferred. Pending payouts are still waiting. These figures are not profit: the cost of the cards and your other expenses are not recorded. Marketplace commission is the amount saved on each sale. A later rate change does not rewrite an existing order. Postage and Stripe processing fees stay separate.</p>
        <p>Estimated seller earnings for this period are completed payouts plus pending payouts, after recorded commission. Stripe fees are shown separately when they have been recorded. This estimate is not a confirmed payout.</p>
        <div className="inventory-stats">
          <p>Estimated earnings <strong>{gbp(summary.completedPence + summary.pendingPence)}</strong></p>
          <p>Commission kept by the shop <strong>{gbp(summary.commissionPence)}</strong></p>
        </div>
        {summary.orders === 0 ? <p>No sales in this period.</p> : null}
        <div className="inventory-stats">
          <p>Gross card sales <strong>{gbp(summary.grossCardPence)}</strong></p>
          <p>Postage charged <strong>{gbp(summary.postagePence)}</strong></p>
          <p>Marketplace commission <strong>{gbp(summary.commissionPence)}</strong></p>
          <p>Stripe processing fees recorded <strong>{gbp(summary.stripeFeePence)}</strong>{summary.stripeFeesMissing ? ` · ${summary.stripeFeesMissing} parcels have no fee recorded` : ""}</p>
          <p>Refunds <strong>{gbp(summary.refundedPence)}</strong></p>
          <p>Pending payouts <strong>{gbp(summary.pendingPence)}</strong></p>
          <p>Completed payouts <strong>{gbp(summary.completedPence)}</strong></p>
          <p>Orders <strong>{summary.orders}</strong></p>
        </div>
      </section>
      <section className="account-panel">
        <h2>Bestselling cards</h2>
        {summary.bestsellers.length === 0 ? <p>No cards have sold in this period.</p> : summary.bestsellers.map((card) => (
          <p key={card.name}>{card.name} · {card.quantity} · {gbp(card.grossPence)}</p>
        ))}
      </section>
      <section className="account-panel">
        <h2>History</h2>
        {summary.history.length === 0 ? <p>No sales days in this period.</p> : summary.history.map((day) => (
          <p key={day.date}>{day.date} · {day.orders} orders · cards {gbp(day.grossCardPence)} · paid out {gbp(day.completedPence)}</p>
        ))}
      </section>
    </main>
  );
}
