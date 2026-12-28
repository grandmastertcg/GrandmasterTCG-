"use client";

import { FormEvent, useEffect, useState } from "react";
import { SALE_GAMES, conditionsFor, languagesFor } from "@/lib/catalog";
import type { ListingTemplate } from "@/lib/listing-templates";

export function ListingTemplates({ token, game, onApply }: {
  token: string;
  game: string;
  onApply: (template: ListingTemplate) => void;
}) {
  const [templates, setTemplates] = useState<ListingTemplate[]>([]);
  const [ready, setReady] = useState(true);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("English");
  const [condition, setCondition] = useState("Near Mint (NM)");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState("");

  async function load() {
    const response = await fetch("/api/account/templates", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "Templates could not be loaded.");
      return;
    }
    setReady(body.ready !== false);
    setTemplates(body.templates ?? []);
    if (body.error) setMessage(body.error);
  }

  useEffect(() => {
    if (!token) return;
    void load();
  }, [token]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/account/templates", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...(editingId ? { id: editingId } : {}), name, game, language, condition, price, stock, notes })
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || (editingId ? "The template could not be updated." : "The template could not be saved."));
      return;
    }
    setName("");
    setNotes("");
    setEditingId("");
    setMessage(editingId ? "Template updated. Card identity was left unchanged." : "Template saved. It does not list a card and it does not fill missing catalogue facts.");
    await load();
  }

  function edit(template: ListingTemplate) {
    setEditingId(template.id);
    setName(template.name);
    setLanguage(template.language || "English");
    setCondition(template.condition || "Near Mint (NM)");
    setPrice(template.pricePence != null ? (template.pricePence / 100).toFixed(2) : "");
    setStock(template.stock != null ? String(template.stock) : "");
    setNotes(template.notes);
    setMessage(`Editing ${template.name}. Card identity is still not stored on a template.`);
  }

  async function remove(id: string) {
    const response = await fetch(`/api/account/templates?id=${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "The template could not be removed.");
      return;
    }
    await load();
  }

  return (
    <section className="account-panel" aria-labelledby="listing-templates-title">
      <h2 id="listing-templates-title">Listing templates</h2>
      <p>A template stores the selling defaults you reuse. It does not guess a card name, set, number, language, edition, finish, rarity or condition.</p>
      {message ? <p role="status">{message}</p> : null}
      {!ready ? <p>Listing templates need the local listing-templates migration before they can be saved.</p> : null}
      {templates.length === 0 ? <p>No templates saved yet.</p> : templates.map((template) => (
        <p key={template.id}>
          <button type="button" onClick={() => onApply(template)}>Use {template.name}</button>
          {" "}
          <button type="button" onClick={() => edit(template)}>Edit {template.name}</button>
          {" "}
          <button type="button" onClick={() => void remove(template.id)}>Remove {template.name}</button>
          <span> {template.game || "Any game"}{template.language ? ` · ${template.language}` : ""}{template.condition ? ` · ${template.condition}` : ""}{template.pricePence != null ? ` · £${(template.pricePence / 100).toFixed(2)}` : ""}</span>
        </p>
      ))}
      <form className="sell-form" onSubmit={(event) => void save(event)}>
        <label>Template name<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} /></label>
        <label>Language
          <select value={language} onChange={(event) => setLanguage(event.target.value)}>
            {(languagesFor(game).length ? languagesFor(game) : ["English"]).map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>Condition
          <select value={condition} onChange={(event) => setCondition(event.target.value)}>
            {conditionsFor(game).map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>Default price<input value={price} onChange={(event) => setPrice(event.target.value)} inputMode="decimal" /></label>
        <label>Default stock<input value={stock} onChange={(event) => setStock(event.target.value)} inputMode="numeric" /></label>
        <label>Notes<input value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} /></label>
        <button type="submit" disabled={!ready}>{editingId ? "Update template" : "Save template"}</button>
        {editingId ? <button type="button" onClick={() => { setEditingId(""); setName(""); setNotes(""); setMessage("Template edit cancelled."); }}>Cancel edit</button> : null}
      </form>
      <p className="inventory-note">Supported games stay {SALE_GAMES.join(", ")}. Sealed selling stays closed.</p>
    </section>
  );
}
