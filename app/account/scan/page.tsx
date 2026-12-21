"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";

const Scanner = dynamic(() => import("./scanner"), { ssr: false, loading: () => <main className="account scan-page"><p className="scan-status" role="status">Loading the scanner…</p></main> });

export default function ScanPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setToken(data.session.access_token);
      setReady(true);
    });
  }, [router]);

  if (!ready) return <main className="account scan-page"><p className="scan-status" role="status">Checking your account...</p></main>;
  return <Scanner token={token} />;
}
