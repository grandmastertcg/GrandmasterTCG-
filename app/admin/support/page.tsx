"use client";

import { useEffect, useState } from "react";
import { freshAuth, stepHeaders, stepNonce } from "@/lib/fresh-auth";
import { supportStepAction } from "@/lib/admin-mfa";
import { supabase } from "@/lib/supabase-browser";

type Match = { userId: string; email: string; displayName: string };
type Sale = { createdAt: string; proceedsPence: number; released: boolean; tracked: boolean; refunded: boolean; payoutError: string };
type RecordView = {
  account: { userId: string; email: string; registeredAt: string | null; emailVerified: boolean; emailVerifiedAt: string | null; lastSignInAt: string | null; displayName: string; loginNote: string };
  seller: { type: string; classificationConflict?: boolean; vacation: boolean; addressOnFile: boolean; profileSince: string | null; selling: string; reason: string; messagingUntil: string | null };
  listingReasons: string[];
  payoutReasons: string[];
  stripe: { linked: boolean; account: string; payoutsEnabled: boolean | null; detailsSubmitted: boolean | null; transfers: string; due: string[]; disabledReason: string; unread: string };
  listings: { active: number; paused: number; stock: number; listedValuePence: number; capped: boolean };
  sales: Sale[];
  purchases: { createdAt: string; totalPence: number }[];
  money: { debtPence: number; reservedPence: number; refundedPence: number; releasedPence: number; exposurePence: number; exposureNote: string };
  disputes: { kind: string; amountPence: number; createdAt: string }[];
  emails: { kind: string; status: string; updatedAt: string }[];
  notes: { createdAt: string; body: string }[];
  audit: { createdAt: string; action: string; detail: string; admin: string }[];
  installed: boolean;
  historyCapped: boolean;
};

function gbp(pence: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
}

function when(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function storedAccessToken() {
  if (typeof window === "undefined") return "";
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let prefix = "";
  try {
    prefix = configured ? new URL(configured).hostname.split(".")[0] : "";
  } catch {
    prefix = "";
  }
  const keys = [prefix ? `sb-${prefix}-auth-token` : "", "supabase.auth.token"].filter(Boolean);
  for (const key of keys) {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(key) ?? "") as { access_token?: unknown };
      if (typeof parsed.access_token === "string" && parsed.access_token) return parsed.access_token;
    } catch {
      continue;
    }
  }
  return "";
}

async function accessToken() {
  const stored = storedAccessToken();
  if (stored) return stored;
  try {
    const session = await supabase.auth.getSession();
    return session.data.session?.access_token ?? "";
  } catch {
    return "";
  }
}

