import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new (options?: { extensions?: Record<string, unknown> }) => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const migration = readFileSync(`${root}/supabase/security-grants.sql`, "utf8");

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
      name text not null,
      price_pence integer not null,
      stock integer not null,
      active boolean not null default true,
      seller_id uuid,
      business_address text,
      business_contact text
    );
    create table public.orders (
      id uuid primary key,
      status text not null,
      total_pence integer not null
    );
    alter table public.products enable row level security;
    alter table public.orders enable row level security;
    create policy "public can view products" on public.products for select to anon, authenticated using (true);
    grant select on public.products to anon, authenticated;
    grant insert, select on public.products to service_role;
    grant truncate, references, trigger, maintain on public.products, public.orders to anon, authenticated, service_role;
    grant select, insert, update, delete on public.orders to service_role;
    insert into public.products (id, name, price_pence, stock, seller_id, business_address, business_contact)
    values ('10000000-0000-4000-8000-000000000001', 'Pikachu', 250, 2, '20000000-0000-4000-8000-000000000001', 'Private address', 'private@example.com');
    insert into public.orders (id, status, total_pence) values ('30000000-0000-4000-8000-000000000001', 'paid', 250);
  `);

  const before = await db.query<{ address: string; price_pence: number; stock: number }>("select business_address as address, price_pence, stock from public.products");
  await db.exec("set role anon");
  const exposed = await db.query<{ address: string }>("select business_address as address from public.products");
  assert(exposed.rows[0].address === "Private address", "The current public policy exposes the business address.");
  await db.exec("reset role");
  let truncateAllowed = true;
  try {
    await db.exec("begin; set role anon; truncate public.orders; rollback;");
  } catch (error) {
    truncateAllowed = false;
    await db.exec("rollback");
  }
  await db.exec("reset role");
  assert(truncateAllowed, "The reproduced production grants still allow a visitor to truncate orders.");

  await db.exec(migration);

  await db.exec("set role anon");
  let selectBlocked = false;
  try {
    await db.query("select business_address from public.products");
  } catch (error) {
    selectBlocked = error instanceof Error && /permission denied/i.test(error.message);
    await db.exec("rollback");
  }
  assert(selectBlocked, "A visitor can no longer read the business address.");
  let truncateAfter = false;
  try {
    await db.exec("truncate public.products");
  } catch (error) {
    truncateAfter = error instanceof Error && /permission denied/i.test(error.message);
    await db.exec("rollback");
  }
  assert(truncateAfter, "A visitor can no longer truncate products.");
  let updateBlocked = false;
  try {
    await db.exec("update public.products set price_pence = 1");
  } catch (error) {
    updateBlocked = error instanceof Error && /permission denied/i.test(error.message);
    await db.exec("rollback");
  }
  assert(updateBlocked, "A visitor cannot change another seller's price.");
  await db.exec("reset role");

  await db.exec("set role authenticated");
  let authTruncate = false;
  try {
    await db.exec("truncate public.orders");
  } catch (error) {
    authTruncate = error instanceof Error && /permission denied/i.test(error.message);
    await db.exec("rollback");
  }
  assert(authTruncate, "A signed-in visitor cannot truncate orders.");
  await db.exec("reset role");

  await db.exec("set role service_role");
  const price = await db.query<{ price_pence: number }>("select price_pence from public.products where id = '10000000-0000-4000-8000-000000000001'");
  assert(price.rows[0].price_pence === 250, "The server can still read the checkout price.");
  await db.exec("insert into public.products (id, name, price_pence, stock) values ('10000000-0000-4000-8000-000000000002', 'Raichu', 100, 1)");
  const first = await db.query<{ id: string | null }>("update public.products set stock = stock - 1 where id = '10000000-0000-4000-8000-000000000001' and stock = 2 returning id");
  const second = await db.query<{ id: string | null }>("update public.products set stock = stock - 1 where id = '10000000-0000-4000-8000-000000000001' and stock = 2 returning id");
  assert(first.rows.length === 1 && second.rows.length === 0, "Only one concurrent stock reduction succeeds.");
  await db.exec("update public.products set active = false, stock = 0 where id = '10000000-0000-4000-8000-000000000002'");
  let deleted = false;
  try {
    await db.exec("delete from public.products where id = '10000000-0000-4000-8000-000000000002'");
  } catch (error) {
    deleted = error instanceof Error && /permission denied/i.test(error.message);
    await db.exec("rollback");
  }
  assert(deleted, "The server deactivates a listing and does not receive DELETE.");
  await db.exec("reset role");

  const after = await db.query<{ address: string; price_pence: number; stock: number; active: boolean }>("select business_address as address, price_pence, stock, active from public.products order by name");
  assert(after.rows[0].address === before.rows[0].address && after.rows[0].price_pence === 250 && after.rows[0].stock === 1, "The security change kept the address and price and reduced stock once.");
  assert(after.rows[1].active === false && after.rows[1].stock === 0, "The removed listing stayed in the table with stock zero.");
  const orders = await db.query<{ rows: string }>("select count(*)::text as rows from public.orders");
  assert(orders.rows[0].rows === "1", "The order row stayed in place.");
  await db.close();
  console.log("security grant checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
