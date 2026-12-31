"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { withTimeout } from "@/lib/auth-feedback";
import { freshAuth, stepNonce } from "@/lib/fresh-auth";
import { supabase } from "../../lib/supabase-browser";
import { gbp } from "@/lib/catalog";
import { DELIVERY_PAYOUT_DAYS } from "@/lib/commission";
import { PLANNING_RESERVE_PENCE } from "@/lib/finance-report";
import { CommissionAdmin } from "@/components/commission-admin";
import { ClassificationAdmin } from "@/components/classification-admin";

type RefundRequest = {
  id: string;
  sellerName: string;
  email: string | null;
  kind: string | null;
  reason: string | null;
  refundPence: number;
  carrier: string | null;
  trackingNumber: string | null;
  items: { name: string; quantity: number }[];
};

type ParcelLine = {
  id: string;
  sellerName: string;
  carrier: string | null;
  trackingNumber: string | null;
  status: string;
  refunded: boolean;
  paid?: boolean;
  canRefund?: boolean;
  open: boolean;
};

type OpenParcel = ParcelLine & {
  orderId: string;
  email: string | null;
  address: string;
  items: { name: string; quantity: number }[];
};

type Transaction = {
  id: string;
  created: string;
  email: string | null;
  name: string | null;
  address: string;
  amountPence: number;
  refundedPence: number;
  commissionPence: number | null;
  currency: string;
  items: { name: string; quantity: number }[];
  parcels: ParcelLine[];
};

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

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [parcels, setParcels] = useState<OpenParcel[]>([]);
  const [requests, setRequests] = useState<RefundRequest[]>([]);
  const [webhookEvents, setWebhookEvents] = useState<{ id: string; type: string; status: string; attempts: number; error: string | null; livemode: boolean }[]>([]);
  const [webhookTracking, setWebhookTracking] = useState(true);
  const [emailDeliveries, setEmailDeliveries] = useState<{ id: string; kind: string; refId: string; status: string; httpStatus: number | null; retryable: boolean }[]>([]);
  const [emailTracking, setEmailTracking] = useState(true);
  const [finance, setFinance] = useState<{ refundedParcels: number; unrecoveredFeePence: number; openDisputes: number; outstandingDebtPence: number; recoveredPence: number | null; pendingRecoveryPence: number | null; reservedFundsPence: number | null; stripeKnown: boolean; booksConfirmed: boolean; sellerPendingPence: number | null } | null>(null);
  const [directChargeStudy, setDirectChargeStudy] = useState("");
  const [lossLines, setLossLines] = useState<{ label: string; value: string; note: string }[]>([]);
  const [lossComparison, setLossComparison] = useState<{ minimum: string; commission: string; estimatedFee: string; shopKeeps: string; refundLoss: string; refundRate: string }[]>([]);
  const [lossVolume, setLossVolume] = useState<{ sales: string; commission: string; net: string; netIfDisputesStay: string; reserve: string }[]>([]);
  const [lossAssumptions, setLossAssumptions] = useState("");
  const [lossSensitivity, setLossSensitivity] = useState<string[]>([]);
  const [lossScenarios, setLossScenarios] = useState<string[]>([]);
  const [lossStress, setLossStress] = useState<string[]>([]);
  const [debtEvents, setDebtEvents] = useState<string[]>([]);
  const [debtStored, setDebtStored] = useState(false);
  const [minimumText, setMinimumText] = useState("The minimum order is off until its setting is saved.");
  const [riskLines, setRiskLines] = useState<string[]>([]);
  const [riskReviews, setRiskReviews] = useState<{ id: number; summary: string; cardPence: number }[]>([]);
  const [stripeBalance, setStripeBalance] = useState<{ livemode: boolean; availablePence: number | null; pendingPence: number | null } | null>(null);
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [recordsReady, setRecordsReady] = useState(false);
  const [authCode, setAuthCode] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      // The server checks the session. The browser auth client can wait forever on its
      // startup lock, which left this page on "Checking login...".
      let token = storedAccessToken();
      if (!token) {
        try {
          const session = await withTimeout(supabase.auth.getSession(), 8000);
          token = session.data.session?.access_token ?? "";
        } catch {
          token = storedAccessToken();
        }
      }
      if (!token) {
        if (!cancelled) setLoading(false);
        router.replace("/login");
        return;
      }

      setToken(token);
      const access = await fetch("/api/admin/check", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      const accessBody = await access.json().catch(() => ({})) as { code?: string; fresh?: boolean };
      if (accessBody.code === "mfa_required") {
        router.replace("/account/security");
        return;
      }
      if (!access.ok) {
        if (!cancelled) setLoading(false);
        router.replace("/login");
        return;
      }

      if (cancelled) return;
      setAuthorized(true);
      setFresh(accessBody.fresh === true);
      setLoading(false);
      if (accessBody.fresh === true) return;
      await loadTransactions(token);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function exportProof() {
    if (!fresh) return null;
    const proof = await freshAuth("sensitive-export", authCode);
    if ("error" in proof) throw new Error(proof.error);
    setAuthCode("");
    return proof;
  }

  async function actionProof(action: "finance-settings" | "commission-settings" | "refund-approve" | "payout-release") {
    if (!fresh) return null;
    const proof = await freshAuth(action, authCode);
    if ("error" in proof) throw new Error(proof.error);
    setAuthCode("");
    return proof;
  }

  function guardedHeaders(sessionToken: string, proof: { token: string; grantId: string; nonce: string } | null, nonce = "") {
    return {
      Authorization: `Bearer ${proof?.token || sessionToken}`,
      ...(proof ? { "X-Step-Up": proof.grantId, "X-Step-Nonce": nonce || proof.nonce } : {})
    };
  }

  async function loadTransactions(token?: string) {
    setRefreshing(true);
    setError("");
    try {
      let sessionToken = token || storedAccessToken();
      if (!sessionToken) {
        try {
          sessionToken = (await withTimeout(supabase.auth.getSession(), 8000)).data.session?.access_token ?? "";
        } catch {
          sessionToken = storedAccessToken();
        }
      }
      if (!sessionToken) {
        router.replace("/login");
        return;
      }
      const proof = await exportProof();
      const response = await fetch("/api/admin/transactions", {
        headers: guardedHeaders(sessionToken, proof),
        cache: "no-store"
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Transactions could not be loaded.");
      setTransactions(Array.isArray(body.transactions) ? body.transactions : []);
      setParcels(Array.isArray(body.parcels) ? body.parcels : []);
      setRecordsReady(true);
      const refunds = await fetch("/api/admin/refunds", {
        headers: guardedHeaders(sessionToken, proof, proof ? stepNonce() : ""),
        cache: "no-store"
      });
      const refundBody = await refunds.json();
      if (refunds.ok) setRequests(Array.isArray(refundBody.requests) ? refundBody.requests : []);
      const events = await fetch("/api/admin/stripe-events", {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: "no-store"
      });
      const eventBody = await events.json();
      if (events.ok) {
        setWebhookTracking(eventBody.tracking !== false);
        setWebhookEvents(Array.isArray(eventBody.events) ? eventBody.events : []);
      }
      const emails = await fetch("/api/admin/emails", {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: "no-store"
      });
      const emailBody = await emails.json();
      if (emails.ok) {
        setEmailTracking(emailBody.tracking !== false);
        setEmailDeliveries(Array.isArray(emailBody.deliveries) ? emailBody.deliveries : []);
      }
      const financeResponse = await fetch("/api/admin/finance", {
        headers: guardedHeaders(sessionToken, proof, proof ? stepNonce() : ""),
        cache: "no-store"
      });
      const financeBody = await financeResponse.json();
      if (financeResponse.ok) {
        setFinance(financeBody.shop ? { ...financeBody.shop, booksConfirmed: financeBody.booksConfirmed === true, sellerPendingPence: typeof financeBody.sellerPendingPence === "number" ? financeBody.sellerPendingPence : null } : null);
        setDirectChargeStudy(typeof financeBody.risk?.directChargeStudy === "string" ? financeBody.risk.directChargeStudy : "");
        setStripeBalance(financeBody.stripe ?? null);
        setLossLines(Array.isArray(financeBody.lines) ? financeBody.lines : []);
        setLossComparison(Array.isArray(financeBody.comparison) ? financeBody.comparison : []);
        setLossVolume(Array.isArray(financeBody.volume) ? financeBody.volume : []);
        setLossAssumptions(financeBody.assumptions ? `Model assumptions, not observed rates: average card order ${financeBody.assumptions.averageOrder}, postage ${financeBody.assumptions.postage}, refunds ${financeBody.assumptions.refundRate}, disputes ${financeBody.assumptions.disputeRate}, ${financeBody.assumptions.sellers} active sellers. ${financeBody.assumptions.hosting}` : "");
        setLossSensitivity(Array.isArray(financeBody.sensitivity) ? financeBody.sensitivity : []);
        setLossScenarios(Array.isArray(financeBody.scenarios) ? financeBody.scenarios : []);
        setLossStress(Array.isArray(financeBody.stress) ? financeBody.stress : []);
        setDebtEvents(Array.isArray(financeBody.debtEvents) ? financeBody.debtEvents : []);
        setDebtStored(financeBody.debtStored === true);
        if (financeBody.risk) {
          const risk = financeBody.risk as {
            enabled?: boolean;
            stored?: boolean;
            budget?: string;
            exposure?: string;
            debt?: string;
            parcelTails?: string;
            window?: string;
            older?: string;
            reservations?: string;
            acceptedOffers?: string;
            reviewLine?: string;
            warning?: string;
            review?: string;
            reviews?: { id: number; summary: string; cardPence: number }[];
            tiers?: string[];
            approved?: string;
            stress?: string[];
            stripe?: string;
          };
          setRiskLines([
            risk.stored
              ? `Saved control: ${risk.enabled ? "on" : "off"}. Budget ${risk.budget}. Exposure ${risk.exposure}.`
              : "The risk control is not in the database yet, so checkout, refunds, and payouts are unchanged.",
            `Exposure is added once: parcels inside 120 days ${risk.window}, older parcels ${risk.older}, seller debt ${risk.debt}, checkout reservations ${risk.reservations}, accepted offers ${risk.acceptedOffers}. Total ${risk.exposure}. ${risk.warning} ${risk.review}`,
            `The review line is ${risk.reviewLine}. Reaching it holds the order for a decision on this page. The buyer is not charged. 120 days is a planning window and does not end chargeback liability.`,
            ...(Array.isArray(risk.tiers) ? risk.tiers : []),
            `Administrator-approved sellers: ${risk.approved}. Cards over £500 still wait for payout approval. Tracked delivery and the postage cover are unchanged.`,
            ...(Array.isArray(risk.stress) ? risk.stress : []),
            String(risk.stripe ?? "")
          ]);
          setRiskReviews(Array.isArray(risk.reviews) ? risk.reviews : []);
        }
        if (financeBody.minimum) {
          const amount = (Number(financeBody.minimum.minimumPence) / 100).toFixed(2);
          setMinimumText(financeBody.minimum.stored
            ? `Saved setting: ${financeBody.minimum.enabled ? "on" : "off"}, ${amount} of cards before postage.`
            : "The setting table is not in the database yet, so the minimum stays off.");
        }
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Transactions could not be loaded.");
    } finally {
      setRefreshing(false);
    }
  }

  if (loading) {
    return <main className="desk"><p className="mk-banner" role="status">Checking login...</p></main>;
  }

  if (!authorized) {
    return <main className="desk"><p>Sign in to open the shop finances. <a href="/login">Sign in</a></p></main>;
  }

  if (fresh && !recordsReady) {
    return (
      <main className="admin-auth join">
        <form className="join-card" onSubmit={(event) => { event.preventDefault(); void loadTransactions(token); }}>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Authenticator</h1>
          <p>Enter a new code to load the administrator records. The code is not stored.</p>
          <label>
            Authenticator code
            <input value={authCode} onChange={(event) => setAuthCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
          </label>
          <button type="submit" disabled={refreshing}>{refreshing ? "Checking..." : "Load records"}</button>
          {error ? <p>{error}</p> : null}
          <nav>
            <a href="/admin/products">Shop cards</a>
            <a href="/admin/catalogue">Catalogue</a>
            <a href="/admin/sealed">Sealed catalogue</a>
            <a href="/admin/moderation">Moderation</a>
            <a href="/admin/support">Seller support</a>
            <a href="/admin/overview">Overview</a>
            <a href="/admin/orders">Shop orders</a>
            <a href="/admin/cases">Protection cases</a>
            <a href="/admin/reports">Reports</a>
            <a href="/admin/profitability">Profitability</a>
            <a href="/admin/security">Security</a>
          </nav>
        </form>
      </main>
    );
  }

  return (
    <TransactionsScreen
      transactions={transactions}
      parcels={parcels}
      requests={requests}
      webhookEvents={webhookEvents}
      webhookTracking={webhookTracking}
      emailDeliveries={emailDeliveries}
      emailTracking={emailTracking}
      finance={finance}
      lossLines={lossLines}
      lossComparison={lossComparison}
      lossVolume={lossVolume}
      lossAssumptions={lossAssumptions}
      lossSensitivity={lossSensitivity}
      lossScenarios={lossScenarios}
      lossStress={lossStress}
      debtEvents={debtEvents}
      debtStored={debtStored}
      minimumText={minimumText}
      riskLines={riskLines}
      riskReviews={riskReviews}
      token={token}
      fresh={fresh}
      onCommissionProof={() => actionProof("commission-settings")}
      commissionHeaders={guardedHeaders}
      onSaveMinimum={async (enabled, minimumPence) => {
        let proof: { token: string; grantId: string; nonce: string } | null = null;
        try { proof = await actionProof("finance-settings"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Enter a new authenticator code."); return; }
        const response = await fetch("/api/admin/finance", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...guardedHeaders(token, proof) },
          body: JSON.stringify({ enabled, minimumPence })
        });
        const body = await response.json();
        if (!response.ok) {
          setError(body.error || "The minimum could not be saved.");
          return;
        }
        setNotice(body.minimum?.enabled ? "The minimum card order is on." : "The minimum card order is off.");
        setError("");
        await loadTransactions(token);
      }}
      onDecideRisk={async (id, decision) => {
        let proof: { token: string; grantId: string; nonce: string } | null = null;
        try { proof = await actionProof("finance-settings"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Enter a new authenticator code."); return; }
        const response = await fetch("/api/admin/finance", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...guardedHeaders(token, proof) },
          body: JSON.stringify({ reviewId: id, reviewDecision: decision })
        });
        const body = await response.json();
        if (!response.ok) {
          setError(body.error || "That review could not be saved.");
          return;
        }
        setNotice(decision === "approve" ? "The order can be paid. The buyer has not been charged yet." : "The order was declined. The buyer has not been charged.");
        setError("");
        await loadTransactions(token);
      }}
      onSaveRisk={async (enabled, budgetPounds, sellerId, approved) => {
        let proof: { token: string; grantId: string; nonce: string } | null = null;
        try { proof = await actionProof("finance-settings"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Enter a new authenticator code."); return; }
        const response = await fetch("/api/admin/finance", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...guardedHeaders(token, proof) },
          body: JSON.stringify({
            riskEnabled: enabled,
            budgetPence: Math.round(budgetPounds * 100),
            ...(sellerId ? { approveSellerId: sellerId, approved } : {})
          })
        });
        const body = await response.json();
        if (!response.ok) {
          setError(body.error || "The risk control could not be saved.");
          return;
        }
        setNotice(body.risk?.enabled ? "Seller limits and the risk budget are on." : "Seller limits and the risk budget are off.");
        setError("");
        await loadTransactions(token);
      }}
      stripeBalance={stripeBalance}
      directChargeStudy={directChargeStudy}
      notice={notice}
      error={error}
      refreshing={refreshing}
      authenticator={fresh ? { value: authCode, onChange: setAuthCode } : null}
      onRefresh={() => loadTransactions()}
      onRetryEmail={async (id) => {
        setNotice("");
        setError("");
        const response = await fetch("/api/admin/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ id })
        });
        const body = await response.json();
        if (!response.ok) {
          setError(body.error || "That email could not be sent again.");
          return;
        }
        setNotice(body.message || "The email was accepted.");
        await loadTransactions(token);
      }}
      onDecide={async (id, action) => {
        setNotice("");
        setError("");
        let proof: { token: string; grantId: string; nonce: string } | null = null;
        try { proof = await actionProof(action === "refund" ? "refund-approve" : "payout-release"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Enter a new authenticator code."); return; }
        const response = await fetch(`/api/admin/refunds/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...guardedHeaders(token, proof) },
          body: JSON.stringify({ action })
        });
        const body = await response.json();
        if (!response.ok) {
          setError(body.error || "That refund could not be completed.");
          return;
        }
        setNotice(body.message || "Saved.");
        await loadTransactions(token);
      }}
    />
  );
}

function TransactionsScreen({
  transactions,
  parcels,
  requests,
  webhookEvents,
  webhookTracking,
  emailDeliveries,
  emailTracking,
  finance,
  lossLines,
  lossComparison,
  lossVolume,
  lossAssumptions,
  lossSensitivity,
  lossScenarios,
  lossStress,
  debtEvents,
  debtStored,
  minimumText,
  riskLines,
  riskReviews,
  token,
  fresh,
  onCommissionProof,
  commissionHeaders,
  onSaveMinimum,
  onDecideRisk,
  onSaveRisk,
  stripeBalance,
  directChargeStudy,
  notice,
  error,
  refreshing,
  authenticator,
  onRefresh,
  onRetryEmail,
  onDecide
}: {
  transactions: Transaction[];
  parcels: OpenParcel[];
  requests: RefundRequest[];
  webhookEvents: { id: string; type: string; status: string; attempts: number; error: string | null; livemode: boolean }[];
  webhookTracking: boolean;
  emailDeliveries: { id: string; kind: string; refId: string; status: string; httpStatus: number | null; retryable: boolean }[];
  emailTracking: boolean;
  finance: { refundedParcels: number; unrecoveredFeePence: number; openDisputes: number; outstandingDebtPence: number; recoveredPence: number | null; pendingRecoveryPence: number | null; reservedFundsPence: number | null; stripeKnown: boolean; booksConfirmed: boolean; sellerPendingPence: number | null } | null;
  lossLines: { label: string; value: string; note: string }[];
  lossComparison: { minimum: string; commission: string; estimatedFee: string; shopKeeps: string; refundLoss: string; refundRate: string }[];
  lossVolume: { sales: string; commission: string; net: string; netIfDisputesStay: string; reserve: string }[];
  lossAssumptions: string;
  lossSensitivity: string[];
  lossScenarios: string[];
  lossStress: string[];
  debtEvents: string[];
  debtStored: boolean;
  minimumText: string;
  riskLines: string[];
  riskReviews: { id: number; summary: string; cardPence: number }[];
  token: string;
  fresh: boolean;
  onCommissionProof: () => Promise<{ token: string; grantId: string; nonce: string } | null>;
  commissionHeaders: (sessionToken: string, proof: { token: string; grantId: string; nonce: string } | null, nonce?: string) => Record<string, string>;
  onSaveMinimum: (enabled: boolean, minimumPence: number) => Promise<void>;
  onDecideRisk: (id: number, decision: "approve" | "decline") => Promise<void>;
  onSaveRisk: (enabled: boolean, budgetPounds: number, sellerId: string, approved: boolean) => Promise<void>;
  stripeBalance: { livemode: boolean; availablePence: number | null; pendingPence: number | null } | null;
  directChargeStudy: string;
  notice: string;
  error: string;
  refreshing: boolean;
  authenticator: { value: string; onChange: (value: string) => void } | null;
  onRefresh: () => void;
  onRetryEmail: (id: string) => void;
  onDecide: (id: string, action: "refund" | "release" | "approve") => void;
}) {
  const total = transactions.reduce((sum, transaction) => sum + Math.max(0, transaction.amountPence - (transaction.refundedPence ?? 0)), 0);
  const commission = transactions.reduce((sum, transaction) => sum + (transaction.commissionPence ?? 0), 0);

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Transactions</h1>
          <p>Paid orders saved by the shop, newest first. Refunded money is left out of the paid total.</p>
        </div>
        <div className="desk-actions">
          <a href="/admin/products">Shop cards</a>
          <a href="/admin/catalogue">Catalogue</a>
          <a href="/admin/sealed">Sealed catalogue</a>
          <a href="/admin/moderation">Moderation</a>
          <a href="/admin/support">Seller support</a>
          <a href="/admin/overview">Overview</a>
          <a href="/admin/orders">Shop orders</a>
          <a href="/admin/cases">Protection cases</a>
          <a href="/admin/reports">Reports</a>
          <a href="/admin/profitability">Profitability</a>
          <a href="/admin/security">Security</a>
          {authenticator ? (
            <label className="desk-code">
              Authenticator code
              <input value={authenticator.value} onChange={(event) => authenticator.onChange(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
            </label>
          ) : null}
          <button type="button" onClick={onRefresh} disabled={refreshing}>
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      <section className="desk-stats">
        <div><span>Payments</span><strong>{transactions.length}</strong></div>
        <div><span>Paid</span><strong>{gbp(total)}</strong></div>
        <div><span>Commission</span><strong>{gbp(commission)}</strong></div>
      </section>

      <section className="desk-table">
        <h2>Platform exposure</h2>
        <p>These figures come from the shop’s parcel records. They do not collect a debt, refund a buyer, or change who pays a fee. The £200 line is a planning estimate, not money set aside. A Stripe balance below is separate, and a test-mode balance is not live pricing.</p>
        {!finance ? <p className="desk-empty">The financial report could not be loaded.</p> : (
          <article>
            <div>
              <strong>{finance.refundedParcels} refunded parcel{finance.refundedParcels === 1 ? "" : "s"}</strong>
              <span>Unrecovered card fees recorded on those parcels: {gbp(finance.unrecoveredFeePence)}</span>
              <span>Open chargebacks: {finance.openDisputes}</span>
              <span>Seller debt recorded for a later payout: {gbp(finance.outstandingDebtPence)}</span>
              <span>Confirmed reversals: {finance.recoveredPence == null ? "Not confirmed" : gbp(finance.recoveredPence)}</span>
              <span>Pending recovery: {finance.pendingRecoveryPence == null ? "Not confirmed" : gbp(finance.pendingRecoveryPence)}</span>
              <span>Reserved funds and negative balances, counted once: {finance.reservedFundsPence == null || !finance.stripeKnown ? "Not confirmed" : gbp(finance.reservedFundsPence)}</span>
              <span>Seller funds still pending, not a loss: {finance.sellerPendingPence == null ? "Not confirmed" : gbp(finance.sellerPendingPence)}</span>
              <span>Reversal ledger: {finance.booksConfirmed ? "Read from Stripe" : "Not confirmed"}</span>
              <span>Planning reserve: {gbp(PLANNING_RESERVE_PENCE)}</span>
              {stripeBalance ? <span>Stripe {stripeBalance.livemode ? "live" : "test"} balance: {stripeBalance.availablePence == null ? "unavailable" : gbp(stripeBalance.availablePence)} available, {stripeBalance.pendingPence == null ? "unavailable" : gbp(stripeBalance.pendingPence)} pending</span> : <span>Stripe balance was not read.</span>}
            </div>
          </article>
        )}
      </section>

      <CommissionAdmin
        token={token}
        fresh={fresh}
        onProof={onCommissionProof}
        headers={commissionHeaders}
      />

      <ClassificationAdmin token={token} />

      <section className="desk-table">
        <h2>Direct charges, not enabled</h2>
        <p>{directChargeStudy || "The direct-charge study was not loaded."}</p>
        <h2>Loss prevention</h2>
        <p>Commission stays 3.5%, capped at £150. Card processing, commission, and other costs are listed separately. Refund liability is not changed. A buyer is still refunded in full. The minimum order is off until its database setting is approved and an administrator turns it on. A card below the minimum can still be listed.</p>
        {lossLines.map((line) => (
          <article key={line.label}>
            <div>
              <strong>{line.label}</strong>
              <span>{line.value}</span>
              <span>{line.note}</span>
            </div>
          </article>
        ))}
        {lossComparison.length > 0 && (
          <article>
            <div>
              <strong>One card plus £2.90 postage</strong>
              {lossComparison.map((row) => <span key={row.minimum}>Minimum {row.minimum}: commission {row.commission}, published card-fee estimate {row.estimatedFee}, shop keeps {row.shopKeeps} if the sale completes, shop loses {row.refundLoss} on a full refund, and the estimate turns negative after about {row.refundRate} of sales are refunded.</span>)}
            </div>
          </article>
        )}
        {lossVolume.length > 0 && (
          <article>
            <div>
              <strong>Monthly card sales</strong>
              <span>{lossAssumptions}</span>
              {lossVolume.map((row) => <span key={row.sales}>{row.sales} of cards: commission {row.commission}, estimated result {row.net} if dispute fees are recovered later, {row.netIfDisputesStay} if they are not, planning reserve {row.reserve}.</span>)}
            </div>
          </article>
        )}
        {lossSensitivity.length > 0 && (
          <article>
            <div>
              <strong>£10,000 with one assumption changed</strong>
              {lossSensitivity.map((line) => <span key={line}>{line}</span>)}
            </div>
          </article>
        )}
        {lossScenarios.length > 0 && (
          <article>
            <div>
              <strong>£10,000 fee scenarios</strong>
              <span>These extra amounts are not invoices. The estimated operating profit above does not subtract them.</span>
              {lossScenarios.map((line) => <span key={line}>{line}</span>)}
            </div>
          </article>
        )}
        {lossStress.length > 0 && (
          <article>
            <div>
              <strong>Dispute and failed-reversal reserve</strong>
              {lossStress.map((line) => <span key={line}>{line}</span>)}
            </div>
          </article>
        )}
        <article>
          <div>
            <strong>Seller debt trail</strong>
            <span>{debtStored ? "Each change is stored once against the seller account." : "The debt trail is waiting for approval and is not in the database yet. Existing payout deductions are unchanged."}</span>
            {debtEvents.map((line) => <span key={line}>{line}</span>)}
            {debtStored && debtEvents.length === 0 ? <span>No seller debt has been recorded.</span> : null}
          </div>
        </article>
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const preset = String(form.get("preset") ?? "5");
          const pounds = preset === "custom" ? Number(form.get("custom")) : Number(preset);
          if (!Number.isFinite(pounds)) return;
          const enabled = preset !== "0" && form.get("enabled") === "on";
          void onSaveMinimum(enabled, Math.round(pounds * 100));
        }}>
          <p>{minimumText} Postage is not counted. A cheaper card can still be listed. The minimum stays off until it is turned on and saved. Leaving the box unticked keeps checkout unchanged.</p>
          <label>Minimum card order
            <select name="preset" defaultValue="5">
              <option value="0">£0, no minimum</option>
              <option value="2">£2</option>
              <option value="5">£5</option>
              <option value="10">£10</option>
              <option value="custom">Another amount</option>
            </select>
          </label>
          <label>Another amount in pounds <input name="custom" inputMode="decimal" placeholder="For example 7.50" /></label>
          <label><input type="checkbox" name="enabled" /> Turn the minimum on</label>
          <button type="submit">Save minimum</button>
        </form>
      </section>

      <section className="desk-table">
        <h2>Seller limits and risk budget</h2>
        <p>Seller limits and the risk budget stay off until the box below is ticked. That needs a separate approval. Refunds, Stripe webhooks, and payouts that are already due are not blocked. A new Stripe account does not clear a seller’s debt or raise the limit. Commission stays 3.5%, capped at £150. Cards over £500 still wait for the existing payout approval.</p>
        {riskLines.map((line) => <p key={line}>{line}</p>)}
        {riskReviews.length === 0 ? <p>No order is waiting for a risk review.</p> : riskReviews.map((review) => (
          <article key={review.id}>
            <div>
              <strong>Risk review</strong>
              <span>{review.summary}</span>
              <span>£{(review.cardPence / 100).toFixed(2)} of cards. The buyer has not been charged.</span>
            </div>
            <button type="button" onClick={() => onDecideRisk(review.id, "approve")}>Approve payment</button>
            <button type="button" onClick={() => onDecideRisk(review.id, "decline")}>Decline</button>
          </article>
        ))}
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const budget = Number(form.get("budget"));
          if (!Number.isFinite(budget) || budget < 0) return;
          const sellerId = String(form.get("seller") ?? "").trim();
          void onSaveRisk(form.get("risk") === "on", budget, sellerId, form.get("approve") === "on");
        }}>
          <p>The proposed budget is £200. Warning starts at 75% and manual review starts at 90%. A new order is refused only when the seller’s open cards, or the shop’s open exposure, would pass the limit. Leaving the box unticked keeps checkout unchanged.</p>
          <label>Risk budget in pounds <input name="budget" inputMode="decimal" defaultValue="200" /></label>
          <label><input type="checkbox" name="risk" /> Turn seller limits and the risk budget on</label>
          <label>Seller account id, only when approving one seller <input name="seller" autoComplete="off" /></label>
          <label><input type="checkbox" name="approve" /> Approve this seller up to £2,500</label>
          <button type="submit">Save risk control</button>
        </form>
      </section>

      <section className="desk-table">
        <h2>Stripe webhooks</h2>
        <p>Each Stripe notification is recorded once. A failed notification stays here until Stripe retries it. A duplicate of a finished notification is ignored.</p>
        {!webhookTracking ? <p className="desk-empty">Webhook recording is not in the database yet.</p> : webhookEvents.length === 0 ? <p className="desk-empty">No webhook events recorded yet.</p> : webhookEvents.map((event) => (
          <article key={event.id}>
            <div>
              <strong>{event.type}</strong>
              <span>{event.status}{event.livemode ? "" : " · test"} · {event.attempts} attempt{event.attempts === 1 ? "" : "s"}</span>
              {event.error && <span>{event.error}</span>}
            </div>
          </article>
        ))}
      </section>

      <section className="desk-table">
        <h2>Order emails</h2>
        <p>A rejected message can be sent again. A message that may already have been accepted can be checked with the email service for 24 hours, which is how long that service remembers the request. Neither action takes another payment, refund, or payout. The list does not include the recipient or the address.</p>
        {!emailTracking ? <p className="desk-empty">Email delivery recording is not in the database yet.</p> : emailDeliveries.length === 0 ? <p className="desk-empty">No order emails recorded yet.</p> : emailDeliveries.map((delivery) => (
          <article key={delivery.id}>
            <div>
              <strong>{delivery.kind}</strong>
              <span>{delivery.status}{delivery.httpStatus ? ` · ${delivery.httpStatus}` : ""} · {delivery.refId}</span>
            </div>
            {delivery.retryable && <button type="button" onClick={() => onRetryEmail(delivery.id)}>{delivery.status === "failed" ? "Send again" : "Check whether it was accepted"}</button>}
          </article>
        ))}
      </section>

      <section className="desk-table">
        <h2>Refunds and disputes</h2>
        <p>Read the buyer’s message. If the card did not arrive, or it is not the card they bought, refund them. A parcel with no tracking number is refunded on its own after 5 days. The seller is paid an hour after the buyer confirms, or {DELIVERY_PAYOUT_DAYS} days after the courier shows the parcel delivered. A parcel whose cards are over £500 waits until you approve it, and approving it still waits for that timer. A tracked parcel with no delivery scan is not paid because the buyer stays silent. After you have checked it, you can pay the seller.</p>
        {requests.length === 0 ? <p className="desk-empty">No open refund or dispute requests.</p> : requests.map((request) => (
          <article key={request.id}>
            <div>
              <strong>{request.kind === "refund" ? "Refund request" : request.kind === "refund_failed" ? "Failed refund" : request.kind === "unposted" ? "Not posted in 5 days" : request.kind === "oversold" ? "Sold out at payment" : request.kind === "review" ? "Over £500" : request.kind === "check" ? "No delivery scan" : request.kind === "chargeback" ? "Chargeback" : "Dispute"}</strong>
              <span>{request.email || "No email"} · seller {request.sellerName}</span>
              <span>{request.reason}</span>
              {request.trackingNumber && <span>{request.carrier} {request.trackingNumber}</span>}
            </div>
            <ul>
              {request.items.map((item, index) => <li key={`${request.id}-${index}`}>{item.quantity} × {item.name}</li>)}
            </ul>
            <div>
              <b>{gbp(request.refundPence)}</b>
              {request.kind === "chargeback" ? <span>Stripe has returned this payment to the buyer’s bank. The seller is not paid.</span> : request.kind === "refund_failed" ? (
                <>
                  <span>The buyer is still owed this parcel. Retry the refund. Do not release the seller payout.</span>
                  <button type="button" onClick={() => onDecide(request.id, "refund")}>Retry the refund</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => onDecide(request.id, "refund")}>Refund the buyer</button>
                  {request.kind === "check" || request.kind === "review"
                    ? <button type="button" onClick={() => onDecide(request.id, "approve")}>{request.kind === "review" ? "Approve the payout" : "Pay after a check"}</button>
                    : <button type="button" onClick={() => onDecide(request.id, "release")}>Release the payout</button>}
                </>
              )}
            </div>
          </article>
        ))}
      </section>

      <section className="desk-table">
        <h2>Parcels not delivered yet</h2>
        <p>These orders have been paid, and the buyer has not confirmed them. A parcel with no tracking number is still waiting to be posted.</p>
        {parcels.length === 0 ? <p className="desk-empty">No open parcels.</p> : parcels.map((parcel) => (
          <article key={parcel.id}>
            <div>
              <strong>{parcel.sellerName}</strong>
              <span>{parcel.email || "No email"}</span>
              {parcel.address && <span>{parcel.address}</span>}
              <span>{parcel.trackingNumber ? `${parcel.carrier || "Courier"} ${parcel.trackingNumber}` : "No tracking number yet"}</span>
              <span>{parcel.status}</span>
            </div>
            <ul>
              {parcel.items.map((item, index) => <li key={`${parcel.id}-${index}`}>{item.quantity} × {item.name}</li>)}
            </ul>
          </article>
        ))}
      </section>

      {notice && <p role="status">{notice}</p>}
      {error && <p className="desk-error" role="status">{error}</p>}

      {transactions.length === 0 && !error ? (
        <p className="desk-empty">No paid transactions yet. Completed checkouts will appear here.</p>
      ) : (
        <div className="desk-table">
          {transactions.map((transaction) => (
            <article key={transaction.id}>
              <div>
                <strong>{formatWhen(transaction.created)}</strong>
                <span>{transaction.name || "Customer"}</span>
                <span>{transaction.email || "No email"}</span>
                {transaction.address && <span>{transaction.address}</span>}
                {transaction.parcels.map((parcel) => (
                  <span key={parcel.id}>
                    {parcel.sellerName}: {parcel.status}{parcel.trackingNumber ? ` · ${parcel.carrier || ""} ${parcel.trackingNumber}` : ""}
                    {parcel.canRefund ? <button type="button" onClick={() => onDecide(parcel.id, "refund")}>Refund the buyer</button> : null}
                  </span>
                ))}
              </div>
              <ul>
                {transaction.items.length === 0 ? (
                  <li>Card details unavailable</li>
                ) : (
                  transaction.items.map((item, index) => (
                    <li key={`${transaction.id}-${index}`}>{item.quantity} × {item.name}</li>
                  ))
                )}
              </ul>
              <b>
                {gbp(Math.max(0, transaction.amountPence - (transaction.refundedPence ?? 0)))}
                {(transaction.refundedPence ?? 0) > 0 && <small>{transaction.refundedPence >= transaction.amountPence ? "Refunded" : `${gbp(transaction.refundedPence)} refunded`}</small>}
                {transaction.commissionPence != null && <small>Your fee {gbp(transaction.commissionPence)}</small>}
              </b>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

function formatWhen(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}
