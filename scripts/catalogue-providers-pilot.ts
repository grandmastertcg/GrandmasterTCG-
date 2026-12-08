import { createRequire } from "module";
import { scryfallFields, type ScryfallCard } from "../lib/scryfall";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function load(path: string) {
  const response = await fetch(`https://api.scryfall.com${path}`, {
    headers: {
      "User-Agent": "GrandmasterTCG/1.0 (https://grandmastertcg.co.uk)",
      Accept: "application/json"
    }
  });
  if (!response.ok) throw new Error(`Scryfall returned ${response.status} for ${path}`);
  return await response.json() as ScryfallCard & { prices?: unknown; image_uris?: unknown };
}

async function main() {
  const bolt = await load("/cards/named?exact=Lightning%20Bolt&set=lea");
  const delver = await load("/cards/named?exact=Delver%20of%20Secrets&set=isd");
  const japanese = await load("/cards/search?q=" + encodeURIComponent("!\"Lightning Bolt\" lang:ja game:paper") + "&unique=prints");
  const japaneseCard = (japanese as { data?: ScryfallCard[] }).data?.[0];
  if (!japaneseCard) throw new Error("No Japanese Lightning Bolt was returned.");
  await new Promise((resolve) => setTimeout(resolve, 150));
  const promoSearch = await load("/cards/search?q=" + encodeURIComponent("!\"Sol Ring\" is:promo game:paper lang:en") + "&unique=prints");
  const promo = (promoSearch as { data?: ScryfallCard[] }).data?.[0];
  if (!promo) throw new Error("No promotional Sol Ring was returned.");

  const boltRows = scryfallFields(bolt);
  const delverRows = scryfallFields(delver);
  const japaneseRows = scryfallFields(japaneseCard);
  const promoRows = scryfallFields(promo);
  assert(boltRows.length >= 1 && boltRows.every((row) => row.language === "English" && row.set_code === "lea" && row.image_url === null), "Limited Edition Lightning Bolt stays English and has no picture.");
  assert(new Set(boltRows.map((row) => row.source_id)).size === boltRows.length, "Each Lightning Bolt printing has its own id.");
  assert(delverRows.some((row) => row.name.includes("//")) && delverRows.every((row) => row.image_url === null), "Delver of Secrets keeps both faces and no picture.");
  assert(japaneseRows.length >= 1 && japaneseRows.every((row) => row.language === "Japanese" && row.game === "Magic: The Gathering"), "A Japanese Magic card stays Japanese.");
  assert(promoRows.some((row) => row.edition === "Promo"), "A promotional printing keeps the promo edition.");
  const stored = JSON.stringify([...boltRows, ...delverRows, ...japaneseRows, ...promoRows]);
  assert(!stored.includes("usd") && !stored.includes("scryfall.io") && !stored.includes("image_uris"), "The pilot did not store prices or picture addresses.");

  const database = new PGlite();
  await database.exec(`
    create table public.catalogue_cards (
      source_id text primary key,
      game text not null,
      name text not null,
      set_code text not null,
      card_number text not null,
      finish text not null,
      edition text not null,
      language text not null,
      image_url text
    );
  `);
  const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;
  const insert = async (row: (typeof boltRows)[number]) => {
    await database.exec(`insert into public.catalogue_cards (source_id, game, name, set_code, card_number, finish, edition, language, image_url) values (${quote(row.source_id)}, ${quote(row.game)}, ${quote(row.name)}, ${quote(row.set_code)}, ${quote(row.card_number)}, ${quote(row.finish)}, ${quote(row.edition)}, ${quote(row.language)}, null) on conflict (source_id) do nothing`);
  };
  for (const row of [...boltRows, ...delverRows]) await insert(row);
  const first = await database.query<{ count: string }>("select count(*)::text as count from public.catalogue_cards");
  for (const row of [...boltRows, ...delverRows]) await insert(row);
  const second = await database.query<{ count: string }>("select count(*)::text as count from public.catalogue_cards");
  assert(first.rows[0].count === second.rows[0].count && Number(first.rows[0].count) === boltRows.length + delverRows.length, "Importing the same Magic cards again does not create duplicates.");
  const games = await database.query<{ game: string }>("select distinct game from public.catalogue_cards");
  assert(games.rows.length === 1 && games.rows[0].game === "Magic: The Gathering", "The pilot rows stay on Magic.");
  await database.close();
  console.log(`magic pilot passed: ${boltRows.length} Lightning Bolt printings, ${delverRows.length} Delver printings, ${japaneseRows.length} Japanese, ${promoRows.length} promo`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
