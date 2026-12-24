"use client";

import { FormEvent, useEffect, useState } from "react";
import { ThemeToggle } from "@/components/site-chrome";
import { SkipLink } from "@/components/skip-link";
import { recoveryCopy, recoveryFailure, recoveryLink } from "@/lib/auth-recovery";
import { accountServiceMessage, withTimeout } from "@/lib/auth-feedback";
import { supabase } from "@/lib/supabase-browser";

type Phase = "checking" | "confirm" | "ready" | "expired" | "invalid" | "missing";

export default function Page() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"error" | "ok">("error");
  const [phase, setPhase] = useState<Phase>("checking");
  const [tokenHash, setTokenHash] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const link = recoveryLink(window.location.href);
    if (link.kind === "confirm") {
      setTokenHash(link.tokenHash);
      setPhase("confirm");
      return;
    }
    if (link.kind === "expired" || link.kind === "invalid") {
      setPhase(link.kind);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) setPhase("ready");
      else setPhase(link.kind === "implicit" ? "invalid" : "missing");
    }).catch(() => {
      setTone("error");
      setMessage("The account service could not be reached. Check your connection and try again.");
      setPhase("missing");
    });
  }, []);

  function clearRecoveryQuery() {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    window.history.replaceState(window.history.state, "", url.pathname);
  }

  async function continueReset() {
    if (!tokenHash) {
      setPhase("invalid");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const { data, error } = await withTimeout(supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" }));
      clearRecoveryQuery();
      setTokenHash("");
      if (error || !data.session) {
        setPhase(recoveryFailure(error));
        return;
      }
      setPhase("ready");
    } catch (error) {
      setTone("error");
      setMessage(accountServiceMessage(error instanceof Error ? error : null, "The reset link could not be confirmed."));
    } finally {
      setLoading(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      setTone("error");
      setMessage("Use a password of at least 8 characters.");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setTone("error");
        setPhase("missing");
        return;
      }
      const { error } = await withTimeout(supabase.auth.updateUser({ password }));
      if (error) {
        setTone("error");
        setMessage(accountServiceMessage(error, "The password could not be updated."));
        return;
      }
      setTone("ok");
      setMessage("Password updated. You can sign in with it.");
    } catch (error) {
      setTone("error");
      setMessage(accountServiceMessage(error instanceof Error ? error : null, "The password could not be updated."));
    } finally {
      setLoading(false);
    }
  }

  const problem = phase === "expired" || phase === "invalid" || phase === "missing" ? recoveryCopy[phase] : "";

  return (
    <main className="join" id="content" tabIndex={-1}>
      <SkipLink />
      <div className="page-tools"><ThemeToggle /></div>
      <section className="join-card">
        <a href="/">GrandmasterTCG</a>
        <h1>Choose a new password</h1>
        {phase === "checking" && <p role="status">Checking this reset link...</p>}
        {phase === "confirm" && (
          <>
            <p>Continue to confirm this reset link, then choose a new password.</p>
            <button type="button" onClick={() => void continueReset()} disabled={loading} aria-busy={loading}>{loading ? "Checking..." : "Continue"}</button>
          </>
        )}
        {phase === "ready" && (
          <>
            <p>{recoveryCopy.ready}</p>
            <form onSubmit={save} noValidate>
              <label>
                New password
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
              </label>
              <button type="submit" disabled={loading} aria-busy={loading}>{loading ? "Saving..." : "Save password"}</button>
            </form>
          </>
        )}
        {problem && <p className="join-error" role="alert">{problem}</p>}
        {message && <p className={tone === "ok" ? "join-note" : "join-error"} role={tone === "ok" ? "status" : "alert"}>{message}</p>}
        <p><a href="/login">Back to sign in</a></p>
      </section>
    </main>
  );
}
