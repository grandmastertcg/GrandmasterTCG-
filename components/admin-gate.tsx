"use client";

import { useEffect, useState } from "react";
import { withTimeout } from "@/lib/auth-feedback";
import { supabase } from "@/lib/supabase-browser";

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

export function AdminGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"loading" | "ok" | "mfa" | "signed-out">("loading");

  useEffect(() => {
    let cancelled = false;
    async function check() {
      let token = storedAccessToken();
      if (!token) {
        try {
          token = (await withTimeout(supabase.auth.getSession(), 8000)).data.session?.access_token ?? "";
        } catch {
          token = storedAccessToken();
        }
      }
      if (!token) {
        if (!cancelled) setState("signed-out");
        return;
      }
      const response = await fetch("/api/admin/check", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await response.json().catch(() => ({})) as { mfaRequired?: boolean; code?: string; admin?: boolean };
      if (cancelled) return;
      if (body.code === "mfa_required" || body.mfaRequired) setState("mfa");
      else if (response.ok && body.admin) setState("ok");
      else setState("signed-out");
    }
    void check();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "loading") return <main className="desk"><p>Checking login...</p></main>;
  if (state === "mfa") {
    return (
      <main className="account">
        <h1>Authenticator required</h1>
        <p>Administrator pages need a verified authenticator code. A password by itself is not enough.</p>
        <p><a href="/account/security">Set up or enter the authenticator code</a></p>
      </main>
    );
  }
  if (state === "signed-out") return <main className="desk"><p>Sign in as an administrator. <a href="/login">Sign in</a></p></main>;
  return children;
}
