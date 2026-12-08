import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function main() {
  const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
  const sets = readFileSync(`${root}/supabase/catalogue-sets-language.sql`, "utf8");
  const migration = readFileSync(`${root}/supabase/catalogue-providers.sql`, "utf8");
  const rollback = readFileSync(`${root}/supabase/catalogue-providers-rollback.sql`, "utf8");
  const database = new PGlite();
  await database.exec(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
    end $$;
    create table public.catalogue_sets (
      id text primary key,
      name text not null,
      serie text not null default '',
      card_count integer not null default 0,
      release_date date,
      next_index integer not null default 0,
      skipped boolean not null default false,
      synced_at timestamptz,
      created_at timestamptz not null default now()
    );
    create table public.catalogue_sync (
      id integer primary key,
      last_run timestamptz,
      last_error text,
      constraint catalogue_sync_one check (id = 1)
    );
    insert into public.catalogue_sync (id) values (1);
    insert into public.catalogue_sets (id, name, card_count, next_index) values ('base1', 'Base', 102, 40);
    create table public.catalogue_cards (
      id uuid primary key,
      game text not null,
      name text not null,
      source text,
      source_id text
    );
  `);
  await database.exec(sets);
  await database.exec(migration);
  const pokemon = await database.query<{ provider: string; game: string; language: string; id: string; next_index: number }>(
    "select provider, game, language, id, next_index from public.catalogue_sets where provider = 'tcgdex'"
  );
  assert(pokemon.rows.length === 1 && pokemon.rows[0].game === "Pokémon" && pokemon.rows[0].language === "en" && pokemon.rows[0].next_index === 40, "The English Pokémon set must keep its cursor.");
  await database.exec(`
    insert into public.catalogue_sets (provider, game, language, id, name)
    values ('scryfall', 'Magic: The Gathering', 'en', 'base1', 'Limited Edition Alpha');
  `);
  const both = await database.query<{ provider: string; id: string }>(
    "select provider, id from public.catalogue_sets where language = 'en' and id = 'base1' order by provider"
  );
  assert(both.rows.length === 2 && both.rows[0].provider === "scryfall" && both.rows[1].provider === "tcgdex", "The same set id may exist for Magic and Pokémon.");
  const magic = await database.query<{ paused: boolean; selected: boolean }>(
    "select paused, selected from public.catalogue_import_languages where provider = 'scryfall'"
  );
  assert(magic.rows.length === 10 && magic.rows.every((row) => row.paused && !row.selected), "Magic languages start paused and unselected.");
  const pokemonLanguages = await database.query<{ code: string }>(
    "select code from public.catalogue_import_languages where provider = 'tcgdex'"
  );
  assert(pokemonLanguages.rows.length === 12, "The twelve Pokémon languages stay in place.");
  await database.exec(`
    insert into public.catalogue_cards (id, game, name, source, source_id)
    values ('10000000-0000-4000-8000-000000000001', 'Magic: The Gathering', 'Lightning Bolt', 'scryfall', 'scryfall:en:card:nonfoil');
  `);
  try {
    await database.exec(rollback);
    throw new Error("Rollback should refuse while a Scryfall card exists.");
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes("Refusing")) throw error;
    await database.exec("rollback");
  }
  await database.exec(`
    delete from public.catalogue_cards where source = 'scryfall';
    delete from public.catalogue_sets where provider = 'scryfall';
  `);
  await database.exec(rollback);
  const restored = await database.query<{ language: string; id: string; next_index: number }>(
    "select language, id, next_index from public.catalogue_sets"
  );
  assert(restored.rows.length === 1 && restored.rows[0].language === "en" && restored.rows[0].id === "base1" && restored.rows[0].next_index === 40, "Rollback must keep the Pokémon set.");
  const languages = await database.query<{ code: string }>("select code from public.catalogue_import_languages");
  assert(languages.rows.length === 12, "Rollback must leave only the Pokémon languages.");
  await database.close();
  console.log("catalogue provider migration passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
