"use client";

import { FormEvent, useEffect, useState } from "react";
import { penceFromPounds } from "@/lib/card-scan";
import { supabase } from "@/lib/supabase-browser";

export function WishlistSave({
  catalogueId,
  game,
  name,
  setName,
  cardNumber,
  language,
  edition,
  finish,
  rarity,
  condition
}: {
  catalogueId: string | null;
  game: string;
  name: string;
  setName: string;
  cardNumber: string;
  language: string;
  edition: string;
  finish: string;
  rarity: string;
  condition: string;
}) {
  const [token, setToken] = useState("");
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const recorded = Boolean(catalogueId || (game && name && setName && cardNumber && language && edition && finish));

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? "")).catch(() => setToken(""));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!token) {
      setNote("Sign in to save this printing to your wishlist.");
      return;
    }
    if (!recorded) {
      setNote("This printing is not fully recorded, so it was not saved. The shop does not guess a missing finish, edition or language.");
      return;
    }
    const parsed = penceFromPounds(target);
    if ("error" in parsed) {
      setNote(parsed.error);
      return;
    }
    const response = await fetch("/api/account/collection", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "wishlist",
        catalogueId,
        game,
        name,
        setName,
        cardNumber,
        language,
        edition,
        finish,
        rarity,
        condition,
        quantity: 1,
        targetPence: parsed.pence
      })
    });
    const body = await response.json().catch(() => ({}));
    setNote(response.ok ? "Saved to your wishlist. It is not in the basket." : body.error || "The wishlist card could not be saved.");
  }

  return (
    <form className="mk-wish" onSubmit={save}>
      <label>
        Target price in pounds
        <input inputMode="decimal" value={target} placeholder="Optional, such as 2.50" onChange={(event) => setTarget(event.target.value)} />
      </label>
      <button type="submit">Save this printing to your wishlist</button>
      <p className="mk-fine">A wishlist entry is not added to the basket. Notifications stay in the account. Collection email is not sent.</p>
      {note ? <p role="status">{note}</p> : null}
    </form>
  );
}
