"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/site-chrome";
import { accountServiceMessage, withTimeout } from "@/lib/auth-feedback";
import { supabase } from "@/lib/supabase-browser";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"error" | "ok">("error");
  const [loading, setLoading] = useState(false);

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
      const access = await fetch("/api/admin/check", { headers: { Authorization: `Bearer ${token}` } });
      const body = access.ok ? await access.json() : { admin: false };
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next === "/" ? "/?basket=saved" : body.admin ? "/admin" : "/account");
    } catch (error) {
      show(accountServiceMessage(error instanceof Error ? error : null, "Sign-in failed."), "error");
    } finally {
      setLoading(false);
    }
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
    <main className="join">
      <div className="page-tools"><ThemeToggle /></div>
      <section className="join-card">
        <a href="/">GrandmasterTCG</a>
        <h1>Sign in</h1>
        <p>Buy from the market, or open your account to sell cards.</p>
        <form onSubmit={login} noValidate>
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
