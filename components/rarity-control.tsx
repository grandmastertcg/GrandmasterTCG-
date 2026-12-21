"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { canonicalRarity, preservedRarity, rarityChoices, rarityTone } from "@/lib/rarities";

export function RarityBadge({ game, rarity }: { game: string; rarity: string | null | undefined }) {
  const label = preservedRarity(rarity);
  if (!label) return null;
  return <span className={`rarity-badge rarity-${rarityTone(game, label)}`}>{label}</span>;
}

export function RaritySelect({ game, value, onChange, label = "Rarity", variant = "split" }: { game: string; value: string; onChange: (value: string) => void; label?: string; variant?: "split" | "combo" }) {
  if (variant === "combo") return <RarityCombo game={game} value={value} onChange={onChange} label={label} />;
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

function RarityCombo({ game, value, onChange, label }: { game: string; value: string; onChange: (value: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const options = rarityChoices(game, value);
  const current = preservedRarity(value);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const found = needle ? options.filter((item) => item.toLowerCase().includes(needle)) : options;
    return ["", ...found];
  }, [options, query]);
  const listId = "scan-rarity-list";

  function choose(next: string) {
    onChange(next);
    setQuery("");
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => {
        const step = event.key === "ArrowDown" ? 1 : -1;
        return (index + step + shown.length) % shown.length;
      });
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      choose(shown[active] ?? "");
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="rarity-combo">
      <label>
        {label}
        <input
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={open ? query : current}
          placeholder="Choose a rarity"
          onFocus={() => { setOpen(true); setQuery(""); setActive(0); }}
          onBlur={() => setOpen(false)}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); setActive(0); }}
          onKeyDown={onKeyDown}
        />
      </label>
      {open ? (
        <ul id={listId} role="listbox" aria-label={label}>
          {shown.map((item, index) => (
            <li key={item || "blank"} role="option" aria-selected={item === current}>
              <button
                type="button"
                className={index === active ? "is-active" : ""}
                onMouseDown={(event) => { event.preventDefault(); choose(item); }}
              >
                {item || "Choose a rarity"}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <small>Leave this blank when the rarity is not known.</small>
    </div>
  );
}
