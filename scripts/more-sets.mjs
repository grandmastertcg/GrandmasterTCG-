const headers = { "User-Agent": "GrandmasterTCG/1.0", Accept: "text/html" };

const jobs = [
  ["akora-tcg", "Akora", ""],
  ["alpha-clash", "Alpha Clash", ""],
  ["battle-spirits-saga", "Battle Spirits Saga", ""],
  ["battle-spirits-japan", "Battle Spirits Saga", "Japanese"],
  ["cardfight-vanguard", "Cardfight!! Vanguard", ""],
  ["cardfight-vanguard-japan", "Cardfight!! Vanguard", "Japanese"],
  ["cyberpunk-tcg", "Cyberpunk TCG", ""],
  ["demon-slayer-kimetsu-no-yaiba", "Kayou Demon Slayer", ""],
  ["digimon-card-game", "Digimon", ""],
  ["digimon-card-game-japan", "Digimon", "Japanese"],
  ["dragon-ball-super-fusion-world", "Dragon Ball Super", ""],
  ["dragon-ball-super-fusion-world-japan", "Dragon Ball Super", "Japanese"],
  ["dragon-ball-super-masters", "Dragon Ball Super", ""],
  ["super-dragon-ball-heroes", "Dragon Ball Super", "Japanese"],
  ["elestrals", "Elestrals", ""],
  ["final-fantasy-tcg", "Final Fantasy", ""],
  ["flesh-and-blood", "Flesh and Blood", ""],
  ["force-of-will", "Force of Will", ""],
  ["future-card-buddyfight", "Future Card Buddyfight", ""],
  ["godzilla-card-game", "Godzilla", ""],
  ["grand-archive", "Grand Archive", ""],
  ["gundam", "Gundam", ""],
  ["hololive-official-card-game", "Hololive", ""],
  ["hololive-official-card-game-japan", "Hololive", "Japanese"],
  ["k-pop-demon-hunters", "KPop Demon Hunters", ""],
  ["lorcana", "Lorcana", ""],
  ["magic-the-gathering", "Magic: The Gathering", ""],
  ["my-little-pony-tcg", "My Little Pony Kayou", ""],
  ["naruto", "Naruto Kayou", ""],
  ["naruto-mythos", "Naruto Mythos", ""],
  ["one-piece", "One Piece", ""],
  ["one-piece-japan", "One Piece", "Japanese"],
  ["palworld-tcg", "Palworld", ""],
  ["riftbound", "Riftbound", ""],
  ["shadowverse-evolve", "Shadowverse", ""],
  ["shadowverse-evolve-japan", "Shadowverse", "Japanese"],
  ["sorcery-contested-realm", "Sorcery", ""],
  ["star-wars-unlimited", "Star Wars Unlimited", ""],
  ["union-arena", "Union Arena", ""],
  ["union-arena-japan", "Union Arena", "Japanese"],
  ["universus", "Universus", ""],
  ["universal-fighting-system", "Universus", ""],
  ["weiss-schwarz", "Weiss Schwarz", ""],
  ["weiss-schwarz-japan", "Weiss Schwarz", "Japanese"],
  ["wixoss", "WIXOSS", ""],
  ["world-of-warcraft-tcg", "World of Warcraft", ""],
  ["yu-gi-oh-japan", "Yu-Gi-Oh!", "Japanese"],
  ["yu-gi-oh-rush-duel", "Yu-Gi-Oh! Rush Duel", ""]
];

function decode(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pageUrls(slug) {
  if (slug.endsWith("-tcg")) return [`https://api.vendortools.net/games/${slug}-api`];
  return [`https://api.vendortools.net/games/${slug}-tcg-api`, `https://api.vendortools.net/games/${slug}-api`];
}

async function fetchNames(slug) {
  for (const url of pageUrls(slug)) {
    const response = await fetch(url, { headers });
    if (response.status === 404) continue;
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    const html = await response.text();
    const names = [...html.matchAll(/<td class="px-4 py-1\.5 text-foreground">([^<]+)<\/td>/g)].map((match) => decode(match[1]));
    if (names.length) return names;
  }
  console.log("missing", slug);
  return [];
}

function label(name, language) {
  if (!language || name.includes(` (${language})`)) return name;
  return `${name} (${language})`;
}

export async function extraSets() {
  const catalog = {};
  for (const [slug, game, language] of jobs) {
    const names = (await fetchNames(slug)).map((name) => label(name, language));
    catalog[game] = [...(catalog[game] ?? []), ...names];
    console.log(game, language || "English", names.length);
  }
  for (const [game, names] of Object.entries(catalog)) {
    catalog[game] = [...new Set(names.filter((name) => name.length > 1 && name.length < 120 && !name.includes("?")))].sort((a, b) => a.localeCompare(b, "en"));
  }
  return catalog;
}

const isDirectRun = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());
if (isDirectRun) {
  const fs = await import("node:fs");
  const catalogPath = new URL("../lib/set-catalog.json", import.meta.url);
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  const extra = await extraSets();
  for (const [game, sets] of Object.entries(extra)) {
    catalog[game] = [...new Set([...(catalog[game] ?? []), ...sets])].sort((a, b) => a.localeCompare(b, "en"));
    console.log("saved", game, catalog[game].length);
  }
  fs.writeFileSync(catalogPath, JSON.stringify(catalog));
}
