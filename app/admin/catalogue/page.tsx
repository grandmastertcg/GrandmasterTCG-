"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";

type RequestRow = { id: string; game: string; name: string; set_name: string; card_number: string; finish: string; edition: string; product_type: string; note: string | null };
type ReviewRow = { id: string; reason: string; products: { name: string; game: string; set_name: string | null; card_number: string | null } | { name: string; game: string; set_name: string | null; card_number: string | null }[] | null };
type TcgdexStatus = { ready: boolean; lastRun?: string | null; lastError?: string | null; setsDone?: number; setsTotal?: number; cards?: number };
type CatalogueCard = { id: string; game: string; name: string; set_name: string; card_number: string; rarity: string | null; finish: string; edition: string; language?: string | null; source_id: string | null };

export default function CatalogueAdminPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(true);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [report, setReport] = useState("");
  const [error, setError] = useState("");
  const [tcgdex, setTcgdex] = useState<TcgdexStatus>({ ready: true });
  const [importing, setImporting] = useState(false);
  const [cardQuery, setCardQuery] = useState("");
  const [catalogueCards, setCatalogueCards] = useState<CatalogueCard[]>([]);
  const [drafts, setDrafts] = useState<Record<string, CatalogueCard>>({});
  const [mergeTarget, setMergeTarget] = useState("");

  async function load(sessionToken: string) {
    const response = await fetch("/api/admin/catalogue", { headers: { Authorization: `Bearer ${sessionToken}` }, cache: "no-store" });
    const body = await response.json();
    if (response.status === 401) {
      router.replace("/login");
      return;
    }
    if (!response.ok) throw new Error(body.error || "The catalogue queue could not be loaded.");
    setReady(body.ready !== false);
    setRequests(Array.isArray(body.requests) ? body.requests : []);
    setReviews(Array.isArray(body.reviews) ? body.reviews : []);
    setTcgdex(body.tcgdex ?? { ready: false });
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const sessionToken = data.session?.access_token;
      if (!sessionToken) {
        router.replace("/login");
        return;
      }
      setToken(sessionToken);
      try {
        await load(sessionToken);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "The catalogue queue could not be loaded.");
      }
    });
  }, [router]);

  async function act(action: string, id?: string) {
    setError("");
    const response = await fetch("/api/admin/catalogue", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, id })
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "That could not be saved.");
      return;
    }
    if (action === "preview" || action === "apply") {
      setReport(        body.ready === false
        ? (body.message || "The catalogue tables are not in the database yet.")
        : `${action === "apply" ? "Linked" : "Would link"} ${body.exact} exact listings. ${body.review} need a look. ${body.linked ?? 0} were updated.`);
    }
    await load(token);
  }

  async function searchCards(sessionToken = token) {
    setError("");
    const response = await fetch(`/api/admin/catalogue?q=${encodeURIComponent(cardQuery)}`, { headers: { Authorization: `Bearer ${sessionToken}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "The catalogue could not be searched.");
    const cards = Array.isArray(body.catalogueCards) ? body.catalogueCards : [];
    setCatalogueCards(cards);
    setDrafts(Object.fromEntries(cards.map((card: CatalogueCard) => [card.id, card])));
  }

  async function saveCard(card: CatalogueCard) {
    const draft = drafts[card.id] ?? card;
    setError("");
    const response = await fetch("/api/admin/catalogue", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "edit", id: card.id, name: draft.name, set_name: draft.set_name, card_number: draft.card_number, rarity: draft.rarity ?? "", finish: draft.finish, edition: draft.edition, language: draft.language ?? "" })
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "That catalogue card could not be saved.");
      return;
    }
    setReport("Catalogue card saved. Seller prices, stock and photos were left as they are.");
  }

  async function mergeCard(fromId: string) {
    setError("");
    const response = await fetch("/api/admin/catalogue", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "merge", fromId, intoId: mergeTarget })
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Those cards could not be merged.");
      return;
    }
    setReport(`${body.moved ?? 0} listings now point at the selected card. Prices, stock and photos were left as they are.`);
    await searchCards();
  }

  async function importPokemon() {
    setImporting(true);
    setError("");
    try {
      for (let step = 0; step < 200; step += 1) {
        const response = await fetch("/api/admin/catalogue", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: "tcgdex" })
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "The Pokémon catalogue could not be imported.");
        if (body.ready === false) throw new Error("The Pokémon catalogue tables are not in the database yet.");
        setReport(body.done
          ? `English Pokémon sets are cached. ${body.setsDone ?? 0} sets.`
          : `${body.setsDone ?? 0} of ${body.setsTotal ?? 0} English sets cached.`);
        if (body.done) break;
        if (body.error && !body.imported) throw new Error(body.error);
      }
      await load(token);
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "The Pokémon catalogue could not be imported.");
    } finally {
      setImporting(false);
    }
  }

  function reviewName(review: ReviewRow) {
    const product = Array.isArray(review.products) ? review.products[0] : review.products;
    return product ? `${product.name} · ${product.set_name || "No set"} · ${product.card_number || "No number"}` : "Listing";
  }

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Catalogue</h1>
          <p>Approve a missing card, link an exact set and collector number, or cache the English Pokémon cards from TCGdex.</p>
          <p>Pokémon card data is from <a href="https://tcgdex.dev">TCGdex</a> under the MIT Licence. Copyright (c) 2021 TCGdex. GrandmasterTCG is not produced, endorsed, or affiliated with Nintendo, The Pokémon Company, or TCGdex.</p>
        </div>
        <div className="desk-actions">
          <a href="/admin">Transactions</a>
          <button type="button" onClick={importPokemon} disabled={importing}>{importing ? "Importing…" : "Import Pokémon cards"}</button>
          <button type="button" onClick={() => act("preview")}>Preview matches</button>
          <button type="button" onClick={() => act("apply")}>Link exact matches</button>
        </div>
      </header>
      {!ready && <p className="desk-empty">The catalogue tables are not in the database yet.</p>}
      {tcgdex.ready && <p className="desk-empty">{tcgdex.cards ?? 0} Pokémon printings cached. {tcgdex.setsDone ?? 0} of {tcgdex.setsTotal ?? 0} English sets finished.{tcgdex.lastError ? ` Last problem: ${tcgdex.lastError}` : ""}</p>}
      {report && <p className="desk-empty" role="status">{report}</p>}
      {error && <p className="desk-error" role="alert">{error}</p>}
      <section className="desk-table">
        <h2>Catalogue cards</h2>
        <form onSubmit={(event) => { event.preventDefault(); searchCards().catch((searchError) => setError(searchError instanceof Error ? searchError.message : "The catalogue could not be searched.")); }}>
          <label>Find a card<input value={cardQuery} onChange={(event) => setCardQuery(event.target.value)} placeholder="Name, set, number or provider id" /></label>
          <button type="submit">Search</button>
        </form>
        {catalogueCards.length === 0 ? <p className="desk-empty">Search for a catalogue card to edit or merge it.</p> : catalogueCards.map((card) => {
          const draft = drafts[card.id] ?? card;
          return (
            <article key={card.id}>
              <div>
                <input value={draft.name} onChange={(event) => setDrafts({ ...drafts, [card.id]: { ...draft, name: event.target.value } })} />
                <input value={draft.set_name} onChange={(event) => setDrafts({ ...drafts, [card.id]: { ...draft, set_name: event.target.value } })} />
                <input value={draft.card_number} onChange={(event) => setDrafts({ ...drafts, [card.id]: { ...draft, card_number: event.target.value } })} />
                <input value={draft.rarity ?? ""} onChange={(event) => setDrafts({ ...drafts, [card.id]: { ...draft, rarity: event.target.value } })} />
                <input value={draft.finish} onChange={(event) => setDrafts({ ...drafts, [card.id]: { ...draft, finish: event.target.value } })} />
                <input value={draft.edition} onChange={(event) => setDrafts({ ...drafts, [card.id]: { ...draft, edition: event.target.value } })} />
                <input value={draft.language ?? ""} placeholder="Language" onChange={(event) => setDrafts({ ...drafts, [card.id]: { ...draft, language: event.target.value } })} />
                <span>{card.source_id || "Added by the shop"}</span>
              </div>
              <div>
                <button type="button" onClick={() => saveCard(card)}>Save</button>
                <button type="button" onClick={() => setMergeTarget(card.id)}>{mergeTarget === card.id ? "Merge target" : "Use as merge target"}</button>
                {mergeTarget && mergeTarget !== card.id && <button type="button" onClick={() => mergeCard(card.id)}>Merge into target</button>}
              </div>
            </article>
          );
        })}
      </section>
      <section className="desk-table">
        <h2>Requests</h2>
        {requests.length === 0 ? <p className="desk-empty">No card requests waiting.</p> : requests.map((row) => (
          <article key={row.id}>
            <div>
              <strong>{row.name}</strong>
              <span>{row.game} · {row.set_name} · {row.card_number || "No number"} · {row.product_type}</span>
              <span>{[row.finish, row.edition, row.note].filter(Boolean).join(" · ")}</span>
            </div>
            <div>
              <button type="button" onClick={() => act("approve", row.id)}>Approve</button>
              <button type="button" onClick={() => act("reject", row.id)}>Reject</button>
            </div>
          </article>
        ))}
      </section>
      <section className="desk-table">
        <h2>Needs a look</h2>
        {reviews.length === 0 ? <p className="desk-empty">No uncertain listings.</p> : reviews.map((row) => (
          <article key={row.id}>
            <div>
              <strong>{reviewName(row)}</strong>
              <span>{row.reason}</span>
            </div>
            <button type="button" onClick={() => act("dismiss", row.id)}>Dismiss</button>
          </article>
        ))}
      </section>
    </main>
  );
}
