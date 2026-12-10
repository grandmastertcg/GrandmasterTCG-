export const RARITY_OTHER = "Other";
export const RARITY_UNKNOWN = "Unknown";
export const RARITY_LIMIT = 8;

const FINISH_OR_PRINTING = new Set([
  "normal",
  "nonfoil",
  "non foil",
  "holo",
  "holofoil",
  "reverse holo",
  "reverse holofoil",
  "first edition",
  "1st edition",
  "unlimited",
  "alternate art",
  "alt art",
  "showcase",
  "hyperspace"
]);

const POKEMON = [
  "Common", "Uncommon", "Rare", "Rare Holo", "Double Rare", "Ultra Rare", "Illustration Rare", "Special Illustration Rare",
  "Hyper Rare", "Secret Rare", "Shiny Rare", "Shiny Ultra Rare", "Amazing Rare", "Radiant Rare", "ACE SPEC Rare", "Rare ACE",
  "Rare BREAK", "Rare Prime", "Rare Prism Star", "Rare Rainbow", "Rare Shiny", "Rare Shiny GX", "Rare Ultra", "Rare Holo EX",
  "Rare Holo GX", "Rare Holo V", "Rare Holo VMAX", "Rare Holo VSTAR", "Rare Holo LV.X", "Rare Holo Star", "LEGEND",
  "Classic Collection", "Mega Attack Rare", "Mega Hyper Rare"
] as const;

const MAGIC = ["Common", "Uncommon", "Rare", "Mythic Rare", "Special", "Timeshifted", "Masterpiece", "Bonus"] as const;

const YUGIOH = [
  "Common", "Rare", "Super Rare", "Ultra Rare", "Secret Rare", "Ultimate Rare", "Ghost Rare", "Starlight Rare",
  "Collector's Rare", "Platinum Secret Rare", "Prismatic Secret Rare", "Quarter Century Secret Rare", "Gold Rare",
  "Gold Secret Rare", "Premium Gold Rare", "Extra Secret Rare", "Short Print", "Super Short Print"
] as const;

const RUSH = ["Common", "Rare", "Super Rare", "Ultra Rare", "Gold Rush Rare", "Over Rush Rare", "Secret Rare"] as const;

const ONE_PIECE = ["Common", "Uncommon", "Rare", "Super Rare", "Secret Rare", "Leader", "Special", "Treasure Rare"] as const;

const LORCANA = ["Common", "Uncommon", "Rare", "Super Rare", "Legendary", "Epic", "Enchanted", "Iconic"] as const;

const DIGIMON = ["Common", "Uncommon", "Rare", "Super Rare", "Secret Rare"] as const;

const DRAGON_BALL = ["Common", "Uncommon", "Rare", "Super Rare", "Special Rare", "Secret Rare", "Leader", "Extra"] as const;

const FLESH_AND_BLOOD = ["Common", "Rare", "Super Rare", "Majestic", "Legendary", "Fabled", "Marvel"] as const;

const STAR_WARS = ["Common", "Uncommon", "Rare", "Legendary", "Special"] as const;

const RIFTBOUND = ["Common", "Uncommon", "Rare", "Epic"] as const;

const GUNDAM = ["Common", "Uncommon", "Rare", "Legend Rare", "Link Rare Common", "Link Rare Uncommon", "Link Rare Rare"] as const;

const WEISS = ["Common", "Uncommon", "Rare", "Double Rare", "Triple Rare", "Special Rare", "Special", "Super Special", "Secret Rare"] as const;

const UNION_ARENA = ["Common", "Uncommon", "Rare", "Super Rare"] as const;

const VANGUARD = ["Common", "Rare", "Double Rare", "Triple Rare", "Vanguard Rare", "Super Vanguard Rare", "Over Rare"] as const;

const BATTLE_SPIRITS = ["Common", "Uncommon", "Rare", "Master Rare", "X Rare"] as const;

const SHADOWVERSE = ["Bronze", "Silver", "Gold", "Legendary"] as const;

const SPORTS = ["Base", "Insert", "Short Print", "Super Short Print", "Numbered", "One of One"] as const;

const GAME_RARITIES: Record<string, readonly string[]> = {
  "Pokémon": POKEMON,
  "Magic: The Gathering": MAGIC,
  "Yu-Gi-Oh!": YUGIOH,
  "Yu-Gi-Oh! Rush Duel": RUSH,
  "One Piece": ONE_PIECE,
  Lorcana: LORCANA,
  Digimon: DIGIMON,
  "Dragon Ball Super": DRAGON_BALL,
  "Flesh and Blood": FLESH_AND_BLOOD,
  "Star Wars Unlimited": STAR_WARS,
  Riftbound: RIFTBOUND,
  Gundam: GUNDAM,
  "Weiss Schwarz": WEISS,
  "Union Arena": UNION_ARENA,
  "Cardfight!! Vanguard": VANGUARD,
  "Battle Spirits Saga": BATTLE_SPIRITS,
  Shadowverse: SHADOWVERSE
};

for (const game of ["Football", "American Football", "Basketball", "Baseball", "Ice Hockey", "Formula 1", "UFC", "Wrestling", "Boxing", "Cricket", "Rugby", "Golf", "Tennis", "Australian Football", "Motorsport", "Multi-Sport"]) GAME_RARITIES[game] = SPORTS;

