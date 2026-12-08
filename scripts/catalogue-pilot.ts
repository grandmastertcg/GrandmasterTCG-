import { createRequire } from "module";
import { identityKey } from "../lib/catalogue";
import { catalogueCardFields, isPocketSet, tcgdexJson, type TcgdexCard, type TcgdexSet } from "../lib/tcgdex";
import { canRetireMissingCards } from "../lib/catalogue-sync";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function loadPilot(code: "en" | "ja", setId: string) {
  const detail = await tcgdexJson<TcgdexSet>(`/sets/${encodeURIComponent(setId)}`, code);
  if (isPocketSet(detail)) throw new Error(`${code} ${setId} is a Pocket set.`);
  const listed = (detail.cards ?? []).slice(0, 8);
  if (listed.length < 8) throw new Error(`${code} ${setId} did not return a card list.`);
  const cards: TcgdexCard[] = [];
  for (const card of listed) cards.push(await tcgdexJson<TcgdexCard>(`/cards/${encodeURIComponent(card.id)}`, code));
  return { detail, cards };
}

async function main() {
const english = await loadPilot("en", "bog");
const japanese = await loadPilot("ja", "PMCG1");
const missingImageCard = await tcgdexJson<TcgdexCard>("/cards/PMCG3-001", "ja");
const englishRows = english.cards.flatMap((card) => catalogueCardFields(card, english.detail, "en"));
const japaneseRows = japanese.cards.flatMap((card) => catalogueCardFields(card, japanese.detail, "ja"));
assert(englishRows.length > 0 && japaneseRows.length > 0, `Both pilots must store card text. en ${english.detail.id} cards ${english.cards.length} rows ${englishRows.length}; ja ${japanese.detail.id} cards ${japanese.cards.length} rows ${japaneseRows.length}`);
assert(englishRows.every((row) => row.language === "English"), "The English pilot must stay English.");
assert(japaneseRows.every((row) => row.language === "Japanese"), "The Japanese pilot must stay Japanese.");
assert(englishRows.every((row) => !("pricing" in row)), "The pilot must not store a price.");
assert(new Set(englishRows.map((row) => row.source_id)).size === englishRows.length, "English printings must not share a provider id.");
assert(new Set(japaneseRows.map((row) => row.source_id)).size === japaneseRows.length, "Japanese printings must not share a provider id.");
const missingImage = missingImageCard.image ? [...english.cards, ...japanese.cards].find((card) => !card.image) ?? null : missingImageCard;
const imageRows = missingImage ? catalogueCardFields(missingImage, { id: missingImageCard.id.startsWith("PMCG") ? "PMCG3" : "bog", name: "Pilot" }, missingImageCard.image ? "en" : "ja") : [];
assert(Boolean(missingImage) && imageRows.every((row) => row.image_url === null), "A card with no picture must store no picture address.");

const database = new PGlite();
await database.exec(`
  create table public.catalogue_cards (
    id text primary key,
    game text not null,
    name text not null,
    set_name text not null,
    set_code text not null,
    card_number text not null,
    rarity text,
    finish text not null default '',
    edition text not null default '',
    product_type text not null,
    language text,
    image_url text,
    release_date date,
    slug text not null unique,
    identity_key text not null unique,
    source text,
    source_id text,
    variant text,
    retired_at timestamptz
  );
  create unique index catalogue_cards_source_id_idx on public.catalogue_cards (source_id);
  create index catalogue_cards_game_set_idx on public.catalogue_cards (game, set_name);
  create index catalogue_cards_game_language_idx on public.catalogue_cards (game, language, set_name);
`);

async function insertRows(rows: typeof englishRows, prefix: string) {
  for (const [index, row] of rows.entries()) {
    const key = identityKey(row);
    await database.query(
      `insert into public.catalogue_cards
        (id, game, name, set_name, set_code, card_number, rarity, finish, edition, product_type, language, image_url, release_date, slug, identity_key, source, source_id, variant)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       on conflict (source_id) do nothing`,
      [`${prefix}-${index}`, row.game, row.name, row.set_name, row.set_code, row.card_number, row.rarity, row.finish, row.edition, row.product_type, row.language, row.image_url, row.release_date, `${prefix}-${index}`, key, row.source, row.source_id, row.variant]
    );
  }
}

await insertRows(englishRows, "en");
await insertRows(japaneseRows, "ja");
const first = await database.query<{ count: string }>("select count(*)::text as count from public.catalogue_cards");
await insertRows(englishRows, "en-again");
await insertRows(japaneseRows, "ja-again");
const second = await database.query<{ count: string }>("select count(*)::text as count from public.catalogue_cards");
assert(first.rows[0].count === second.rows[0].count, "Importing the same cards again must not create duplicates.");
const languages = await database.query<{ language: string; count: string }>("select language, count(*)::text as count from public.catalogue_cards group by language order by language");
assert(languages.rows.map((row) => row.language).join(",") === "English,Japanese", "The pilot must keep the two languages apart.");

const sample = englishRows[0];
const copies = 2000;
for (let index = 0; index < copies; index += 1) {
  await database.query(
    `insert into public.catalogue_cards
      (id, game, name, set_name, set_code, card_number, rarity, finish, edition, product_type, language, image_url, release_date, slug, identity_key, source, source_id, variant)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [`copy-${index}`, sample.game, sample.name, sample.set_name, `${sample.set_code}`, String(index), sample.rarity, sample.finish, sample.edition, sample.product_type, sample.language, sample.image_url, sample.release_date, `copy-${index}`, `${identityKey(sample)}|copy-${index}`, sample.source, `tcgdex:en:copy:${index}:base`, sample.variant]
  );
}
const size = await database.query<{ bytes: string; rows: string }>(`
  select pg_total_relation_size('public.catalogue_cards')::text as bytes,
         (select count(*) from public.catalogue_cards)::text as rows
`);
const bytes = Number(size.rows[0].bytes);
const rows = Number(size.rows[0].rows);
const perPrinting = Math.ceil(bytes / rows);
const variantRatio = (englishRows.length + japaneseRows.length) / (english.cards.length + japanese.cards.length);
const fullCards = 165930;
const fullPrintings = Math.ceil(fullCards * variantRatio);
const fullBytes = fullPrintings * perPrinting;
console.log(JSON.stringify({
  englishSet: english.detail.id,
  englishCards: english.cards.length,
  englishPrintings: englishRows.length,
  japaneseSet: japanese.detail.id,
  japaneseCards: japanese.cards.length,
  japanesePrintings: japaneseRows.length,
  missingImage: missingImage ? missingImage.id : null,
  measuredRows: rows,
  measuredBytes: bytes,
  bytesPerPrinting: perPrinting,
  variantRatio: Number(variantRatio.toFixed(3)),
  fullCards,
  fullPrintings,
  fullBytes,
  incompleteRetire: canRetireMissingCards({ cards: english.detail.cards ?? [], cardCount: { total: (english.detail.cardCount?.total ?? 0) + 1 } }, false)
}, null, 2));
assert(canRetireMissingCards({ cards: [], cardCount: { total: english.cards.length } }, false) === false, "An empty provider response must not retire the pilot cards.");
await database.close();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
