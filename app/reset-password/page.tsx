"use client";

import { FormEvent, useEffect, useState } from "react";
import { ThemeToggle } from "@/components/site-chrome";
import { accountServiceMessage, withTimeout } from "@/lib/auth-feedback";
import { supabase } from "@/lib/supabase-browser";

export default function Page() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"error" | "ok">("error");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        setTone("error");
        setMessage("Open a fresh password reset email link, then choose a new password.");
      }
    }).catch(() => {
      setTone("error");
      setMessage("The account service could not be reached. Check your connection and try again.");
    });
  }, []);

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
        setMessage("Open a fresh password reset email link.");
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

  return (
    <main className="join">
      <div className="page-tools"><ThemeToggle /></div>
      <section className="join-card">
        <a href="/">GrandmasterTCG</a>
        <h1>Choose a new password</h1>
        <p>Use at least 8 characters. This does not change an existing order.</p>
        <form onSubmit={save} noValidate>
          <label>
            New password
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
          </label>
          <button type="submit" disabled={loading} aria-busy={loading}>{loading ? "Saving..." : "Save password"}</button>
        </form>
        {message && <p className={tone === "ok" ? "join-note" : "join-error"} role={tone === "ok" ? "status" : "alert"}>{message}</p>}
        <p><a href="/login">Back to sign in</a></p>
      </section>
    </main>
  );
}
