"use client";

import { FormEvent, useRef, useState } from "react";
import { SALE_GAMES, conditionsFor, languagesFor } from "@/lib/catalog";
import { authorisedScanImage, finishOptions, penceFromPounds } from "@/lib/card-scan";
import { RaritySelect } from "@/components/rarity-control";

type Match = {
  id: string;
  game: string;
  name: string;
  set_name: string;
  card_number: string;
  language: string;
  edition: string;
  finish: string;
  rarity?: string | null;
  imageUrl?: string | null;
};

const blank = {
  catalogueId: "",
  game: "Pokémon",
  name: "",
  setName: "",
  cardNumber: "",
  language: "",
  edition: "",
  finish: "",
  rarity: "",
  condition: "",
  graded: false,
  grader: "",
  grade: "",
  quantity: "1",
  purchasePrice: "",
  purchaseDate: "",
  notes: "",
  confirmed: false
};

export default function AddCardPanel({ token, onSaved }: { token: string; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState(blank);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const languages = languagesFor(form.game);
  const finishes = finishOptions(form.game);
  const picture = authorisedScanImage(matches.find((match) => match.id === form.catalogueId)?.imageUrl);

  async function searchCatalogue(event?: FormEvent) {
    event?.preventDefault();
    setMessage("");
    if (query.trim().length < 2) {
      setMatches([]);
      setMessage("Enter at least two characters to search the shop catalogue.");
      return;
    }
    setSearching(true);
    try {
      const response = await fetch(`/api/account/collection?view=catalogue&q=${encodeURIComponent(query.trim())}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The catalogue could not be searched.");
      setMatches(body.cards ?? []);
      if (!(body.cards ?? []).length) setMessage("No catalogue printing matched. You can type the card yourself.");
    } catch (error) {
      setMatches([]);
      setMessage(error instanceof Error ? error.message : "The catalogue could not be searched.");
    } finally {
      setSearching(false);
    }
  }

  function chooseMatch(match: Match) {
    setForm((current) => ({
      ...current,
      catalogueId: match.id,
      game: match.game || current.game,
      name: match.name,
      setName: match.set_name,
      cardNumber: match.card_number,
      language: match.language || "",
      edition: match.edition || "",
      finish: match.finish || "",
      rarity: match.rarity || "",
      confirmed: false
    }));
    setMatches([]);
    setMessage("Catalogue details were filled from the printing you chose. Confirm them before saving.");
  }

  async function addCard(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    if (!form.confirmed) {
      setMessage("Confirm the printing before saving it.");
      return;
    }
    if (!form.language) {
      setMessage("Choose a language. The collection does not guess one.");
      return;
    }
    if (!form.condition) {
      setMessage("Choose a condition. The collection does not assume Near Mint.");
      return;
    }
    if (form.graded && (!form.grader.trim() || !form.grade.trim())) {
      setMessage("Enter the grading company and the grade.");
      return;
    }
    const price = penceFromPounds(form.purchasePrice);
    if ("error" in price) {
      setMessage(price.error);
      return;
    }
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      const response = await fetch("/api/account/collection", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          catalogueId: form.catalogueId,
          game: form.game,
          name: form.name,
          setName: form.setName,
          cardNumber: form.cardNumber,
          language: form.language,
          edition: form.edition,
          finish: form.finish,
          rarity: form.rarity,
          condition: form.condition,
          graded: form.graded,
          grader: form.graded ? form.grader : "",
          grade: form.graded ? form.grade : "",
          quantity: Number(form.quantity),
          purchasePence: price.pence,
          purchaseDate: form.purchaseDate,
          notes: form.notes
        })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The card could not be saved.");
      setForm(blank);
      setQuery("");
      setMatches([]);
      setMessage("Added to your collection. It is not listed for sale.");
      await onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The card could not be saved.");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="account-panel collection-add">
      <h2>Add a card</h2>
      <p>Search the shop catalogue, or type a card the catalogue does not list. Finish, rarity, language and printing stay blank until you choose them. Adding a card does not list it for sale.</p>
      {message && <p className="collection-status" role="status">{message}</p>}
      <form className="collection-search" onSubmit={(event) => void searchCatalogue(event)}>
        <label>Catalogue search
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, set or collector number" autoComplete="off" />
        </label>
        <button type="submit" disabled={searching}>{searching ? "Searching…" : "Search catalogue"}</button>
      </form>
      {matches.length > 0 && <div className="collection-matches">
        {matches.map((match) => {
          const matchPicture = authorisedScanImage(match.imageUrl);
          return (
            <button type="button" key={match.id} className="collection-match" onClick={() => chooseMatch(match)}>
              {matchPicture ? <img src={matchPicture} alt="" width={52} height={72} /> : <span className="collection-photo is-small">No authorised photograph</span>}
              <span>
                <strong>{match.name}</strong>
                <small>{[match.set_name, match.card_number, match.language, match.finish || "Finish not recorded"].filter(Boolean).join(" · ")}</small>
              </span>
            </button>
          );
        })}
      </div>}
      <form className="collection-fields" onSubmit={(event) => void addCard(event)}>
        <div className="collection-confirm">
          <div className="collection-photo">
            {picture ? <img src={picture} alt="" width={120} height={168} /> : <span>No authorised photograph</span>}
          </div>
          <div>
            <h3>{form.name || "No card selected"}</h3>
            <p>{[form.game, form.setName, form.cardNumber, form.language].filter(Boolean).join(" · ") || "Choose a catalogue printing, or type the card."}</p>
            <p>{form.catalogueId ? "This printing is in the shop catalogue." : "This has not been linked to a shop catalogue printing."}</p>
          </div>
        </div>
        <label>Game
          <select value={form.game} onChange={(event) => setForm({ ...form, game: event.target.value, language: "", catalogueId: "", confirmed: false })}>
            {SALE_GAMES.map((game) => <option key={game}>{game}</option>)}
          </select>
        </label>
        <label>Card name
          <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value, catalogueId: "", confirmed: false })} required />
        </label>
        <label>Set
          <input value={form.setName} onChange={(event) => setForm({ ...form, setName: event.target.value, catalogueId: "", confirmed: false })} required />
        </label>
        <label>Collector number
          <input value={form.cardNumber} onChange={(event) => setForm({ ...form, cardNumber: event.target.value, catalogueId: "", confirmed: false })} />
        </label>
        <label>Language
          {languages.length > 0 ? (
            <select value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value, catalogueId: "", confirmed: false })} required>
              <option value="">Choose a language</option>
              {languages.map((language) => <option key={language}>{language}</option>)}
            </select>
          ) : (
            <input value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value, catalogueId: "", confirmed: false })} required />
          )}
        </label>
        <label>Edition
          <input value={form.edition} onChange={(event) => setForm({ ...form, edition: event.target.value, catalogueId: "", confirmed: false })} />
        </label>
        <label>Finish
          <select value={form.finish} onChange={(event) => setForm({ ...form, finish: event.target.value, confirmed: false })}>
            <option value="">Not selected</option>
            {finishes.map((finish) => <option key={finish.value} value={finish.value}>{finish.label}</option>)}
            {form.finish && !finishes.some((finish) => finish.value === form.finish) ? <option value={form.finish}>{form.finish}</option> : null}
          </select>
        </label>
        <RaritySelect game={form.game} value={form.rarity} onChange={(rarity) => setForm({ ...form, rarity })} />
        <label>Condition
          <select value={form.condition} onChange={(event) => setForm({ ...form, condition: event.target.value })} required>
            <option value="">Choose a condition</option>
            {conditionsFor(form.game).map((condition) => <option key={condition}>{condition}</option>)}
          </select>
        </label>
        <label>Quantity owned
          <input type="number" min={1} max={9999} value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} required />
        </label>
        <label className="collection-span">Purchase price
          <input inputMode="decimal" autoComplete="off" placeholder="£2.50" value={form.purchasePrice} onChange={(event) => setForm({ ...form, purchasePrice: event.target.value })} />
          <small>Enter pounds and pence, such as £2.50. Leave this blank if you do not want to record a price.</small>
        </label>
        <label>Purchase date
          <input type="date" value={form.purchaseDate} onChange={(event) => setForm({ ...form, purchaseDate: event.target.value })} />
        </label>
        <label className="collection-check">
          <input type="checkbox" checked={form.graded} onChange={(event) => setForm({ ...form, graded: event.target.checked, grader: event.target.checked ? form.grader : "", grade: event.target.checked ? form.grade : "" })} />
          Graded card
        </label>
        {form.graded ? <>
          <label>Grading company
            <input value={form.grader} onChange={(event) => setForm({ ...form, grader: event.target.value })} required />
          </label>
          <label>Grade
            <input value={form.grade} onChange={(event) => setForm({ ...form, grade: event.target.value })} required />
          </label>
        </> : null}
        <label className="collection-span">Notes
          <textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </label>
        <label className="collection-span collection-check">
          <input type="checkbox" checked={form.confirmed} onChange={(event) => setForm({ ...form, confirmed: event.target.checked })} />
          I confirm this printing, including its language, edition and finish.
        </label>
        <button type="submit" disabled={saving}>{saving ? "Adding to your collection…" : "Add to my collection"}</button>
      </form>
    </section>
  );
}
