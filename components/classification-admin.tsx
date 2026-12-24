"use client";

import { useEffect, useState } from "react";

type Conflict = {
  sellerId: string;
  kind: string;
  source: string;
  listingCount: number;
};

export function ClassificationAdmin({ token }: { token: string }) {
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    fetch("/api/admin/classification", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) {
        setMessage(body.error || "The classification review list could not be loaded.");
        return;
      }
      setConflicts(Array.isArray(body.conflicts) ? body.conflicts : []);
      setNote(typeof body.note === "string" ? body.note : "");
    }).catch(() => setMessage("The classification review list could not be loaded."));
  }, [token]);

  return (
    <section className="desk-table">
      <h2>Seller classification review</h2>
      <p>{note || "Conflicting seller records are listed here for review. They are not changed automatically."}</p>
      {message ? <p>{message}</p> : null}
      {conflicts.length === 0 ? <p>No conflicting seller records are waiting for review.</p> : conflicts.map((row) => (
        <article key={row.sellerId}>
          <div>
            <strong>Seller ID {row.sellerId}</strong>
            <span>Shop classification {row.kind}. Source {row.source}. Active listings {row.listingCount}.</span>
          </div>
        </article>
      ))}
    </section>
  );
}
