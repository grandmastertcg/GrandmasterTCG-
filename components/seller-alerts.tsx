"use client";

import { useEffect, useState } from "react";

type Alert = { id: string; title: string; body: string; listingId: string | null; readAt: string | null };

export function SellerAlerts({ token }: { token: string }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  async function load() {
    const response = await fetch("/api/account/alerts", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setState("error");
      setMessage(body.error || "Seller alerts could not be loaded.");
      return;
    }
    setAlerts(body.alerts ?? []);
    setState("ready");
  }

  useEffect(() => {
    if (!token) return;
    void load();
  }, [token]);

  async function markRead(id: string) {
    const response = await fetch("/api/account/alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id })
    });
    if (response.ok) await load();
  }

  const unread = alerts.filter((alert) => !alert.readAt);
  return (
    <section className="account-panel" aria-labelledby="seller-alerts-title">
      <h2 id="seller-alerts-title">Low-stock alerts</h2>
      <p>These alerts stay in this account. Email is not sent.</p>
      {state === "loading" ? <p>Loading seller alerts.</p> : null}
      {state === "error" ? <p role="status">{message}</p> : null}
      {state === "ready" && unread.length === 0 ? <p>No low-stock alerts.</p> : null}
      {unread.map((alert) => (
        <p key={alert.id}>
          <strong>{alert.title}.</strong> {alert.body}{" "}
          {alert.listingId ? <a href="/account/inventory">Open inventory</a> : null}{" "}
          <button type="button" onClick={() => void markRead(alert.id)}>Mark as read</button>
        </p>
      ))}
    </section>
  );
}
