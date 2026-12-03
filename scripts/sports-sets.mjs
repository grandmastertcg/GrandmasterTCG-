const pages = [
  ["https://api.vendortools.net/games/football-cards-api", "Football"],
  ["https://api.vendortools.net/games/formula-1-cards-api", "Formula 1"],
  ["https://api.vendortools.net/games/wrestling-cards-api", "Wrestling"],
  ["https://api.vendortools.net/games/boxing-cards-api", "Boxing"],
  ["https://api.vendortools.net/games/golf-cards-api", "Golf"],
  ["https://api.vendortools.net/games/mma-cards-api", "UFC"],
  ["https://api.vendortools.net/games/tennis-cards-api", "Tennis"]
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

export async function sportsSets() {
  const catalog = {};
  for (const [url, game] of pages) {
    const response = await fetch(url, { headers: { "User-Agent": "GrandmasterTCG/1.0", Accept: "text/html" } });
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    const html = await response.text();
    const names = [...html.matchAll(/<td class="px-4 py-1\.5 text-foreground">([^<]+)<\/td>/g)].map((match) => decode(match[1]));
    const sets = [...new Set(names.filter((name) => name.length > 1 && name.length < 120 && !name.includes("?")))].sort((a, b) => a.localeCompare(b, "en"));
    if (!sets.length) throw new Error(`No sets found for ${game}`);
    catalog[game] = sets;
    console.log(game, sets.length);
  }
  return catalog;
}

const isDirectRun = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());
if (isDirectRun) {
  const fs = await import("node:fs");
  const catalogPath = new URL("../lib/set-catalog.json", import.meta.url);
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  Object.assign(catalog, await sportsSets());
  fs.writeFileSync(catalogPath, JSON.stringify(catalog));
}
