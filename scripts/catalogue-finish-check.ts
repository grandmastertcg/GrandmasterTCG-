import { readFileSync } from "fs";

type Suggestion = { suggestion?: { cardId?: string; name?: string; set_code?: string } };
const file = JSON.parse(readFileSync(new URL("./catalogue-review-suggestions.json", import.meta.url), "utf8")) as { suggestions: Suggestion[]; applied?: boolean };
const ids = [...new Set(file.suggestions.map((row) => row.suggestion?.cardId).filter((id): id is string => Boolean(id)))];

async function card(id: string) {
  const response = await fetch(`https://api.tcgdex.net/v2/en/cards/${id}`);
  if (!response.ok) throw new Error(`${id} returned ${response.status}`);
  return response.json() as Promise<{ id: string; name: string; variants?: Record<string, boolean> }>;
}

async function setCount(id: string) {
  const response = await fetch(`https://api.tcgdex.net/v2/en/sets/${id}`);
  if (!response.ok) throw new Error(`${id} returned ${response.status}`);
  const body = await response.json() as { cardCount?: { total?: number; official?: number } };
  return body.cardCount ?? {};
}

async function main() {
  if (file.applied) throw new Error("The suggestion file says it was applied.");
  const rows = [];
  for (const id of ids) rows.push(await card(id));
  const odd = rows.filter((row) => {
    const flags = row.variants ?? {};
    const keys = Object.entries(flags).filter(([, on]) => on).map(([key]) => key).sort();
    return keys.join(",") !== "normal,reverse";
  });
  const sv10 = await setCount("sv10");
  const me = await setCount("me02.5");
  console.log(JSON.stringify({
    checked: rows.length,
    onlyNormalAndReverse: odd.length === 0,
    otherFinishes: odd.map((row) => ({ id: row.id, name: row.name, variants: row.variants })),
    pilot: { sv10, "me02.5": me, cards: (sv10.total ?? 0) + (me.total ?? 0) },
    imported: false
  }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
