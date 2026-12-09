"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";

type Eligible = { shipmentId: string; orderId: string; sellerId: string };
type Written = { id: string; stars: number; body: string; seller_response: string; created_at: string; hidden_at: string | null };
type Received = Written & { buyer_name: string; condition_text: string; packaging_text: string; delivery_text: string; communication_text: string };

export default function ReviewsPage() {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [eligible, setEligible] = useState<Eligible[]>([]);
  const [written, setWritten] = useState<Written[]>([]);
  const [received, setReceived] = useState<Received[]>([]);
  const [stars, setStars] = useState("5");
  const [fields, setFields] = useState({ body: "", condition: "", packaging: "", delivery: "", communication: "" });
  const [response, setResponse] = useState("");
  const [message, setMessage] = useState("");

  async function load(access: string) {
    const result = await fetch("/api/account/reviews", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await result.json().catch(() => ({}));
    if (!result.ok) throw new Error(body.error || "Reviews could not be loaded.");
    setEligible(body.eligible ?? []);
    setWritten(body.written ?? []);
    setReceived(body.received ?? []);
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const access = data.session?.access_token ?? "";
      setToken(access);
      setReady(true);
      if (!access) return;
      try {
        await load(access);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Reviews could not be loaded.");
      }
    });
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const shipmentId = eligible[0]?.shipmentId;
    if (!shipmentId) return;
    setMessage("");
    const result = await fetch("/api/account/reviews", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "submit", shipmentId, stars: Number(stars), ...fields })
    });
    const body = await result.json().catch(() => ({}));
    if (!result.ok) {
      setMessage(body.error || "The review could not be saved.");
      return;
    }
    setFields({ body: "", condition: "", packaging: "", delivery: "", communication: "" });
    await load(token);
  }

  return (
    <main className="account offer-page">
      <h1>Reviews</h1>
      <p><a href="/account">Account</a> · <a href="/account/messages">Messages</a></p>
      <p>A review can be left after a paid parcel is delivered. A seller cannot delete it.</p>
      {!ready ? <p>Loading your reviews.</p> : null}
      {ready && !token ? <p><a href="/login">Sign in</a> to see reviews.</p> : null}
      {message ? <p role="status">{message}</p> : null}
      <section className="account-panel">
        <h2>Completed orders you can review</h2>
        {eligible.length === 0 ? <p>No completed order is waiting for a review.</p> : (
          <form className="offer-settings" onSubmit={submit}>
            <label>Stars
              <select value={stars} onChange={(event) => setStars(event.target.value)}>
                {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>Feedback<textarea value={fields.body} onChange={(event) => setFields({ ...fields, body: event.target.value })} maxLength={1000} rows={3} /></label>
            <label>Condition<input value={fields.condition} onChange={(event) => setFields({ ...fields, condition: event.target.value })} maxLength={500} /></label>
            <label>Packaging<input value={fields.packaging} onChange={(event) => setFields({ ...fields, packaging: event.target.value })} maxLength={500} /></label>
            <label>Delivery<input value={fields.delivery} onChange={(event) => setFields({ ...fields, delivery: event.target.value })} maxLength={500} /></label>
            <label>Communication<input value={fields.communication} onChange={(event) => setFields({ ...fields, communication: event.target.value })} maxLength={500} /></label>
            <button type="submit">Save verified review</button>
          </form>
        )}
      </section>
      <section className="account-panel">
        <h2>Reviews you wrote</h2>
        {written.length === 0 ? <p>You have not written a review.</p> : written.map((review) => (
          <article className="offer-card" key={review.id}>
            <h3>Verified purchase · {review.stars} of 5</h3>
            <p>{review.body}</p>
            {review.seller_response ? <p>Seller response: {review.seller_response}</p> : null}
            {review.hidden_at ? <p>A moderator hid this review. It remains stored.</p> : null}
            <p>{new Date(review.created_at).toLocaleString("en-GB")}</p>
          </article>
        ))}
      </section>
      <section className="account-panel">
        <h2>Reviews of your sales</h2>
        {received.length === 0 ? <p>No buyer has reviewed a completed sale.</p> : received.map((review) => (
          <article className="offer-card" key={review.id}>
            <h3>Verified purchase · {review.stars} of 5 · {review.buyer_name}</h3>
            <p>{review.body}</p>
            {review.seller_response ? <p>Your response: {review.seller_response}</p> : token && !review.hidden_at ? (
              <form className="offer-actions" onSubmit={(event) => {
                event.preventDefault();
                void fetch("/api/account/reviews", {
                  method: "POST",
                  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "respond", reviewId: review.id, response })
                }).then(async (result) => {
                  const body = await result.json().catch(() => ({}));
                  if (!result.ok) setMessage(body.error || "The response could not be saved.");
                  else {
                    setResponse("");
                    await load(token);
                  }
                });
              }}>
                <input value={response} onChange={(event) => setResponse(event.target.value)} maxLength={1000} aria-label="Public response" />
                <button type="submit">Post public response</button>
              </form>
            ) : null}
          </article>
        ))}
      </section>
    </main>
  );
}
