"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { gbp } from "@/lib/catalog";
import type { PublicSealed } from "@/lib/sealed-store";

type Filters = { q: string; game: string; kind: string; language: string; sort: string };

export function SealedMarket({ filters, products, games, kinds }: { filters: Filters; products: PublicSealed[]; games: string[]; kinds: { id: string; label: string }[] }) {
  const router = useRouter();
  const [form, setForm] = useState(filters);
  const languages = [...new Set(products.map((product) => product.language))].sort();

  function apply(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (form.q) params.set("q", form.q);
    if (form.game) params.set("game", form.game);
    if (form.kind) params.set("kind", form.kind);
    if (form.language) params.set("language", form.language);
    if (form.sort && form.sort !== "name") params.set("sort", form.sort);
    router.push(params.size ? `/sealed?${params}` : "/sealed");
  }

  return (
    <>
      <form className="sealed-filters" onSubmit={apply}>
        <label>Search<input value={form.q} onChange={(event) => setForm({ ...form, q: event.target.value })} placeholder="Name, set or manufacturer" /></label>
        <label>Game
          <select value={form.game} onChange={(event) => setForm({ ...form, game: event.target.value })}>
            <option value="">All games</option>
            {games.map((game) => <option key={game} value={game}>{game}</option>)}
          </select>
        </label>
        <label>Product type
          <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
            <option value="">All types</option>
            {kinds.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
          </select>
        </label>
        <label>Language
          <select value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value })}>
            <option value="">Any language</option>
            {languages.map((language) => <option key={language} value={language}>{language}</option>)}
          </select>
        </label>
        <label>Sort
          <select value={form.sort} onChange={(event) => setForm({ ...form, sort: event.target.value })}>
            <option value="name">Name</option>
            <option value="price-asc">Lowest price</option>
            <option value="price-desc">Highest price</option>
            <option value="newest">Recently updated</option>
          </select>
        </label>
        <button type="submit">Apply</button>
      </form>
      {products.length === 0 ? <p>No approved sealed products match these filters.</p> : (
        <ul className="sealed-grid">
          {products.map((product) => {
            const low = product.offers[0];
            return (
              <li key={product.id}>
                <a className="sealed-card" href={`/sealed/${product.slug}`}>
                  <strong>{product.name}</strong>
                  <span>{product.game} · {product.setName}</span>
                  <span>{product.kindLabel} · {product.language}{product.edition ? ` · ${product.edition}` : ""}</span>
                  <span>{product.offers.length === 0 ? "No seller listing is shown while sealed sales stay closed" : product.offers.length === 1 ? `1 seller record from ${gbp(low.pricePence)}` : `${product.offers.length} seller records from ${gbp(low.pricePence)}`}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
