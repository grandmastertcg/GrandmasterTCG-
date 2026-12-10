"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { canonicalRarity, rarityChoices } from "@/lib/rarities";

type RequestRow = { id: string; game: string; name: string; set_name: string; card_number: string; finish: string; edition: string; product_type: string; note: string | null };
type ReviewRow = { id: string; reason: string; chosen_finish?: string | null; products: { name: string; game: string; set_name: string | null; card_number: string | null } | { name: string; game: string; set_name: string | null; card_number: string | null }[] | null };
type LanguageStatus = {
  code: string;
  language: string;
  paused: boolean;
  selected: boolean;
  availableSets: number;
  availableCards: number;
  importedCards: number;
  setsDone: number;
  setsTotal: number;
  lastSuccess: string | null;
  lastError: string | null;
};
type ImportSummary = { setsTotal: number; setsDone: number; setsRemaining: number; finishedCards: number; printings: number; remainingCards: number; estimateMinutes: number };
type TcgdexStatus = { ready: boolean; lastRun?: string | null; lastError?: string | null; paused?: boolean; busy?: boolean; ceiling?: number; databaseBytes?: number | null; summary?: ImportSummary; languages?: LanguageStatus[] };
type SetChoice = { id: string; name: string; card_count: number; next_index: number; selected: boolean; skipped: boolean; synced_at: string | null };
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
  const [scryfall, setScryfall] = useState<TcgdexStatus>({ ready: false });
  const [magicChosen, setMagicChosen] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [cardQuery, setCardQuery] = useState("");
  const [catalogueCards, setCatalogueCards] = useState<CatalogueCard[]>([]);
  const [drafts, setDrafts] = useState<Record<string, CatalogueCard>>({});
  const [mergeTarget, setMergeTarget] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [setCode, setSetCode] = useState("");
  const [setProvider, setSetProvider] = useState("tcgdex");
  const [sets, setSets] = useState<SetChoice[]>([]);
  const [pickedSets, setPickedSets] = useState<string[]>([]);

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
    const status = body.tcgdex ?? { ready: false };
    const magic = body.scryfall ?? { ready: false };
    setTcgdex(status);
    setScryfall(magic);
    if (Array.isArray(status.languages)) setChosen(status.languages.filter((item: LanguageStatus) => item.selected).map((item: LanguageStatus) => item.code));
    if (Array.isArray(magic.languages)) setMagicChosen(magic.languages.filter((item: LanguageStatus) => item.selected).map((item: LanguageStatus) => item.code));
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

  async function act(action: string, id?: string, finish?: string) {
    setError("");
    const response = await fetch("/api/admin/catalogue", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, id, finish })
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
        const language = body.language ? `${body.language}: ` : "";
        setReport(body.done
          ? `Selected Pokémon sets are cached. ${body.setsDone ?? 0} sets.`
          : `${language}${body.setsDone ?? 0} of ${body.setsTotal ?? 0} selected sets cached.`);
        if (body.error) throw new Error(body.error);
        if (body.done) break;
      }
      await load(token);
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "The Pokémon catalogue could not be imported.");
    } finally {
      setImporting(false);
    }
  }

  async function catalogueAction(action: string, extra: Record<string, unknown> = {}) {
    setError("");
    const response = await fetch("/api/admin/catalogue", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...extra })
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "That could not be saved.");
      return;
    }
    setReport(action === "tcgdex-pause" ? "Import paused. Progress was kept." : action === "tcgdex-resume" ? "Import can continue from the saved set." : "Catalogue selection saved. Nothing was imported yet.");
    await load(token);
  }

  async function showSets(provider: string, code: string) {
    setError("");
    const response = await fetch(`/api/admin/catalogue?sets=${encodeURIComponent(`${provider}:${code}`)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Those sets could not be loaded.");
      return;
    }
    const rows = Array.isArray(body.sets) ? body.sets as SetChoice[] : [];
    setSetProvider(provider);
    setSetCode(code);
    setSets(rows);
    setPickedSets(rows.filter((row) => row.selected).map((row) => row.id));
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
          <p>Approve a missing card, link an exact set and collector number, or import selected Pokémon languages and sets from TCGdex.</p>
          <p>Pokémon card text is from <a href="https://tcgdex.dev">TCGdex</a> under the MIT Licence. Copyright (c) 2021 TCGdex. That licence does not cover card artwork, and a hotlink is not permission to display it. Pictures stay hidden until artwork permission is confirmed. GrandmasterTCG is not produced, endorsed, or affiliated with Nintendo, The Pokémon Company, or TCGdex.</p>
          <p>Magic catalogue downloads are switched off. Scryfall’s API guidelines rely on the Wizards Fan Content Policy and do not confirm that a commission marketplace may store the card facts.</p>
        </div>
        <div className="desk-actions">
          <a href="/admin">Transactions</a>
          <button type="button" onClick={importPokemon} disabled={importing || tcgdex.busy}>{importing ? "Importing…" : "Import selected sets"}</button>
          <button type="button" onClick={() => catalogueAction("tcgdex-pause")}>Pause imports</button>
          <button type="button" onClick={() => act("preview")}>Preview matches</button>
          <button type="button" onClick={() => act("apply")}>Link exact matches</button>
        </div>
      </header>
      {!ready && <p className="desk-empty">The catalogue tables are not in the database yet.</p>}
      {tcgdex.ready && (
        <section className="desk-table">
          <h2>Pokémon languages</h2>
          <p className="desk-empty">{tcgdex.paused ? "All imports are paused. " : ""}{tcgdex.busy ? "An import is running. " : ""}{tcgdex.lastError ? `Last problem: ${tcgdex.lastError}` : "No failed request is stored."}{typeof tcgdex.databaseBytes === "number" ? ` Database ${Math.round(tcgdex.databaseBytes / (1024 * 1024))} MB of the 500 MB planning budget.` : " Database size has not been read."}{tcgdex.ceiling ? ` Shared ceiling ${tcgdex.ceiling.toLocaleString("en-GB")} printings for every game.` : ""}</p>
          {tcgdex.summary && (
            <p className="desk-empty">
              {tcgdex.summary.setsTotal.toLocaleString("en-GB")} selected sets, {tcgdex.summary.setsDone.toLocaleString("en-GB")} completed, {tcgdex.summary.setsRemaining.toLocaleString("en-GB")} remaining.
              {" "}Finished sets list {tcgdex.summary.finishedCards.toLocaleString("en-GB")} cards. The catalogue holds {tcgdex.summary.printings.toLocaleString("en-GB")} printings.
              {" "}{tcgdex.summary.remainingCards > 0 ? `About ${tcgdex.summary.remainingCards.toLocaleString("en-GB")} cards remain, estimated at ${tcgdex.summary.estimateMinutes.toLocaleString("en-GB")} minutes.` : "No selected cards remain."}
              {" "}A repeated source id updates the same row and keeps its id, address and source id. An edited or merged card is left unchanged. A clashing identity or a duplicate insert is skipped.
              {tcgdex.lastRun ? ` Last run ${new Date(tcgdex.lastRun).toLocaleString("en-GB")}.` : " No import run yet."}
            </p>
          )}
          {(tcgdex.languages ?? []).map((item) => (
            <article key={item.code}>
              <div>
                <label>
                  <input
                    type="checkbox"
                    checked={chosen.includes(item.code)}
                    onChange={(event) => setChosen(event.target.checked ? [...chosen, item.code] : chosen.filter((code) => code !== item.code))}
                  />
                  {item.language}
                </label>
                <span>{item.availableCards.toLocaleString("en-GB")} available · {item.importedCards.toLocaleString("en-GB")} imported · {item.availableSets.toLocaleString("en-GB")} sets</span>
                <span>{item.setsDone} of {item.setsTotal} selected sets finished{item.paused ? " · paused" : ""}</span>
                <span>{item.lastSuccess ? `Last success ${new Date(item.lastSuccess).toLocaleString("en-GB")}` : "No successful update yet"}{item.lastError ? ` · ${item.lastError}` : ""}</span>
              </div>
              <div>
                <button type="button" onClick={() => catalogueAction("tcgdex-refresh", { languages: [item.code] })}>Refresh counts</button>
                <button type="button" onClick={() => showSets("tcgdex", item.code)}>Choose sets</button>
                {item.paused ? <button type="button" onClick={() => catalogueAction("tcgdex-resume", { code: item.code })}>Resume</button> : <button type="button" onClick={() => catalogueAction("tcgdex-pause", { code: item.code })}>Pause</button>}
              </div>
            </article>
          ))}
          <button type="button" onClick={() => catalogueAction("tcgdex-select", { languages: chosen })}>Save language selection</button>
          {setCode && (
            <div>
              <h3>{setCode} sets</h3>
              {sets.length === 0 ? <p className="desk-empty">Refresh this language before choosing sets.</p> : sets.map((set) => (
                <label key={set.id}>
                  <input
                    type="checkbox"
                    checked={pickedSets.includes(set.id)}
                    onChange={(event) => setPickedSets(event.target.checked ? [...pickedSets, set.id] : pickedSets.filter((id) => id !== set.id))}
                  />
                  {set.name} · {set.card_count} cards{set.synced_at ? " · cached" : set.next_index ? ` · paused at card ${set.next_index}` : ""}
                </label>
              ))}
              <button type="button" onClick={() => catalogueAction(setProvider === "scryfall" ? "scryfall-select" : "tcgdex-select", { languages: (setProvider === "scryfall" ? magicChosen : chosen).includes(setCode) ? (setProvider === "scryfall" ? magicChosen : chosen) : [...(setProvider === "scryfall" ? magicChosen : chosen), setCode], sets: { code: setCode, ids: pickedSets } })}>Save set selection</button>
            </div>
          )}
        </section>
      )}
      {scryfall.ready && (
        <section className="desk-table">
          <h2>Magic: The Gathering</h2>
          <p className="desk-empty">Downloads are switched off. {(scryfall.languages ?? []).every((item) => item.paused && !item.selected) ? "Every language is paused and unselected. " : ""}{scryfall.lastError ? `Last problem: ${scryfall.lastError}` : "No import error."}</p>
          {(scryfall.languages ?? []).map((item) => (
            <article key={`scryfall-${item.code}`}>
              <div>
                <span>{item.language}</span>
                <span>{item.availableCards.toLocaleString("en-GB")} available · {item.importedCards.toLocaleString("en-GB")} imported · {item.availableSets.toLocaleString("en-GB")} sets</span>
                <span>{item.setsDone} of {item.setsTotal} selected sets finished{item.paused ? " · paused" : ""}{item.selected ? "" : " · not selected"}</span>
              </div>
            </article>
          ))}
        </section>
      )}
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
                <select aria-label={`Rarity for ${card.name}`} value={canonicalRarity(card.game, draft.rarity) ?? draft.rarity ?? ""} onChange={(event) => setDrafts({ ...drafts, [card.id]: { ...draft, rarity: event.target.value } })}>
                  <option value="">Choose a rarity</option>
                  {rarityChoices(card.game, card.rarity).map((item) => <option key={item}>{item}</option>)}
                </select>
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
            <div>
              <p>Not selected until you confirm it. Normal, Reverse Holo and Holofoil are different printings. These reviews are not Holofoil. Leave this as Not selected if you are not sure. Saving a finish does not approve, import or link the card.</p>
              <button type="button" onClick={() => act("record-finish", row.id, "normal")}>Normal</button>
              <button type="button" onClick={() => act("record-finish", row.id, "reverse")}>Reverse Holo</button>
              <span>{row.chosen_finish === "normal" ? "Saved as Normal. The review is still pending." : row.chosen_finish === "reverse" ? "Saved as Reverse Holo. The review is still pending." : "Not selected."}</span>
              <button type="button" onClick={() => act("dismiss", row.id)}>Dismiss</button>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
