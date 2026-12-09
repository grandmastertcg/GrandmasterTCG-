import { createRequire } from "module";
import { identityKey, catalogueSlug } from "../lib/catalogue";
import { catalogueCardFields, catalogueInsertFields } from "../lib/tcgdex";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function quote(value: string | null) {
  if (value == null) return "null";
  return `'${value.replace(/'/g, "''")}'`;
}

const english = catalogueCardFields({
  id: "sv10-200",
  localId: "200",
  name: "Team Rocket's Murkrow",
  rarity: "Illustration rare",
  image: "https://assets.tcgdex.net/en/sv/sv10/200",
  variants: { normal: true, reverse: true, holo: true }
}, { id: "sv10", name: "Destined Rivals", releaseDate: "2025-05-30" }, "en");
const japanese = catalogueCardFields({
  id: "sv10-200",
  localId: "200",
  name: "ムクホーク",
  variants: { holo: true }
}, { id: "sv10", name: "Destined Rivals", releaseDate: "2025-05-30" }, "ja");

assert(english.length === 3, "Normal, reverse and holofoil stay three printings.");
assert(new Set(english.map((row) => row.finish)).size === 3, "The three finishes are different.");
assert(new Set(english.map((row) => row.source_id)).size === 3, "Each printing keeps its own source id.");
assert(japanese[0].language === "Japanese" && japanese[0].source_id.startsWith("tcgdex:ja:"), "The Japanese printing stays separate.");
assert(english.every((row) => !("variant" in catalogueInsertFields(row)) && !("price" in catalogueInsertFields(row))), "The isolated insert matches the live table.");

async function main() {
const database = new PGlite();
await database.exec(`
  create table public.catalogue_cards (
    id uuid primary key default gen_random_uuid(),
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
    source text,
    source_id text unique,
    slug text unique,
    identity_key text unique,
    retired_at timestamptz
  );
  create table public.catalogue_sets (
    id text not null,
    language text not null,
    card_count integer not null default 0,
    next_index integer not null default 0,
    synced_at timestamptz,
    primary key (language, id)
  );
`);

async function store(database: InstanceType<typeof PGlite>, printing: (typeof english)[number]) {
  const stored = catalogueInsertFields(printing);
  const key = identityKey(stored);
  const existing = await database.query<{ id: string }>(`select id from public.catalogue_cards where source_id = ${quote(stored.source_id)}`);
  if (existing.rows[0]) {
    await database.exec(`update public.catalogue_cards set name = ${quote(stored.name)}, finish = ${quote(stored.finish)}, language = ${quote(stored.language)} where source_id = ${quote(stored.source_id)}`);
    return;
  }
  const clash = await database.query<{ id: string }>(`select id from public.catalogue_cards where identity_key = ${quote(key)}`);
  if (clash.rows[0]) return;
  let slug = catalogueSlug(stored);
  const taken = await database.query<{ id: string }>(`select id from public.catalogue_cards where slug = ${quote(slug)}`);
  if (taken.rows[0]) slug = `${slug}-${printing.variant}`.slice(0, 160);
  await database.exec(`insert into public.catalogue_cards (game, name, set_name, set_code, card_number, rarity, finish, edition, product_type, language, image_url, release_date, source, source_id, slug, identity_key) values (${quote(stored.game)}, ${quote(stored.name)}, ${quote(stored.set_name)}, ${quote(stored.set_code)}, ${quote(stored.card_number)}, ${quote(stored.rarity)}, ${quote(stored.finish)}, ${quote(stored.edition)}, ${quote(stored.product_type)}, ${quote(stored.language)}, ${quote(stored.image_url)}, ${quote(stored.release_date)}, ${quote(stored.source)}, ${quote(stored.source_id)}, ${quote(slug)}, ${quote(key)})`);
}

for (const printing of [...english, ...japanese]) await store(database, printing);
for (const printing of english) await store(database, { ...printing, name: "Team Rocket's Murkrow" });
const rows = await database.query<{ finish: string; language: string; source_id: string }>("select finish, language, source_id from public.catalogue_cards order by source_id");
assert(rows.rows.length === 4, "A second import updates the same printings.");
assert(rows.rows.filter((row) => row.language === "English").length === 3, "English keeps three printings.");
assert(rows.rows.some((row) => row.language === "Japanese"), "Japanese was not folded into English.");
let duplicateBlocked = false;
try {
  await database.exec(`insert into public.catalogue_cards (game, name, set_name, set_code, card_number, finish, edition, product_type, language, source, source_id, slug, identity_key) values ('Pokémon', 'Copy', 'Destined Rivals', 'sv10', '200', 'Holofoil', '', 'single', 'English', 'tcgdex', ${quote(english[0].source_id)}, 'another-slug', 'another-key')`);
} catch (error) {
  duplicateBlocked = error instanceof Error && /source_id|duplicate|unique/i.test(error.message);
}
assert(duplicateBlocked, "A repeated source id is rejected.");
const after = await database.query<{ count: number }>("select count(*)::int as count from public.catalogue_cards");
assert(after.rows[0].count === 4, "The rejected duplicate did not add a row.");
await database.close();
console.log("Catalogue import repeat checks passed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
