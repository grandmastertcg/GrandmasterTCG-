import { createRequire } from "module";
import { identityKey } from "../lib/catalogue";
import { catalogueCardFields, tcgdexJson, type TcgdexCard } from "../lib/tcgdex";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function main() {
const charizard = await tcgdexJson<TcgdexCard>("/cards/base1-4", "en");
const rows = catalogueCardFields(charizard, { id: "base1", name: "Base", releaseDate: "1999-01-09" }, "en");
assert(rows.length >= 2, "Charizard must keep separate printings.");
assert(new Set(rows.map((row) => row.source_id)).size === rows.length, "Each Charizard printing needs its own provider id.");
assert(new Set(rows.map((row) => identityKey(row))).size === rows.length, "Each Charizard printing needs its own identity.");
assert(rows.every((row) => row.language === "English" && !("pricing" in row)), "The variant sample stays English and stores no price.");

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
const sample = rows[0];
for (let index = 0; index < 2000; index += 1) {
  await database.query(
    `insert into public.catalogue_cards
      (id, game, name, set_name, set_code, card_number, rarity, finish, edition, product_type, language, image_url, release_date, slug, identity_key, source, source_id, variant)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [`copy-${index}`, sample.game, sample.name, sample.set_name, sample.set_code, String(index), sample.rarity, sample.finish, sample.edition, sample.product_type, sample.language, sample.image_url, sample.release_date, `copy-${index}`, `${identityKey(sample)}|copy-${index}`, sample.source, `tcgdex:en:copy:${index}:${sample.variant}`, sample.variant]
  );
}
const before = await database.query<{ bytes: string }>("select pg_total_relation_size('public.catalogue_cards')::text as bytes");
let trigram = false;
try {
  await database.exec("create extension if not exists pg_trgm");
  await database.exec("create index catalogue_cards_market_trgm_idx on public.catalogue_cards using gin (name gin_trgm_ops)");
  trigram = true;
} catch {
  trigram = false;
}
const after = await database.query<{ bytes: string }>("select pg_total_relation_size('public.catalogue_cards')::text as bytes");
console.log(JSON.stringify({
  charizardPrintings: rows.length,
  finishes: rows.map((row) => row.finish),
  editions: rows.map((row) => row.edition),
  sourceIds: rows.map((row) => row.source_id),
  rows: 2000,
  bytesWithBtree: Number(before.rows[0].bytes),
  bytesWithTrigram: Number(after.rows[0].bytes),
  trigram
}));
await database.close();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
