"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import BulkCentre from "./bulk-centre";

export default function BulkPage() {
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

  if (!ready) return <main className="account bulk-page"><p className="scan-status" role="status">Checking your account...</p></main>;
  return <BulkCentre token={token} />;
}
