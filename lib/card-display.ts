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
  for (const bit of bits) {
    const escaped = bit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    name = name.replace(new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, "ig"), " ");
  }
  name = name.replace(/\s+/g, " ").replace(/^[\s·,./-]+|[\s·,./-]+$/g, "").trim();
  return name || stored;
}
