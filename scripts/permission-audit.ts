import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new (options?: { extensions?: Record<string, unknown> }) => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const security = readFileSync(`${root}/supabase/security-grants.sql`, "utf8");
const audit = readFileSync(`${root}/supabase/permission-audit.sql`, "utf8");

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function main() {
  const { pgcrypto } = require("C:/Users/james/AppData/Local/Temp/gm-pglite/node_modules/@electric-sql/pglite/dist/contrib/pgcrypto.cjs") as { pgcrypto: unknown };
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create extension if not exists pgcrypto;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create table public.products (
      id uuid primary key,
      price_pence integer not null,
      stock integer not null,
      active boolean not null default true,
      business_address text
    );
    create table public.orders (id uuid primary key, status text not null);
    alter table public.products enable row level security;
    alter table public.orders enable row level security;
    grant select on public.products to anon, authenticated;
    grant select, insert on public.products to service_role;
    grant select, insert, update, delete on public.orders to service_role;
    grant truncate, references, trigger, maintain on public.products, public.orders to anon, authenticated, service_role;
    alter default privileges for role postgres in schema public
      grant truncate, references, trigger, maintain on tables to anon, authenticated, service_role;
  `);
  let blocked = false;
  try {
    await db.exec(audit);
  } catch (error) {
    blocked = error instanceof Error && /permission audit failed/i.test(error.message);
  }
  assert(blocked, "The audit accepts the privileges that were removed from production.");
  await db.exec(security);
  await db.exec(`
    create table public.future_shop (id uuid primary key, note text);
    alter table public.future_shop enable row level security;
    grant select, insert, update on public.future_shop to service_role;
  `);
  await db.exec(audit);
  const inherited = await db.query<{ anon_select: boolean; anon_truncate: boolean }>(`
    select has_table_privilege('anon', 'public.future_shop', 'SELECT') as anon_select,
           has_table_privilege('anon', 'public.future_shop', 'TRUNCATE') as anon_truncate
  `);
  assert(inherited.rows[0].anon_select === false && inherited.rows[0].anon_truncate === false, "A new shop table inherited a public privilege.");
  await db.exec("grant truncate on public.future_shop to anon");
  let regression = false;
  try {
    await db.exec(audit);
  } catch (error) {
    regression = error instanceof Error && /anon TRUNCATE/i.test(error.message);
    await db.exec("rollback");
  }
  assert(regression, "The audit did not report a new truncate grant.");
  await db.close();
  console.log("permission audit checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
