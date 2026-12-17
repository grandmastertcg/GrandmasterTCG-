"use client";

import { FormEvent, useEffect, useState } from "react";
import { freshAuth } from "@/lib/fresh-auth";
import { supabase } from "@/lib/supabase-browser";

type Enrolment = { factorId: string; qr: string; secret: string };

export default function SecurityPage() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [verified, setVerified] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [enforced, setEnforced] = useState(false);
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const session = await supabase.auth.getSession();
    const token = session.data.session?.access_token ?? "";
    if (!token) {
      setSignedIn(false);
      setReady(true);
      return;
    }
    setSignedIn(true);
    const listed = await supabase.auth.mfa.listFactors();
    setVerified(Boolean(listed.data?.totp.some((factor) => factor.status === "verified")));
    const access = await fetch("/api/admin/check", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const body = await access.json().catch(() => ({})) as { admin?: boolean; enforced?: boolean; code?: string };
    setAdmin(body.admin === true || body.code === "mfa_required");
    setEnforced(body.enforced === true || body.code === "mfa_required");
    setReady(true);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function startEnrolment() {
    setBusy(true);
    setMessage("");
    const enrolled = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "GrandmasterTCG", issuer: "GrandmasterTCG" });
    setBusy(false);
    if (enrolled.error || !enrolled.data?.totp) {
      setMessage("The authenticator could not be started.");
      return;
    }
    setEnrolment({ factorId: enrolled.data.id, qr: enrolled.data.totp.qr_code, secret: enrolled.data.totp.secret });
    setCode("");
  }

  async function confirmEnrolment(event: FormEvent) {
    event.preventDefault();
    if (!enrolment) return;
    setBusy(true);
    setMessage("");
    const challenge = await supabase.auth.mfa.challenge({ factorId: enrolment.factorId });
    if (challenge.error || !challenge.data) {
      setBusy(false);
      setMessage("The authenticator could not be checked.");
      return;
    }
    const verifiedCode = await supabase.auth.mfa.verify({ factorId: enrolment.factorId, challengeId: challenge.data.id, code: code.replace(/\s/g, "") });
    setBusy(false);
    if (verifiedCode.error) {
      setMessage("That authenticator code was not accepted.");
      return;
    }
    setEnrolment(null);
    setCode("");
    setMessage("The authenticator app is confirmed. The setup secret has been cleared from this page.");
    await refresh();
  }

  async function makeMandatory(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const proof = await freshAuth("admin-mfa-enforce", code);
    if ("error" in proof) {
      setBusy(false);
      setMessage(proof.error ?? "That authenticator code was not accepted.");
      return;
    }
    const saved = await fetch("/api/admin/mfa/policy", {
      method: "POST",
      headers: { Authorization: `Bearer ${proof.token}`, "Content-Type": "application/json", "X-Step-Up": proof.grantId, "X-Step-Nonce": proof.nonce },
      body: JSON.stringify({})
    });
    const body = await saved.json().catch(() => ({})) as { error?: string; enforced?: boolean };
    setBusy(false);
    setCode("");
    if (!saved.ok) {
      setMessage(body.error || "Mandatory authenticator sign-in was not switched on.");
      return;
    }
    setMessage("Administrator sign-in now requires an authenticator code.");
    await refresh();
  }

  async function removeFactor() {
    if (admin && enforced) return;
    setBusy(true);
    const listed = await supabase.auth.mfa.listFactors();
    const factor = listed.data?.totp.find((item) => item.status === "verified");
    if (!factor) {
      setBusy(false);
      return;
    }
    const removed = await supabase.auth.mfa.unenroll({ factorId: factor.id });
    setBusy(false);
    setMessage(removed.error ? "The authenticator could not be removed." : "The authenticator app was removed.");
    await refresh();
  }

  if (!ready) return <main className="account"><p>Checking your account...</p></main>;
  if (!signedIn) return <main className="account"><h1>Authenticator</h1><p><a href="/login">Sign in</a> to set up an authenticator app.</p></main>;

  return (
    <main className="account">
      <p><a href="/account">Account</a></p>
      <h1>Authenticator</h1>
      <p>An authenticator app is optional for buying and selling. Administrator pages can require it. The shop does not store the setup secret, and this page does not show a recovery code.</p>
      {verified ? <p>An authenticator app is confirmed for this account.</p> : <p>No authenticator app is confirmed yet.</p>}
      {admin ? <p>{enforced ? "Administrator sign-in requires an authenticator code." : "Mandatory administrator sign-in is not switched on yet."}</p> : null}
      {!verified && !enrolment ? <button type="button" onClick={() => void startEnrolment()} disabled={busy}>Set up an authenticator app</button> : null}
      {enrolment ? (
        <form onSubmit={confirmEnrolment}>
          <p>Scan this code with your authenticator app, or enter the secret manually. Leave this page and it is no longer shown.</p>
          <img src={enrolment.qr} alt="Authenticator setup code" width={180} height={180} />
          <p>{enrolment.secret}</p>
          <label>
            6-digit code
            <input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
          </label>
          <button type="submit" disabled={busy}>Confirm authenticator</button>
        </form>
      ) : null}
      {admin && verified && !enforced ? (
        <form onSubmit={makeMandatory}>
          <p>Switching this on requires a new authenticator code. It cannot be switched off from the website.</p>
          <label>
            6-digit code
            <input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
          </label>
          <button type="submit" disabled={busy}>Make authenticator sign-in mandatory</button>
        </form>
      ) : null}
      {verified && !(admin && enforced) ? <p><button type="button" onClick={() => void removeFactor()} disabled={busy}>Remove authenticator app</button></p> : null}
      {message ? <p>{message}</p> : null}
    </main>
  );
}
