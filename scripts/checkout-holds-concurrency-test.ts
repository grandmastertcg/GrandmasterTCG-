import { spawn } from "child_process";
import { readFileSync } from "fs";

const psql = `${process.env.LOCALAPPDATA}\\gm-postgres\\pgsql\\bin\\psql.exe`;
const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const database = "gmholdsiso";
const port = process.env.GM_PG_PORT || "54322";
const listing = "11111111-1111-4111-8111-111111111111";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function run(dbName: string, sql: string, file = false) {
  const args = ["-h", "127.0.0.1", "-p", port, "-U", "postgres", "-d", dbName, "-v", "ON_ERROR_STOP=1", "-t", "-A"];
  args.push(file ? "-f" : "-c", sql);
  return new Promise<string>((resolve, reject) => {
    const child = spawn(psql, args, { env: { ...process.env, PGSSLMODE: "disable", PGPASSWORD: "", PGOPTIONS: "" } });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => { out += String(chunk); });
    child.stderr.on("data", (chunk) => { err += String(chunk); });
    child.on("close", (code) => {
      if (code !== 0) reject(new Error(err.trim() || out.trim() || `psql exited ${code}`));
      else resolve(out.trim());
    });
  });
}

async function main() {
  await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`);
  await run("postgres", `drop database if exists ${database}`);
  await run("postgres", `create database ${database}`);
  await run(database, `
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
    end $$;
    create table public.products (
      id uuid primary key,
      stock integer not null,
      active boolean not null default true
    );
    create or replace function public.offer_reserved_count(p_listing uuid, p_except uuid)
    returns integer language sql immutable as $$ select 0 $$;
    insert into public.products (id, stock, active) values ('${listing}', 1, true);
  `);
  const migration = readFileSync(`${root}/supabase/checkout-stock-holds.sql`, "utf8")
    .replace(/references public.products\(id\)/g, "")
    .replace(/create or replace function public.market_available_stock[\s\S]*?\$\$;/m, "");
  await run(database, migration);

  const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  const item = JSON.stringify([{ listing_id: listing, quantity: 1 }]).replace(/'/g, "''");
  const [first, second] = await Promise.all([
    run(database, `select public.checkout_reserve_basket('cs_test_holdA', '${expires}', '${item}'::jsonb, null)`),
    run(database, `select public.checkout_reserve_basket('cs_test_holdB', '${expires}', '${item}'::jsonb, null)`)
  ]);
  const winners = [first, second].filter((value) => value === "t").length;
  assert(winners === 1, `Simultaneous checkout holds left ${winners} winners, not 1.`);
  assert(await run(database, `select stock::text from public.products where id = '${listing}'`) === "1", "A checkout hold does not deduct stored stock.");
  assert(await run(database, `select public.checkout_hold_count('${listing}', null)::text`) === "1", "One copy stays held.");

  const heldSession = first === "t" ? "cs_test_holdA" : "cs_test_holdB";
  const blockedSession = first === "t" ? "cs_test_holdB" : "cs_test_holdA";
  assert(await run(database, `select public.take_listing_stock('${listing}', 1, null, '${blockedSession}')`) === "f", "The losing checkout cannot take the held copy.");
  assert(await run(database, `select public.take_listing_stock('${listing}', 1, null, '${heldSession}')`) === "t", "The holding checkout can take its own copy.");
  assert(await run(database, `select stock::text from public.products where id = '${listing}'`) === "0", "Payment deducts the held copy once.");
  assert(await run(database, `select public.take_listing_stock('${listing}', 1, null, '${heldSession}')`) === "f", "A duplicate take cannot deduct the copy again.");

  await run(database, `update public.products set stock = 1 where id = '${listing}'`);
  await run(database, `delete from public.checkout_stock_holds`);
  assert(await run(database, `select public.checkout_reserve_basket('cs_test_late', '${expires}', '${item}'::jsonb, null)`) === "t", "A later checkout can reserve the restored copy.");
  await run(database, `select public.checkout_release_session('cs_test_late')`);
  assert(await run(database, `select public.checkout_hold_count('${listing}', null)::text`) === "0", "Releasing an abandoned checkout frees the copy.");
  assert(await run(database, `select public.checkout_reserve_basket('cs_test_other', '${expires}', '${item}'::jsonb, null)`) === "t", "Another buyer can reserve after the abandoned hold is released.");
  await run(database, `select public.checkout_release_session('cs_test_other')`);
  await run(database, `insert into public.checkout_stock_holds (session_id, listing_id, quantity, expires_at) values ('cs_test_expired', '${listing}', 1, now() - interval '1 minute')`);
  assert(await run(database, `select public.checkout_release_expired()::text`) === "1", "An expired hold is released.");
  assert(await run(database, `select public.take_listing_stock('${listing}', 1, null, 'cs_test_expired')`) === "t", "A late payment can still take the copy if it remains.");

  await run(database, `update public.products set stock = 1 where id = '${listing}'`);
  await run(database, `delete from public.checkout_stock_holds`);
  assert(await run(database, `select public.checkout_reserve_basket('cs_test_lateA', '${expires}', '${item}'::jsonb, null)`) === "t", "The first buyer can reserve the last copy.");
  await run(database, `select public.checkout_release_session('cs_test_lateA')`);
  assert(await run(database, `select public.checkout_reserve_basket('cs_test_lateB', '${expires}', '${item}'::jsonb, null)`) === "t", "A second buyer can reserve after the first hold is released.");
  assert(await run(database, `select public.take_listing_stock('${listing}', 1, null, 'cs_test_lateA')`) === "f", "A late payment cannot take a copy reserved by another buyer.");
  assert(await run(database, `select stock::text from public.products where id = '${listing}'`) === "1", "The reserved copy stays in stored stock.");
  assert(await run(database, `select public.take_listing_stock('${listing}', 1, null, 'cs_test_lateB')`) === "t", "The reserving buyer can still take that copy.");
  assert(await run(database, `select stock::text from public.products where id = '${listing}'`) === "0", "The reserving buyer deducts the copy once.");
  assert(await run(database, `select public.take_listing_stock('${listing}', 1, null, 'cs_test_lateA')`) === "f", "A late payment cannot take a copy already purchased by another buyer.");
  assert(await run(database, `select stock::text from public.products where id = '${listing}'`) === "0", "Purchased stock stays deducted after a refused late payment.");

  await run(database, `update public.products set stock = 1 where id = '${listing}'`);
  await run(database, `delete from public.checkout_stock_holds`);
  assert(await run(database, `select public.take_listing_stock(p_listing := '${listing}'::uuid, p_qty := 1, p_except_offer := null::uuid)`) === "t", "The existing three-argument stock take still works after the migration.");
  assert(await run(database, `select stock::text from public.products where id = '${listing}'`) === "0", "The three-argument stock take deducts the copy once.");

  await run(database, `update public.products set stock = 1 where id = '${listing}'`);
  await run(database, `delete from public.checkout_stock_holds`);
  assert(await run(database, `select public.checkout_reserve_basket('cs_test_compat', '${expires}', '${item}'::jsonb, null)`) === "t", "A checkout can reserve the last copy after the migration.");
  assert(await run(database, `select public.take_listing_stock(p_listing := '${listing}'::uuid, p_qty := 1, p_except_offer := null::uuid)`) === "f", "The existing three-argument stock take cannot take a copy reserved at checkout.");
  assert(await run(database, `select stock::text from public.products where id = '${listing}'`) === "1", "A reserved copy stays in stored stock when the three-argument take is refused.");

  await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`);
  await run("postgres", `drop database if exists ${database}`);
  console.log("checkout hold concurrency checks passed");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
