"use client";

import { useEffect, useState } from "react";
import { gbp } from "@/lib/catalog";
import { supabase } from "@/lib/supabase-browser";

const BASKET_KEY = "gmtcg-basket";

function readBasket() {
  try {
    const saved = JSON.parse(localStorage.getItem(BASKET_KEY) || "{}") as Record<string, unknown>;
    const next: Record<string, number> = {};
    for (const [id, qty] of Object.entries(saved)) {
      if (typeof qty === "number" && qty > 0 && qty < 100) next[id] = Math.floor(qty);
    }
    return next;
  } catch {
    return {};
  }
}

export function ListingPurchase({
  id,
  name,
  stock,
  forSale,
  saleNote,
  sellerId,
  postageLabel,
  postagePence,
  postageNoun = "card"
}: {
  id: string;
  name: string;
  stock: number;
  forSale: boolean;
  saleNote: string;
  sellerId: string | null;
  postageLabel: string;
  postagePence: number;
  postageNoun?: string;
}) {
  const [quantity, setQuantity] = useState(1);
  const [inBasket, setInBasket] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const own = Boolean(userId && sellerId && userId === sellerId);
  const cap = Math.max(0, Math.min(stock, 99));

  useEffect(() => {
    setInBasket(readBasket()[id] ?? 0);
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null)).catch(() => setUserId(null));
  }, [id]);

  function add() {
    if (!forSale || own || cap < 1) return;
    const basket = readBasket();
    const next = Math.min(cap, (basket[id] ?? 0) + quantity);
    basket[id] = next;
    localStorage.setItem(BASKET_KEY, JSON.stringify(basket));
    setInBasket(next);
    setNote(`${next} in your basket.`);
  }

  return (
    <div className="mk-buy">
      <p className={forSale ? (cap === 1 ? "mk-stock-low" : "mk-stock-ok") : "mk-stock-off"}>
        {forSale ? (cap === 1 ? "Only 1 in stock" : `${cap} available`) : saleNote || "This listing cannot be bought."}
      </p>
      {forSale ? <p className="mk-fine">Postage for this {postageNoun} on its own is {postageLabel}, {gbp(postagePence)}. It is charged once for this seller at checkout.</p> : <p className="mk-fine">Postage is shown so listings can be compared. Checkout stays closed until a separate approval.</p>}
      {forSale && own ? <p className="mk-yours">This is your listing. You cannot buy it.</p> : null}
      {forSale && !own ? (
        <div className="mk-buy-row">
          <label>
            Quantity
            <select value={String(Math.min(quantity, cap))} onChange={(event) => setQuantity(Number(event.target.value))} aria-label={`Quantity of ${name}`}>
              {Array.from({ length: cap }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <button type="button" className="mk-add mk-buy-btn" onClick={add}>Add to basket</button>
        </div>
      ) : null}
      {forSale && inBasket > 0 ? <p className="mk-fine">{inBasket} already in your basket. <a href="/?basket=open">Open basket</a></p> : null}
      {forSale && inBasket === 0 ? <p className="mk-fine"><a href="/?basket=open">Open basket</a></p> : null}
      <p className="mk-fine"><a href="/account/collection?tab=Wishlist">Save to your wishlist</a>. A wishlist entry is not added to the basket.</p>
      {note ? <p role="status">{note}</p> : null}
    </div>
  );
}
