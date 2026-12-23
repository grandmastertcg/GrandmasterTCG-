"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";

type Notice = {
  headline: string;
  summary: string;
};

const fallback: Notice = {
  headline: "3.5% commission",
  summary: "3.5% of the card price, capped at £150. It is not added on top."
};

export function CommissionNotice({ kind }: { kind: "headline" | "summary" | "seller" }) {
  const [notice, setNotice] = useState(fallback);
  const [seller, setSeller] = useState("The shop keeps 3.5% of the cards in a basket, once, up to £150.");

  useEffect(() => {
    fetch("/api/commission", { cache: "no-store" }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) return;
      setNotice({
        headline: typeof body.headline === "string" ? body.headline : fallback.headline,
        summary: typeof body.summary === "string" ? body.summary : fallback.summary
      });
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (kind !== "seller") return;
    supabase.auth.getSession().then(async ({ data }) => {
      const token = data.session?.access_token;
      if (!token) return;
      const response = await fetch("/api/account/commission", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (!response.ok) return;
      const body = await response.json();
      if (typeof body.sentence === "string") setSeller(body.sentence);
    }).catch(() => undefined);
  }, [kind]);

  if (kind === "headline") return <strong>{notice.headline}</strong>;
  if (kind === "seller") return <>{seller}</>;
  return <>{notice.summary}</>;
}
