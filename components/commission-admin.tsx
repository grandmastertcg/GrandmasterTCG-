"use client";

import { useEffect, useState } from "react";

type Audit = {
  id: string;
  action: string;
  previous_private_bps: number | null;
  previous_business_bps: number | null;
  new_private_bps: number | null;
  new_business_bps: number | null;
  seller_id: string | null;
  created_at: string;
};

type Schedule = {
  stored: boolean;
  published: boolean;
  livePrivateBps: number;
  liveBusinessBps: number;
  proposedPrivateBps: number;
  proposedBusinessBps: number;
  livePrivateLabel: string;
  liveBusinessLabel: string;
  proposedPrivateLabel: string;
  proposedBusinessLabel: string;
  audit: Audit[];
};

export function CommissionAdmin({
  token,
  fresh,
  onProof,
  headers
}: {
  token: string;
  fresh: boolean;
  onProof: () => Promise<{ token: string; grantId: string; nonce: string } | null>;
  headers: (sessionToken: string, proof: { token: string; grantId: string; nonce: string } | null) => Record<string, string>;
}) {
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [proposedPrivate, setProposedPrivate] = useState("5");
  const [proposedBusiness, setProposedBusiness] = useState("4");
  const [sellerId, setSellerId] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch("/api/admin/commission", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The commission schedule could not be loaded.");
      return;
    }
    setSchedule(body);
    setProposedPrivate(String((body.proposedPrivateBps ?? 500) / 100));
    setProposedBusiness(String((body.proposedBusinessBps ?? 400) / 100));
  }

  useEffect(() => {
    if (token) void load();
  }, [token]);

  function toBps(value: string) {
    if (!/^\d+(\.\d)?$/.test(value)) return null;
    return Math.round(Number(value) * 100);
  }

  async function proofHeaders() {
    let proof: { token: string; grantId: string; nonce: string } | null = null;
    try {
      proof = fresh ? await onProof() : null;
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Enter a new authenticator code.");
      return null;
    }
    return { "Content-Type": "application/json", ...headers(token, proof) };
  }

  async function save() {
    const proposedPrivateBps = toBps(proposedPrivate);
    const proposedBusinessBps = toBps(proposedBusiness);
    if (proposedPrivateBps == null || proposedBusinessBps == null) {
      setMessage("Enter each rate as a percent, such as 3.5, 4 or 5.");
      return;
    }
    const requestHeaders = await proofHeaders();
    if (!requestHeaders) return;
    const response = await fetch("/api/admin/commission", {
      method: "POST",
      headers: requestHeaders,
      body: JSON.stringify({ proposedPrivateBps, proposedBusinessBps })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The commission rates could not be saved.");
      return;
    }
    setMessage(body.duplicate ? "Those proposed rates were already saved." : "The proposed rates were saved. Active commission stays at the current live rates until a later activation.");
    await load();
  }

  async function decide(approved: boolean) {
    if (!/^[0-9a-f-]{36}$/i.test(sellerId)) {
      setMessage("Enter the seller account id.");
      return;
    }
    const requestHeaders = await proofHeaders();
    if (!requestHeaders) return;
    const response = await fetch("/api/admin/commission", {
      method: "POST",
      headers: requestHeaders,
      body: JSON.stringify({ sellerId, approved, note })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The discounted rate could not be saved.");
      return;
    }
    setMessage(approved ? "The discounted business rate was approved for that seller." : "The discounted business rate was removed for that seller.");
  }

  return (
    <section className="desk-table">
      <h2>Seller commission</h2>
      <p>Active rates stay at 3.5% until a later administrator activation. Deploying this page does not activate the proposed rates. The £150 basket cap stays. Postage and card processing stay separate. A change needs a new authenticator code. Existing orders keep the rate and commission saved when the buyer paid.</p>
      {!schedule ? <p>The commission schedule could not be loaded.</p> : (
        <>
          <p>Active private {schedule.livePrivateLabel}. Active business {schedule.liveBusinessLabel}. Proposed private {schedule.proposedPrivateLabel}. Proposed business {schedule.proposedBusinessLabel}. {schedule.published ? "The proposed rates are active." : "Proposed pricing is not active."} {schedule.stored ? "" : "The schedule table is not in this database yet, so checkout still uses 3.5%."}</p>
          <label>Proposed private rate (%)<input value={proposedPrivate} onChange={(event) => setProposedPrivate(event.target.value)} /></label>
          <label>Proposed business rate (%)<input value={proposedBusiness} onChange={(event) => setProposedBusiness(event.target.value)} /></label>
          <button type="button" onClick={() => void save()}>Save proposed rates</button>
          <p>Activating the proposed rates needs a separate administrator approval and a fresh authenticator code. Do not activate them from this check.</p>
          <label>Seller account id<input value={sellerId} onChange={(event) => setSellerId(event.target.value)} /></label>
          <label>Approval note<input value={note} onChange={(event) => setNote(event.target.value)} /></label>
          <button type="button" onClick={() => void decide(true)}>Approve discounted business rate</button>
          <button type="button" onClick={() => void decide(false)}>Remove discounted business rate</button>
          <p>Approving a discount does not change the seller’s legal business classification. A pending verification stays pending. A seller cannot approve their own discounted rate.</p>
          {message ? <p role="status">{message}</p> : null}
          <h3>Commission history</h3>
          {(schedule.audit ?? []).length === 0 ? <p>No commission changes are recorded yet.</p> : schedule.audit.map((row) => (
            <p key={row.id}>{row.created_at.slice(0, 10)} · {row.action}{row.previous_private_bps != null ? ` · ${(row.previous_private_bps / 100)}% / ${((row.previous_business_bps ?? 0) / 100)}% to ${((row.new_private_bps ?? 0) / 100)}% / ${((row.new_business_bps ?? 0) / 100)}%` : ""}{row.seller_id ? ` · seller ${row.seller_id}` : ""}</p>
          ))}
        </>
      )}
    </section>
  );
}
