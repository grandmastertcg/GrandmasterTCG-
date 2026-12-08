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

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const migration = readFileSync(`${root}/supabase/catalogue-sets-language.sql`, "utf8");
const rollback = readFileSync(`${root}/supabase/catalogue-sets-language-rollback.sql`, "utf8");
const audit = readFileSync(`${root}/supabase/permission-audit.sql`, "utf8");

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
  alter table public.catalogue_sets enable row level security;
  alter table public.catalogue_sync enable row level security;
  grant select, insert, update, delete on table public.catalogue_sets to service_role;
  grant select, insert, update, delete on table public.catalogue_sync to service_role;
`);
await database.exec(migration);
await database.exec(`
  insert into public.catalogue_sets (language, id, name) values ('ja', 'base1', '基本');
`);
const both = await database.query<{ language: string; id: string; next_index: number }>(
  "select language, id, next_index from public.catalogue_sets order by language"
);
assert(both.rows.length === 2, "English and Japanese base1 must both exist.");
assert(both.rows[0].language === "en" && both.rows[0].next_index === 40, "The English cursor must survive the migration.");
assert(both.rows[1].language === "ja" && both.rows[1].id === "base1", "A Japanese set may reuse the English set id.");
const languages = await database.query<{ code: string; paused: boolean; selected: boolean }>(
  "select code, paused, selected from public.catalogue_import_languages order by code"
);
assert(languages.rows.length === 12, "All twelve catalogue languages must be present.");
assert(languages.rows.every((row) => row.paused && !row.selected), "A new language must stay paused until an administrator selects it.");
await database.exec(audit);
const bytes = await database.query<{ bytes: string }>("select public.catalogue_database_bytes()::text as bytes");
assert(Number(bytes.rows[0].bytes) > 0, "The import must be able to read the real database size.");
const privileges = await database.query<{ anon: boolean; service: boolean }>(`
  select has_function_privilege('anon', 'public.catalogue_database_bytes()', 'EXECUTE') as anon,
         has_function_privilege('service_role', 'public.catalogue_database_bytes()', 'EXECUTE') as service
`);
assert(privileges.rows[0].anon === false && privileges.rows[0].service === true, "Only the server may read the database size.");
await database.exec(`
  update public.catalogue_sync
  set lock_token = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', locked_at = now() - interval '4 minutes'
  where id = 1;
  update public.catalogue_sync
  set lock_token = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', locked_at = now()
  where id = 1 and lock_token = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
`);
const stolen = await database.query<{ lock_token: string }>("select lock_token::text as lock_token from public.catalogue_sync where id = 1");
assert(stolen.rows[0].lock_token === "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "A second worker must replace an expired lock.");
const resumed = await database.query<{ id: number }>(`
  update public.catalogue_sync
  set locked_at = now()
  where id = 1 and lock_token = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  returning id
`);
assert(resumed.rows.length === 0, "The expired worker must not refresh the lock after it was taken.");
await database.exec("create table public.import_probe (id integer primary key)");
const write = await database.query<{ id: number }>(`
  with held as (
    update public.catalogue_sync
    set locked_at = now()
    where id = 1 and lock_token = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    returning id
  )
  insert into public.import_probe (id)
  select 1 from held
  returning id
`);
assert(write.rows.length === 0, "The expired worker must not write after another worker holds the lock.");
const probe = await database.query<{ count: string }>("select count(*)::text as count from public.import_probe");
assert(probe.rows[0].count === "0", "A refused lock renewal must leave the shop unchanged.");
await database.exec("drop table public.import_probe");

let refused = false;
try {
  await database.exec(rollback);
} catch (error) {
  refused = error instanceof Error && error.message.includes("non-English");
  await database.exec("rollback");
}
assert(refused, "Rollback must refuse while a Japanese set row exists.");
const stillThere = await database.query<{ count: string }>("select count(*)::text as count from public.catalogue_sets");
assert(stillThere.rows[0].count === "2", "A refused rollback must not delete set rows.");

await database.exec("delete from public.catalogue_sets where language = 'ja'");
await database.exec(rollback);
const restored = await database.query<{ id: string }>("select id from public.catalogue_sets");
assert(restored.rows.length === 1 && restored.rows[0].id === "base1", "Rollback keeps the English set row.");
const dropped = await database.query<{ exists: boolean }>("select to_regclass('public.catalogue_import_languages') is not null as exists");
assert(dropped.rows[0].exists === false, "Rollback removes the language progress table.");
await database.close();
console.log("catalogue-sets-language-db-test passed");
