const COLLECTOR_NUMBER = /\b([A-Za-z]{0,4}\d{1,4})\s*\/\s*([A-Za-z]{0,4}\d{1,4})\b/g;

export type CollectorNumber = { exact: string; display: string };

/** A collector number written in a title. One number only, so a date or a second fraction is left alone. */
export function soleCollectorNumber(name: string): CollectorNumber | null {
  const hits: CollectorNumber[] = [];
  for (const match of name.matchAll(COLLECTOR_NUMBER)) {
    const start = match.index ?? 0;
    const after = name.slice(start + match[0].length);
    if (/^\s*\/\s*\d{2,4}\b/.test(after)) continue;
    const before = name.slice(0, start);
    if (/\d\s*\/\s*$/.test(before)) continue;
    hits.push({ exact: match[0], display: `${match[1]}/${match[2]}` });
  }
  return hits.length === 1 ? hits[0] : null;
}

/** The stored number, or the one number written in the title. Nothing is saved back to the listing. */
export function shownCardNumber(product: { name?: string | null; card_number?: string | null }) {
  const stored = product.card_number?.replace(/\s+/g, " ").trim() ?? "";
  if (stored) return stored;
  return soleCollectorNumber(product.name ?? "")?.display ?? null;
}

/** Shown title only. The stored listing name is left unchanged. */
export function displayCardName(product: {
  name: string;
  set_name?: string | null;
  card_number?: string | null;
  rarity?: string | null;
  game?: string | null;
  condition?: string | null;
  language?: string | null;
  finish?: string | null;
  edition?: string | null;
}) {
  const stored = product.name.replace(/\s+/g, " ").trim();
  const storedNumber = product.card_number?.trim() ?? "";
  const embedded = storedNumber ? null : soleCollectorNumber(stored);
  const gameAlias = product.game === "Pokémon" ? "Pokemon" : product.game === "Magic: The Gathering" ? "Magic" : null;
  const bits = [
    product.card_number,
    product.set_name,
    product.rarity,
    product.condition,
    product.language,
    product.finish,
    product.edition,
    product.game,
    gameAlias,
    "Near Mint (NM)",
    "Lightly Played (LP)",
    "Moderately Played (MP)",
    "Heavily Played (HP)",
    "Damaged (DMG)",
    "Near Mint",
    "Lightly Played",
    "Moderately Played",
    "Heavily Played",
    "Damaged"
  ].filter((bit): bit is string => Boolean(bit && bit.trim().length > 1));
  bits.sort((a, b) => b.length - a.length);
  let name = stored;
  if (embedded) name = name.replace(embedded.exact, " ");
  for (const bit of bits) {
    const escaped = bit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    name = name.replace(new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, "ig"), " ");
  }
  name = name.replace(/\s+/g, " ").replace(/^[\s·,./-]+|[\s·,./-]+$/g, "").trim();
  return name || stored;
}
