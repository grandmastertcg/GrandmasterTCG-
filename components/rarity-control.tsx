"use client";

import { useMemo, useState } from "react";
import { canonicalRarity, preservedRarity, rarityChoices, rarityTone } from "@/lib/rarities";

export function RarityBadge({ game, rarity }: { game: string; rarity: string | null | undefined }) {
  const label = preservedRarity(rarity);
  if (!label) return null;
  return <span className={`rarity-badge rarity-${rarityTone(game, label)}`}>{label}</span>;
}

export function RaritySelect({ game, value, onChange, label = "Rarity" }: { game: string; value: string; onChange: (value: string) => void; label?: string }) {
  const [query, setQuery] = useState("");
  const options = rarityChoices(game, value);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? options.filter((item) => item.toLowerCase().includes(needle)) : options;
  }, [options, query]);
  const current = preservedRarity(value);
  const known = canonicalRarity(game, current);
  const selected = known && options.includes(known) ? known : current;
  const listed = selected && !shown.includes(selected) ? [selected, ...shown] : shown;

  return (
    <label className="rarity-select">
      {label}
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={current || "Search rarities"} aria-label={`${label} search`} />
      <select value={selected} onChange={(event) => { onChange(event.target.value); setQuery(""); }}>
        <option value="">Choose a rarity</option>
        {listed.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
      {current ? <RarityBadge game={game} rarity={current} /> : <small>Leave this blank when the rarity is not known. Other and Unknown are explicit choices.</small>}
    </label>
  );
}
