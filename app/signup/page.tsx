"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/site-chrome";
import { SkipLink } from "@/components/skip-link";
import { accountServiceMessage, signupProblems, withTimeout } from "@/lib/auth-feedback";
import { supabase } from "@/lib/supabase-browser";
import { CommissionNotice } from "@/components/commission-notice";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"error" | "ok">("error");
  const [loading, setLoading] = useState(false);

  async function signup(event: FormEvent) {
    event.preventDefault();
    const problem = signupProblems({ name, email, password });
    if (problem) {
      setTone("error");
      setMessage(problem);
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const { data, error } = await withTimeout(supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: name.trim() },
          emailRedirectTo: `${window.location.origin}/account`
        }
      }));
      if (error) {
        setTone("error");
        setMessage(accountServiceMessage(error, "Account could not be created."));
        return;
      }
      if (data.session) {
        router.push("/account");
        return;
      }
      setTone("ok");
      setMessage("Account created. Check your email to confirm it, then sign in.");
    } catch (error) {
      setTone("error");
      setMessage(accountServiceMessage(error instanceof Error ? error : null, "Account could not be created."));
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
        <h1>Create an account</h1>
        <p>Use it to buy cards and to list cards you want to sell. <CommissionNotice kind="summary" /> Postage and the card processing fee stay separate. Read the <a href="/fees">fees</a> before you list a card.</p>
        <form onSubmit={signup} noValidate>
          <label>
            Display name
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="nickname" minLength={2} maxLength={40} required />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
          </label>
          <button type="submit" disabled={loading} aria-busy={loading}>{loading ? "Creating account..." : "Create account"}</button>
        </form>
        {message && <p className={tone === "ok" ? "join-note" : "join-error"} role={tone === "ok" ? "status" : "alert"}>{message}</p>}
        <p>Already registered? <a href="/login">Sign in</a></p>
        <p>By creating an account you agree to the <a href="/terms">terms and conditions</a> and the <a href="/privacy">privacy notice</a>.</p>
      </section>
    </main>
  );
}