export default function SellerSupportPage() {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [record, setRecord] = useState<RecordView | null>(null);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [phrase, setPhrase] = useState("");
  const [fresh, setFresh] = useState(false);
  const [authCode, setAuthCode] = useState("");

  useEffect(() => {
    void (async () => {
      const token = await accessToken();
      if (!token) return;
      const response = await fetch("/api/admin/check", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await response.json().catch(() => ({})) as { fresh?: boolean };
      setFresh(body.fresh === true);
    })();
  }, []);

  async function proofFor(action: string) {
    if (!fresh) return null;
    const proof = await freshAuth(action, authCode);
    if ("error" in proof) {
      setStatus(proof.error ?? "That authenticator code was not accepted.");
      return "stop" as const;
    }
    setAuthCode("");
    return proof;
  }

  async function authorised(path: string, init?: RequestInit, proof?: { token: string; grantId: string; nonce: string } | null) {
    const token = proof?.token || await accessToken();
    if (!token) {
      setStatus("Sign in as an administrator.");
      return null;
    }
    const response = await fetch(path, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(proof ? stepHeaders({ ...proof, nonce: proof.nonce || stepNonce() }) : {}), ...(init?.headers ?? {}) },
      cache: "no-store"
    });
    const body = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
      setStatus("Administrator access required.");
      return null;
    }
    if (!response.ok) {
      setStatus(body.error || "The support record could not be loaded.");
      return null;
    }
    setStatus("");
    return body;
  }

  async function search(event: React.FormEvent) {
    event.preventDefault();
    setRecord(null);
    const body = await authorised(`/api/admin/support?q=${encodeURIComponent(query)}`);
    if (!body) return;
    setMatches(body.matches ?? []);
    if ((body.matches ?? []).length === 0) setStatus("No account matched.");
  }

  async function openAccount(userId: string) {
    const proof = await proofFor("support-record");
    if (proof === "stop") return;
    const body = await authorised(`/api/admin/support?user=${encodeURIComponent(userId)}`, undefined, proof);
    if (!body) return;
    setRecord(body.record ?? null);
    setPhrase("");
  }

  async function act(action: string) {
    if (!record) return;
    const step = supportStepAction(action);
    const proof = step ? await proofFor(step) : null;
    if (proof === "stop") return;
    const response = await authorised("/api/admin/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, userId: record.account.userId, phrase, note })
    }, proof);
    if (!response) return;
    setPhrase("");
    setNote("");
    setStatus("The account change was saved.");
    await openAccount(record.account.userId);
  }

  return (
    <main className="account offer-page">
      <p><a href="/admin">Transactions</a></p>
      <h1>Seller support</h1>
      <p>Search is read-only. Password recovery, verification email, selling restriction and suspension each need the confirmation phrase. Recovery and verification are sent by the sign-in service to the registered address. The link is not shown here. This page does not sign in as the seller and does not mark Stripe verification complete.</p>
      <p>Payments, parcels, refund requests, webhook events and the finance totals stay on the transactions desk. Message restrictions stay on the moderation desk.</p>
      <form onSubmit={search}>
        <label>
          Username, email, seller ID or Stripe account ID
          <input value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
        </label>
        {fresh ? (
          <label className="desk-code">
            Authenticator code
            <input value={authCode} onChange={(event) => setAuthCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
          </label>
        ) : null}
        <button type="submit">Search</button>
      </form>
      {status ? <p>{status}</p> : null}
      {matches.length > 0 ? (
        <ul>
          {matches.map((match) => (
            <li key={match.userId}>
              <button type="button" onClick={() => void openAccount(match.userId)}>
                {match.displayName} · {match.email}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {record ? <SupportRecord record={record} note={note} phrase={phrase} onNote={setNote} onPhrase={setPhrase} onAct={act} /> : null}
    </main>
  );
}

function SupportRecord({
  record,
  note,
  phrase,
  onNote,
  onPhrase,
  onAct
}: {
  record: RecordView;
  note: string;
  phrase: string;
  onNote: (value: string) => void;
  onPhrase: (value: string) => void;
  onAct: (action: string) => void;
}) {
  return (
    <section>
      <h2>{record.account.displayName}</h2>
      <p>Seller ID {record.account.userId}</p>
      <p>Email {record.account.email}</p>
      <p>Registered {when(record.account.registeredAt)}</p>
      <p>Email verification {record.account.emailVerified ? `Verified ${when(record.account.emailVerifiedAt)}` : "Not verified"}</p>
      <p>Latest sign-in {when(record.account.lastSignInAt)}</p>
      <p>{record.account.loginNote}</p>
      <h2>Seller</h2>
      <p>{record.seller.type}</p>
      {record.seller.classificationConflict ? <p>This shop has listings that disagree with the saved classification. Those records stay unchanged until an administrator reviews them.</p> : null}
      <p>Selling status {record.seller.selling}. A payout that the existing rules already allow is still sent.</p>
      <p>{record.seller.vacation ? "The shop is on vacation." : "The shop is not on vacation."}</p>
      <p>{record.seller.addressOnFile ? "A business address is on file." : "No business address is on file."}</p>
      <p>Shop profile {when(record.seller.profileSince)}</p>
      {record.seller.reason ? <p>Restriction note: {record.seller.reason}</p> : null}
      {record.seller.messagingUntil ? <p>Messaging is restricted until {when(record.seller.messagingUntil)}. Lift that from the moderation desk.</p> : null}
      <h2>Listing checks</h2>
      {record.listingReasons.length === 0 ? <p>No listing block is recorded.</p> : (
        <ul>{record.listingReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      )}
      <h2>Payout checks</h2>
      {record.payoutReasons.length === 0 ? <p>No payout block is recorded.</p> : (
        <ul>{record.payoutReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      )}
      <h2>Stripe</h2>
      <p>{record.stripe.linked ? `Linked account ${record.stripe.account}` : record.stripe.unread}</p>
      {record.stripe.linked ? (
        <>
          <p>Onboarding submitted: {record.stripe.detailsSubmitted ? "Yes" : "No"}</p>
          <p>Payouts enabled: {record.stripe.payoutsEnabled ? "Yes" : "No"}</p>
          <p>Transfers: {record.stripe.transfers}</p>
          {record.stripe.disabledReason ? <p>{record.stripe.disabledReason}</p> : null}
          {record.stripe.due.length > 0 ? <ul>{record.stripe.due.map((item) => <li key={item}>{item}</li>)}</ul> : <p>No outstanding Stripe requirement was returned.</p>}
        </>
      ) : null}
      <h2>Listings and stock</h2>
      <p>{record.listings.active} live, {record.listings.paused} paused, {record.listings.stock} units, listed value {gbp(record.listings.listedValuePence)}.</p>
      {record.listings.capped || record.historyCapped ? <p>The totals stop at 1,000 rows.</p> : null}
      <h2>Sales, tracking and refunds</h2>
      {record.sales.length === 0 ? <p>No seller parcels are stored.</p> : (
        <ul>
          {record.sales.map((sale, index) => (
            <li key={`${sale.createdAt}-${index}`}>
              {when(sale.createdAt)} · {gbp(sale.proceedsPence)} · {sale.refunded ? "Refunded" : sale.released ? "Paid out" : "Unsent"} · {sale.tracked ? "Tracking stored" : "No tracking"}
              {sale.payoutError ? ` · ${sale.payoutError}` : ""}
            </li>
          ))}
        </ul>
      )}
      <h2>Purchases on this email</h2>
      {record.purchases.length === 0 ? <p>No paid orders are stored for this email.</p> : (
        <ul>
          {record.purchases.map((purchase, index) => (
            <li key={`${purchase.createdAt}-${index}`}>{when(purchase.createdAt)} · {gbp(purchase.totalPence)}</li>
          ))}
        </ul>
      )}
      <h2>Money</h2>
      <p>Seller debt {gbp(record.money.debtPence)}</p>
      <p>Reserved, unsent payouts {gbp(record.money.reservedPence)}</p>
      <p>Refunded proceeds {gbp(record.money.refundedPence)}</p>
      <p>Payouts already sent {gbp(record.money.releasedPence)}</p>
      <p>Exposure {gbp(record.money.exposurePence)}. {record.money.exposureNote}</p>
      <h2>Disputes and debt events</h2>
      {record.disputes.length === 0 ? <p>No seller debt events are stored.</p> : (
        <ul>
          {record.disputes.map((dispute, index) => (
            <li key={`${dispute.createdAt}-${index}`}>{when(dispute.createdAt)} · {dispute.kind} · {gbp(dispute.amountPence)}</li>
          ))}
        </ul>
      )}
      <h2>Email delivery failures</h2>
      {record.emails.length === 0 ? <p>No failed or uncertain delivery is stored for these parcels.</p> : (
        <ul>
          {record.emails.map((email, index) => (
            <li key={`${email.updatedAt}-${index}`}>{when(email.updatedAt)} · {email.kind} · {email.status}</li>
          ))}
        </ul>
      )}
      <h2>Support notes</h2>
      {record.notes.length === 0 ? <p>No notes yet.</p> : (
        <ul>{record.notes.map((item, index) => <li key={`${item.createdAt}-${index}`}>{when(item.createdAt)} · {item.body}</li>)}</ul>
      )}
      <h2>Audit</h2>
      {record.audit.length === 0 ? <p>No support audit is stored yet.</p> : (
        <ul>
          {record.audit.map((entry, index) => (
            <li key={`${entry.createdAt}-${index}`}>{when(entry.createdAt)} · {entry.action} · administrator {entry.admin} · {entry.detail}</li>
          ))}
        </ul>
      )}
      {record.installed ? (
        <>
          <h2>Account changes</h2>
          <p>Type the phrase for one action, then use that button. A wrong phrase changes nothing.</p>
          <label>
            Note
            <textarea value={note} onChange={(event) => onNote(event.target.value)} maxLength={2000} />
          </label>
          <label>
            Confirmation phrase
            <input value={phrase} onChange={(event) => onPhrase(event.target.value)} autoComplete="off" />
          </label>
          <p>SAVE NOTE · SEND RECOVERY · RESEND VERIFICATION · RESTRICT SELLING · SUSPEND ACCOUNT · RESTORE SELLING</p>
          <p>
            <button type="button" onClick={() => onAct("note")}>Save note</button>
            <button type="button" onClick={() => onAct("recovery")}>Send password recovery</button>
            <button type="button" onClick={() => onAct("verify")}>Resend email verification</button>
            <button type="button" onClick={() => onAct("restrict")}>Restrict selling</button>
            <button type="button" onClick={() => onAct("suspend")}>Suspend account</button>
            <button type="button" onClick={() => onAct("restore")}>Restore selling</button>
          </p>
        </>
      ) : <p>Selling controls are not installed on this database yet. The record above is read-only.</p>}
    </section>
  );
}
