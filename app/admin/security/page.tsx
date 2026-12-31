"use client";

import { useEffect, useState } from "react";
import { AdminNav } from "@/components/admin-nav";
import { LoadingBlock } from "@/components/loading-block";
import { freshAuth, stepHeaders } from "@/lib/fresh-auth";
import { supabase } from "@/lib/supabase-browser";

type SecurityView = {
  snapshot: {
    enabled: boolean;
    signals: { key: string; label: string; count: number; recommendation: string }[];
    recommendations: string[];
    blockers: string[];
  };
  findings: string[];
};

export default function AdminSecurityPage() {
  const [state, setState] = useState<"loading" | "ready" | "error" | "signed-out" | "mfa">("loading");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [data, setData] = useState<SecurityView | null>(null);

  async function load(headers: HeadersInit) {
    const response = await fetch("/api/admin/security", { headers, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (response.status === 403 && body.code === "step_up_required") {
      setState("mfa");
      return;
    }
    if (!response.ok) throw new Error(body.error || "The security monitor could not be loaded.");
    setData(body as SecurityView);
    setState("ready");
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data: session }) => {
      const access = session.session?.access_token ?? "";
      if (!access) {
        setState("signed-out");
        return;
      }
      try {
        await load({ Authorization: `Bearer ${access}` });
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "The security monitor could not be loaded.");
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
      setMessage(error instanceof Error ? error.message : "The security monitor could not be loaded.");
      setState("error");
    }
  }

  if (state === "loading") return <main className="desk"><LoadingBlock label="Loading the security monitor." /></main>;
  if (state === "signed-out") return <main className="desk"><p>Please sign in as an administrator.</p></main>;
  if (state === "mfa") {
    return (
      <main className="desk">
        <h1>Security and fraud monitoring</h1>
        <label className="desk-code">Authenticator code<input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" /></label>
        <button type="button" onClick={() => void confirm()}>Confirm</button>
      </main>
    );
  }
  if (state === "error" || !data) return <main className="desk"><p role="alert">{message || "The security monitor could not be loaded."}</p></main>;

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Security and fraud monitoring</h1>
          <p>This page is read-only. It does not activate limits, change controls, or suspend users.</p>
        </div>
        <AdminNav current="/admin/security" />
      </header>
      <section className="desk-table">
        <h2>Findings</h2>
        {data.findings.map((finding) => <p key={finding}>{finding}</p>)}
      </section>
      <section className="desk-table">
        <h2>Fraud signals</h2>
        {data.snapshot.signals.map((signal) => (
          <article key={signal.key}>
            <div><strong>{signal.label}</strong><span>{signal.recommendation}</span></div>
            <b>{signal.count}</b>
          </article>
        ))}
      </section>
      <section className="desk-table">
        <h2>Recommendations</h2>
        {data.snapshot.recommendations.map((item) => <p key={item}>{item}</p>)}
      </section>
      <section className="desk-alert">
        <h2>Commercial launch blockers</h2>
        <ul>{data.snapshot.blockers.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>
    </main>
  );
}
