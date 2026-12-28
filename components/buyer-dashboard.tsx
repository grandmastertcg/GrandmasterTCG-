"use client";

import { useEffect, useState } from "react";
import { importDeviceSavedSearches } from "@/lib/saved-searches";
import { supabase } from "@/lib/supabase-browser";

type Saved = { id: string; label: string; href: string; notify_enabled: boolean };
type Wish = { id: string; name: string };
type Alert = { id: string; title: string; read_at: string | null };

export function BuyerDashboard({
  ready,
  purchaseCount,
  purchaseError
}: {
  ready: boolean;
  purchaseCount: number;
  purchaseError: string;
}) {
  const [token, setToken] = useState("");
  const [searches, setSearches] = useState<Saved[]>([]);
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [searchState, setSearchState] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [wishState, setWishState] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertState, setAlertState] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [alertError, setAlertError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [wishError, setWishError] = useState("");

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const access = data.session?.access_token ?? "";
      setToken(access);
      if (!access) {
        setSearchState("signed-out");
        setWishState("signed-out");
        setAlertState("signed-out");
        return;
      }
      await importDeviceSavedSearches(access);
      try {
        const response = await fetch("/api/account/saved-searches", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
        const body = await response.json().catch(() => ({}));
        if (response.status === 503 || body.ready === false) {
          setSearches([]);
          setSearchState("ready");
        } else {
          if (!response.ok) throw new Error(body.error || "Saved searches could not be loaded.");
          setSearches(Array.isArray(body.items) ? body.items : []);
          setSearchState("ready");
        }
      } catch (error) {
        setSearchError(error instanceof Error ? error.message : "Saved searches could not be loaded.");
        setSearchState("error");
      }
      try {
        const response = await fetch("/api/account/collection?view=wishlist", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "The wishlist could not be loaded.");
        setWishes(Array.isArray(body.items) ? body.items : []);
        setWishState("ready");
      } catch (error) {
        setWishError(error instanceof Error ? error.message : "The wishlist could not be loaded.");
        setWishState("error");
      }
      try {
        const response = await fetch("/api/account/collection?view=alerts", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "Notifications could not be loaded.");
        setAlerts(Array.isArray(body.alerts) ? body.alerts : []);
        setAlertState("ready");
      } catch (error) {
        setAlertError(error instanceof Error ? error.message : "Notifications could not be loaded.");
        setAlertState("error");
      }
    });
  }, []);

  return (
    <section className="account-panel" id="buyer-orders" aria-labelledby="buyer-dashboard-heading">
      <h2 id="buyer-dashboard-heading">Buying</h2>
      <nav className="account-nav" aria-label="Buying">
        <a href="#buyer-orders">Orders</a>
        <a href="/account/collection?tab=Wishlist">Wishlist</a>
        <a href="#buyer-searches">Saved searches</a>
        <a href="/account/messages">Messages</a>
        <a href="#buyer-notifications">Notifications</a>
        <a href="/account/reviews">Reviews</a>
        <a href="/support">Support</a>
      </nav>
      {!ready ? <p>Loading your purchases.</p> : null}
      {ready && purchaseError ? <p className="mk-empty" role="alert">{purchaseError}</p> : null}
      {ready && !purchaseError && purchaseCount === 0 ? <p className="mk-empty">No paid purchases yet. Order history, tracking, refunds and disputes appear here after a purchase.</p> : null}
      {ready && !purchaseError && purchaseCount > 0 ? <p>{purchaseCount} purchase{purchaseCount === 1 ? "" : "s"} in your order history. Open a parcel to follow delivery, refund or dispute status.</p> : null}

      <h3 id="buyer-searches">Saved searches</h3>
      {searchState === "loading" ? <p>Loading saved searches.</p> : null}
      {searchState === "signed-out" ? <p className="mk-empty"><a href="/login">Sign in</a> to keep searches with your account.</p> : null}
      {searchState === "error" ? <p className="mk-empty" role="alert">{searchError}</p> : null}
      {searchState === "ready" && searches.length === 0 ? <p className="mk-empty">No searches are saved to this account. Save a search from the market.</p> : null}
      {searchState === "ready" && searches.map((item) => (
        <p key={item.id}>
          <a href={item.href}>{item.label}</a>
          {item.notify_enabled ? " · Matching-listing alerts on" : " · Matching-listing alerts off"}
          {token ? (
            <button type="button" onClick={() => {
              void fetch("/api/account/saved-searches", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                body: JSON.stringify({ action: "notify", id: item.id, notifyEnabled: !item.notify_enabled })
              }).then(async (response) => {
                if (!response.ok) return;
                setSearches((current) => current.map((row) => row.id === item.id ? { ...row, notify_enabled: !row.notify_enabled } : row));
              });
            }}>{item.notify_enabled ? "Turn alerts off" : "Turn alerts on"}</button>
          ) : null}
        </p>
      ))}

      <h3>Saved cards</h3>
      {wishState === "loading" ? <p>Loading saved cards.</p> : null}
      {wishState === "signed-out" ? <p className="mk-empty"><a href="/login">Sign in</a> to see saved cards.</p> : null}
      {wishState === "error" ? <p className="mk-empty" role="alert">{wishError}</p> : null}
      {wishState === "ready" && wishes.length === 0 ? <p className="mk-empty">Your wishlist is empty. Save a confirmed printing from a listing.</p> : null}
      {wishState === "ready" && wishes.length > 0 ? <p>{wishes.length} saved card{wishes.length === 1 ? "" : "s"}. <a href="/account/collection?tab=Wishlist">Open the wishlist</a>.</p> : null}

      <h3 id="buyer-notifications">Notifications</h3>
      {alertState === "loading" ? <p>Loading notifications.</p> : null}
      {alertState === "signed-out" ? <p className="mk-empty"><a href="/login">Sign in</a> to see notifications.</p> : null}
      {alertState === "error" ? <p className="mk-empty" role="alert">{alertError}</p> : null}
      {alertState === "ready" && alerts.length === 0 ? <p className="mk-empty">No notifications yet. Alerts stay in this account. Email is not sent.</p> : null}
      {alertState === "ready" && alerts.length > 0 ? <p>{alerts.length} notification{alerts.length === 1 ? "" : "s"}. <a href="/account/collection?tab=Alerts">Open notifications</a>.</p> : null}
    </section>
  );
}
