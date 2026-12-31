"use client";

import { FormEvent, useEffect, useState } from "react";
import { AdminNav } from "@/components/admin-nav";
import { LoadingBlock } from "@/components/loading-block";
import { poundsFromPence } from "@/lib/finance-definitions";
import { DEFAULT_PROFIT_INPUT, type ProfitScenarioInput, type ProfitScenarioResult } from "@/lib/profitability";
import { freshAuth, stepHeaders } from "@/lib/fresh-auth";
import { supabase } from "@/lib/supabase-browser";

export default function AdminProfitabilityPage() {
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out" | "mfa">("loading");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [headers, setHeaders] = useState<HeadersInit>({});
  const [input, setInput] = useState<ProfitScenarioInput>(DEFAULT_PROFIT_INPUT);
  const [result, setResult] = useState<ProfitScenarioResult | null>(null);
  const [providers, setProviders] = useState<{ name: string; status: string; notes: string }[]>([]);
  const [scenarios, setScenarios] = useState<{
    live?: ProfitScenarioResult;
    proposed?: ProfitScenarioResult;
    card?: ProfitScenarioResult;
    payByBank?: ProfitScenarioResult;
    baskets?: { averageBasketPence: number; live: ProfitScenarioResult; proposed: ProfitScenarioResult }[];
    payouts?: { label: string; permitted: string; result: ProfitScenarioResult }[];
    sensitivity?: { label: string; result: ProfitScenarioResult }[];
  } | null>(null);

  async function load(nextHeaders: HeadersInit) {
    const response = await fetch("/api/admin/reports", { headers: nextHeaders, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (response.status === 403 && body.code === "step_up_required") {
      setState("mfa");
      return;
    }
    if (!response.ok) throw new Error(body.error || "The calculator could not be loaded.");
    setHeaders(nextHeaders);
    setProviders(body.providers ?? []);
    setScenarios(body.scenarios ?? null);
    setResult(body.scenarios?.live ?? null);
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
        setMessage(error instanceof Error ? error.message : "The calculator could not be loaded.");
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
      setMessage(error instanceof Error ? error.message : "The calculator could not be loaded.");
      setState("error");
    }
  }

  async function calculate(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/admin/reports", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(input)
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(body.error || "The scenario could not be calculated.");
      return;
    }
    setResult(body.result);
  }

  function setNumber(key: keyof ProfitScenarioInput, value: string) {
    setInput((current) => ({ ...current, [key]: Number(value) }));
  }

  if (state === "loading") return <main className="desk"><LoadingBlock label="Loading the profitability calculator." /></main>;
  if (state === "signed-out") return <main className="desk"><p>Please sign in as an administrator.</p></main>;
  if (state === "mfa") {
    return (
      <main className="desk">
        <h1>Profitability calculator</h1>
        <label className="desk-code">Authenticator code<input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" /></label>
        <button type="button" onClick={() => void confirm()}>Confirm</button>
      </main>
    );
  }
  if (state === "error") return <main className="desk"><p role="alert">{message}</p></main>;

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Profitability calculator</h1>
          <p>Scenarios are assumptions. They are not confirmed financial results. Live commission stays 3.5% with the £150 cap. Proposed 5% and 4% stay unpublished.</p>
        </div>
        <AdminNav current="/admin/profitability" />
      </header>
      <form className="desk-form" onSubmit={(event) => void calculate(event)}>
        <label>Private commission bps<input value={input.privateBps} onChange={(event) => setNumber("privateBps", event.target.value)} /></label>
        <label>Business commission bps<input value={input.businessBps} onChange={(event) => setNumber("businessBps", event.target.value)} /></label>
        <label>Business share bps<input value={input.businessShareBps} onChange={(event) => setNumber("businessShareBps", event.target.value)} /></label>
        <label>Commission cap pence<input value={input.capPence} onChange={(event) => setNumber("capPence", event.target.value)} /></label>
        <label>Average basket pence<input value={input.averageBasketPence} onChange={(event) => setNumber("averageBasketPence", event.target.value)} /></label>
        <label>Monthly transactions<input value={input.monthlyTransactions} onChange={(event) => setNumber("monthlyTransactions", event.target.value)} /></label>
        <label>Monthly active sellers<input value={input.monthlyActiveSellers} onChange={(event) => setNumber("monthlyActiveSellers", event.target.value)} /></label>
        <label>Payouts per seller<input value={input.payoutsPerSeller} onChange={(event) => setNumber("payoutsPerSeller", event.target.value)} /></label>
        <label>Average payout pence<input value={input.averagePayoutPence} onChange={(event) => setNumber("averagePayoutPence", event.target.value)} /></label>
        <label>Card rate bps<input value={input.cardRateBps} onChange={(event) => setNumber("cardRateBps", event.target.value)} /></label>
        <label>Card fixed pence<input value={input.cardFixedPence} onChange={(event) => setNumber("cardFixedPence", event.target.value)} /></label>
        <label>Connected-account fee pence<input value={input.connectedAccountFeePence} onChange={(event) => setNumber("connectedAccountFeePence", event.target.value)} /></label>
        <label>Radar fee pence<input value={input.radarFeePence} onChange={(event) => setNumber("radarFeePence", event.target.value)} /></label>
        <label>Payout rate bps<input value={input.payoutRateBps} onChange={(event) => setNumber("payoutRateBps", event.target.value)} /></label>
        <label>Payout fixed pence<input value={input.payoutFixedPence} onChange={(event) => setNumber("payoutFixedPence", event.target.value)} /></label>
        <label>Pay by Bank rate bps<input value={input.payByBankRateBps} onChange={(event) => setNumber("payByBankRateBps", event.target.value)} /></label>
        <label>Pay by Bank fixed pence<input value={input.payByBankFixedPence} onChange={(event) => setNumber("payByBankFixedPence", event.target.value)} /></label>
        <label>Refund rate bps<input value={input.refundRateBps} onChange={(event) => setNumber("refundRateBps", event.target.value)} /></label>
        <label>Dispute rate bps<input value={input.disputeRateBps} onChange={(event) => setNumber("disputeRateBps", event.target.value)} /></label>
        <label>Unrecoverable chargeback pence<input value={input.unrecoverableChargebackPence} onChange={(event) => setNumber("unrecoverableChargebackPence", event.target.value)} /></label>
        <label>Hosting pence<input value={input.hostingPence} onChange={(event) => setNumber("hostingPence", event.target.value)} /></label>
        <label>Other operating pence<input value={input.otherOperatingPence} onChange={(event) => setNumber("otherOperatingPence", event.target.value)} /></label>
        <label>Method<select value={input.method} onChange={(event) => setInput((current) => ({ ...current, method: event.target.value === "pay_by_bank" ? "pay_by_bank" : "card" }))}><option value="card">Card</option><option value="pay_by_bank">Pay by Bank comparison</option></select></label>
        <button type="submit">Calculate scenario</button>
      </form>
      {message ? <p role="alert">{message}</p> : null}
      {result ? (
        <section className="overview-grid">
          <article><span>Gross merchandise value</span><strong>{poundsFromPence(result.gmvPence)}</strong></article>
          <article><span>Gross commission revenue</span><strong>{poundsFromPence(result.commissionPence)}</strong></article>
          <article><span>Estimated expenses</span><strong>{poundsFromPence(result.expensesPence)}</strong></article>
          <article><span>Estimated profit</span><strong>{poundsFromPence(result.profitPence)}</strong></article>
          <article><span>Profit margin</span><strong>{(result.marginBps / 100).toFixed(2)}%</strong></article>
          <article><span>Break-even transactions</span><strong>{result.breakEvenTransactions ?? "Not reached"}</strong></article>
        </section>
      ) : <p className="desk-empty">Calculate a scenario to see estimated profit.</p>}
      {result ? <section className="desk-table">{result.notes.map((note) => <p key={note}>{note}</p>)}</section> : null}
      {scenarios ? (
        <section className="desk-table">
          <h2>Commission and payment comparisons</h2>
          <p>These comparisons are assumptions. Live commission stays 3.5%. Proposed 5% and 4% stay unpublished. Pay by Bank stays disabled.</p>
          <article><div><strong>Current 3.5% commission</strong><span>Estimated profit</span></div><b>{poundsFromPence(scenarios.live?.profitPence ?? null)}</b></article>
          <article><div><strong>Proposed 5% private and 4% verified business</strong><span>Unpublished scenario</span></div><b>{poundsFromPence(scenarios.proposed?.profitPence ?? null)}</b></article>
          <article><div><strong>Card payments</strong></div><b>{poundsFromPence(scenarios.card?.profitPence ?? null)}</b></article>
          <article><div><strong>Pay by Bank comparison</strong><span>Not activated</span></div><b>{poundsFromPence(scenarios.payByBank?.profitPence ?? null)}</b></article>
        </section>
      ) : null}
      {scenarios?.baskets ? (
        <section className="desk-table">
          <h2>Basket scenarios</h2>
          {scenarios.baskets.map((row) => (
            <article key={row.averageBasketPence}>
              <div><strong>{poundsFromPence(row.averageBasketPence)}</strong><span>One transaction. Live versus proposed commission.</span></div>
              <b>{poundsFromPence(row.live.profitPence)}<small>proposed {poundsFromPence(row.proposed.profitPence)}</small></b>
            </article>
          ))}
        </section>
      ) : null}
      {scenarios?.payouts ? (
        <section className="desk-table">
          <h2>Payout consolidation scenarios</h2>
          <p>Longer holding periods and consolidated payouts are not assumed to be permitted until Stripe confirms them. The £2 connected-account fee is triggered by a payout to the seller bank or debit card.</p>
          {scenarios.payouts.map((row) => (
            <article key={row.label}><div><strong>{row.label}</strong><span>{row.permitted}</span></div><b>{poundsFromPence(row.result.profitPence)}</b></article>
          ))}
        </section>
      ) : null}
      {scenarios?.sensitivity ? (
        <section className="desk-table">
          <h2>Loss and chargeback sensitivity</h2>
          {scenarios.sensitivity.map((row) => (
            <article key={row.label}><div><strong>{row.label}</strong><span>Estimated profit after the configured loss rate.</span></div><b>{poundsFromPence(row.result.profitPence)}</b></article>
          ))}
        </section>
      ) : null}
      <section className="desk-table">
        <h2>Payment providers</h2>
        <p>No alternative provider is activated. Wise and PayPal are not assumed to replace the marketplace payment infrastructure.</p>
        {providers.map((provider) => <article key={provider.name}><div><strong>{provider.name}</strong><span>{provider.notes}</span></div><b>{provider.status}</b></article>)}
      </section>
    </main>
  );
}
