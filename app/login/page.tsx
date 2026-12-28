"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/site-chrome";
import { SkipLink } from "@/components/skip-link";
import { accountServiceMessage, withTimeout } from "@/lib/auth-feedback";
import { importDeviceSavedSearches } from "@/lib/saved-searches";
import { supabase } from "@/lib/supabase-browser";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"error" | "ok">("error");
  const [loading, setLoading] = useState(false);
  const [authenticator, setAuthenticator] = useState(false);
  const [code, setCode] = useState("");

  function show(next: string, kind: "error" | "ok") {
    setTone(kind);
    setMessage(next);
  }

  async function login(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) {
      show("Enter your email and password.", "error");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const { data, error } = await withTimeout(supabase.auth.signInWithPassword({ email: email.trim(), password }));
      if (error) {
        show(accountServiceMessage(error, "Sign-in failed."), "error");
        return;
      }
      const token = data.session?.access_token;
      if (!token) {
        show("Check your email to confirm this account, then sign in.", "error");
        return;
      }
      setPassword("");
      const level = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (level.data?.nextLevel === "aal2" && level.data.currentLevel !== "aal2") {
        setAuthenticator(true);
        show("Enter the code from your authenticator app.", "ok");
        return;
      }
      await importDeviceSavedSearches(token);
      await continueAfterSignIn(token);
    } catch (error) {
      show(accountServiceMessage(error instanceof Error ? error : null, "Sign-in failed."), "error");
    } finally {
      setLoading(false);
    }
  }

  async function continueAfterSignIn(token: string) {
    const access = await fetch("/api/admin/check", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const body = await access.json().catch(() => ({ admin: false })) as { admin?: boolean; code?: string };
    const next = new URLSearchParams(window.location.search).get("next");
    if (body.code === "mfa_required") router.push("/account/security");
    else router.push(next === "/" ? "/?basket=saved" : body.admin ? "/admin" : "/account");
  }

  async function confirmAuthenticator(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    const listed = await supabase.auth.mfa.listFactors();
    const factor = listed.data?.totp.find((item) => item.status === "verified");
    if (!factor) {
      setLoading(false);
      show("Set up an authenticator app from your account.", "error");
      return;
    }
    const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id });
    if (challenge.error || !challenge.data) {
      setLoading(false);
      show("The authenticator could not be checked.", "error");
      return;
    }
    const verified = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.data.id, code: code.replace(/\s/g, "") });
    setLoading(false);
    if (verified.error) {
      show("That authenticator code was not accepted.", "error");
      return;
    }
    const token = verified.data?.access_token ?? (await supabase.auth.getSession()).data.session?.access_token ?? "";
    if (!token) {
      show("Sign in again.", "error");
      return;
    }
    setCode("");
    await importDeviceSavedSearches(token);
    await continueAfterSignIn(token);
  }

  async function forgot() {
    if (!email.trim()) {
      show("Enter your email address first.", "error");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const { error } = await withTimeout(supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`
      }));
      if (error) show(accountServiceMessage(error, "The reset email could not be sent."), "error");
      else show("Password reset email sent. Open the link in that email to choose a new password.", "ok");
    } catch (error) {
      show(accountServiceMessage(error instanceof Error ? error : null, "The reset email could not be sent."), "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="join" id="content" tabIndex={-1}>
      <SkipLink />
      <div className="page-tools"><ThemeToggle /></div>
      <section className="join-card">
        <a href="/">GrandmasterTCG</a>
        <h1>Sign in</h1>
        <p>Buy from the market, or open your account to sell cards.</p>
        {authenticator ? (
          <form onSubmit={confirmAuthenticator}>
            <label>
              Authenticator code
              <input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
            </label>
            <button type="submit" disabled={loading}>{loading ? "Checking..." : "Continue"}</button>
          </form>
        ) : null}
        <form onSubmit={login} noValidate hidden={authenticator}>
          <label>
            Email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
          </label>
          <button type="submit" disabled={loading} aria-busy={loading}>{loading ? "Signing in..." : "Sign in"}</button>
        </form>
        {message && <p className={tone === "ok" ? "join-note" : "join-error"} role={tone === "ok" ? "status" : "alert"}>{message}</p>}
        <p><button className="text-btn" type="button" onClick={() => void forgot()} disabled={loading}>Forgot password</button></p>
        <p>New here? <a href="/signup">Create an account</a></p>
      </section>
    </main>
  );
}
