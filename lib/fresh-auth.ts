"use client";

import { supabase } from "@/lib/supabase-browser";

export function stepNonce() {
  return crypto.randomUUID().replace(/-/g, "");
}

export async function freshAuth(action: string, code: string) {
  const trimmed = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(trimmed)) return { error: "Enter the 6-digit authenticator code." };
  const session = await supabase.auth.getSession();
  if (!session.data.session) return { error: "Sign in again." };
  const listed = await supabase.auth.mfa.listFactors();
  if (listed.error) return { error: "The authenticator could not be checked." };
  const factor = listed.data.totp.find((item) => item.status === "verified");
  if (!factor) return { error: "Set up an authenticator app first." };
  const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id });
  if (challenge.error || !challenge.data) return { error: "The authenticator could not be checked." };
  const verified = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.data.id, code: trimmed });
  if (verified.error) return { error: "That authenticator code was not accepted." };
  const token = verified.data?.access_token ?? (await supabase.auth.getSession()).data.session?.access_token ?? "";
  if (!token) return { error: "Sign in again." };
  const minted = await fetch("/api/account/mfa/step-up", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action })
  });
  const body = await minted.json().catch(() => ({})) as { grantId?: unknown; error?: unknown };
  if (!minted.ok || typeof body.grantId !== "string") {
    return { error: typeof body.error === "string" ? body.error : "That authenticator code was not accepted." };
  }
  return { token, grantId: body.grantId, nonce: stepNonce() };
}

export function stepHeaders(proof: { token: string; grantId: string; nonce: string }) {
  return {
    Authorization: `Bearer ${proof.token}`,
    "X-Step-Up": proof.grantId,
    "X-Step-Nonce": proof.nonce
  };
}