const ALIASES: Record<string, string> = {
  "holo rare": "Rare Holo",
  "rare holo": "Rare Holo",
  "illustration rare": "Illustration Rare",
  "special illustration": "Special Illustration Rare",
  "special illustration rare": "Special Illustration Rare",
  "rare secret": "Secret Rare",
  "secret rare": "Secret Rare",
  "rare ultra": "Ultra Rare",
  "ultra rare": "Ultra Rare",
  "ace spec rare": "ACE SPEC Rare",
  "acespec rare": "ACE SPEC Rare",
  "mythic": "Mythic Rare",
  "mythic rare": "Mythic Rare",
  "collector rare": "Collector's Rare",
  "collectors rare": "Collector's Rare",
  "quarter century secret": "Quarter Century Secret Rare",
  "qcse": "Quarter Century Secret Rare",
  c: "Common",
  u: "Uncommon",
  uc: "Uncommon",
  r: "Rare",
  sr: "Super Rare",
  sec: "Secret Rare",
  scr: "Secret Rare",
  l: "Leader",
  sp: "Special",
  tr: "Treasure Rare",
  lr: "Legend Rare",
  lkc: "Link Rare Common",
  lku: "Link Rare Uncommon",
  lkr: "Link Rare Rare",
  rr: "Double Rare",
  rrr: "Triple Rare",
  ssp: "Super Special",
  vr: "Vanguard Rare",
  svr: "Super Vanguard Rare",
  or: "Over Rare",
  m: "Majestic",
  s: "Super Rare"
};

function fold(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function rarityOptions(game: string) {
  return [...(GAME_RARITIES[game] ?? []), RARITY_OTHER, RARITY_UNKNOWN];
}

export function preservedRarity(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** A known spelling becomes its official label. An empty or unrecognised value stays unset. */
export function canonicalRarity(game: string, value: string | null | undefined) {
  const original = preservedRarity(value);
  if (!original) return null;
  const key = fold(original);
  if (!key || FINISH_OR_PRINTING.has(key)) return null;
  const options = GAME_RARITIES[game] ?? [];
  const official = options.find((item) => fold(item) === key);
  if (official) return official;
  if (key === fold(RARITY_OTHER)) return RARITY_OTHER;
  if (key === fold(RARITY_UNKNOWN) || key === "unspecified") return RARITY_UNKNOWN;
  const alias = ALIASES[key];
  if (!alias) return null;
  if (options.includes(alias) || alias === RARITY_OTHER || alias === RARITY_UNKNOWN) return alias;
  return null;
}

export function rarityChoices(game: string, current: string | null | undefined) {
  const options = rarityOptions(game);
  const original = preservedRarity(current);
  if (!original || options.some((item) => item === original) || canonicalRarity(game, original)) return options;
  return [original, ...options];
}

export function rarityMatches(game: string, stored: string | null | undefined, selected: string) {
  const wanted = canonicalRarity(game, selected) ?? preservedRarity(selected);
  if (!wanted) return false;
  const original = preservedRarity(stored);
  if (wanted === RARITY_UNKNOWN) return !original || fold(original) === "unknown" || fold(original) === "unspecified";
  if (!original) return false;
  if (fold(original) === fold(wanted)) return true;
  return canonicalRarity(game, original) === wanted;
}

export function raritySearchTokens(game: string, selected: string[]) {
  const tokens = new Set<string>();
  const games = game && game !== "All games" ? [game] : Object.keys(GAME_RARITIES);
  for (const item of selected.slice(0, RARITY_LIMIT)) {
    const label = preservedRarity(item);
    if (!label) continue;
    tokens.add(label.toLowerCase());
    for (const name of games) {
      const canonical = canonicalRarity(name, label);
      if (!canonical) continue;
      tokens.add(canonical.toLowerCase());
      for (const alias of Object.keys(ALIASES)) {
        if (canonicalRarity(name, alias) === canonical) tokens.add(alias);
      }
      if (canonical === RARITY_UNKNOWN) tokens.add("unspecified");
    }
  }
  return [...tokens].slice(0, 40);
}

export function rarityQueryValue(game: string, rarity: string) {
  const selected = rarity === "Any rarity" ? [] : rarity.split("|").map((item) => item.trim()).filter(Boolean);
  if (!selected.length) return null;
  return raritySearchTokens(game, selected).join("|");
}

export function rarityTone(game: string, value: string | null | undefined) {
  const label = (canonicalRarity(game, value) ?? preservedRarity(value)).toLowerCase();
  if (!label || label === "other" || label === "unknown" || label === "unspecified") return "other";
  if (label.includes("uncommon")) return "uncommon";
  if (label === "common" || label.endsWith(" common")) return "common";
  if (/special illustration|hyper|secret|starlight|ghost|collector|quarter century|treasure|legendary|mythic|epic|iconic|enchanted|fabled|marvel|legend rare|mega hyper/.test(label)) return "mythic";
  if (/ultra|super|double|triple|illustration|shiny|radiant|amazing|ace spec|masterpiece|majestic|gold|silver|bronze/.test(label)) return "special";
  return "rare";
}
