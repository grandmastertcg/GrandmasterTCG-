import { spawn } from "child_process";
import { readFileSync } from "fs";

const psql = `${process.env.LOCALAPPDATA}\\gm-postgres\\pgsql\\bin\\psql.exe`;
const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const database = "gmphase11concurrency";
const seller = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const buyer = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const other = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const probe = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const listing = "11111111-1111-4111-8111-111111111111";
const secondListing = "11111111-1111-4111-8111-111111111112";
const thirdListing = "11111111-1111-4111-8111-111111111113";
const first = "22222222-2222-4222-8222-222222222222";
const second = "33333333-3333-4333-8333-333333333333";
const third = "44444444-4444-4444-8444-444444444444";
const fourth = "55555555-5555-4555-8555-555555555555";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function run(dbName: string, sql: string, file = false) {
  const args = ["-h", "127.0.0.1", "-p", process.env.GM_PG_PORT || "5433", "-U", "postgres", "-d", dbName, "-v", "ON_ERROR_STOP=1", "-t", "-A"];
  args.push(file ? "-f" : "-c", sql);
  return new Promise<string>((resolve, reject) => {
    const child = spawn(psql, args, { env: { ...process.env, PGSSLMODE: "disable" } });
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
    create table public.products (
      id uuid primary key,
      seller_id uuid,
      name text not null default 'Card',
      price_pence integer not null,
      stock integer not null,
      active boolean not null default true,
      paused boolean not null default false
    );
  `);
  await run(database, `${root}/supabase/offers.sql`, true);
  await run(database, `
    insert into public.products (id, seller_id, price_pence, stock) values
      ('${listing}', '${seller}', 1000, 1),
      ('${secondListing}', '${seller}', 1000, 1),
      ('${thirdListing}', '${seller}', 1000, 1);
    insert into public.offers (id, listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn) values
      ('${first}', '${listing}', '${seller}', '${buyer}', 'pending', 900, 1000, now() + interval '2 days', 'seller'),
      ('${second}', '${listing}', '${seller}', '${other}', 'pending', 850, 1000, now() + interval '2 days', 'seller'),
      ('${third}', '${secondListing}', '${seller}', '${buyer}', 'pending', 700, 1000, now() + interval '2 days', 'seller'),
      ('${fourth}', '${thirdListing}', '${seller}', '${buyer}', 'pending', 700, 1000, now() + interval '2 days', 'seller');
  `);

  const [left, right] = await Promise.all([
    run(database, `select public.offer_try_accept('${first}', 24)`),
    run(database, `select public.offer_try_accept('${second}', 24)`)
  ]);
  const accepted = [left, right].filter((result) => result === "accepted").length;
  const blocked = [left, right].filter((result) => result === "stock").length;
  assert(accepted === 1 && blocked === 1, `Two simultaneous acceptances reserved ${accepted} copies and blocked ${blocked}.`);
  const stock = Number(await run(database, `select stock from public.products where id = '${listing}'`));
  const holds = Number(await run(database, `select public.offer_reserved_count('${listing}', null)`));
  assert(stock === 1 && holds === 1, "The simultaneous acceptances left one copy and one reservation.");

  const [acceptedOffer, sold] = await Promise.all([
    run(database, `select public.offer_try_accept('${third}', 24)`),
    run(database, `select public.take_listing_stock('${secondListing}', 1, null)`)
  ]);
  const offerWon = acceptedOffer === "accepted";
  const checkoutWon = sold === "t";
  assert(offerWon !== checkoutWon, "An acceptance and a normal checkout cannot both take the final copy.");
  const after = await run(database, `select stock::text || ':' || public.offer_reserved_count('${secondListing}', null)::text from public.products where id = '${secondListing}'`);
  if (offerWon) assert(after === "1:1", "The accepted offer kept the final copy reserved.");
  if (checkoutWon) assert(after === "0:0", "The normal checkout took the final copy before the offer was accepted.");

  await run(database, `select public.offer_try_accept('${fourth}', 24)`);
  const [payment, repeat] = await Promise.all([
    run(database, `select public.offer_begin_payment('${fourth}', '${buyer}')`),
    run(database, `select public.offer_begin_payment('${fourth}', '${buyer}')`)
  ]);
  const ready = [payment, repeat].filter((result) => result === "ready").length;
  const busy = [payment, repeat].filter((result) => result === "busy").length;
  assert(ready === 1 && busy === 1, "Two simultaneous checkouts cannot both open.");

  const [firstTry, secondTry] = await Promise.all([
    run(database, `select public.offer_place('${listing}', '${seller}', '${probe}', 100, 1000, now() + interval '1 day', true)`),
    run(database, `select public.offer_place('${listing}', '${seller}', '${probe}', 250, 1000, now() + interval '1 day', true)`)
  ]);
  const placed = [firstTry, secondTry].filter((result) => result.startsWith("placed:")).length;
  const cooled = [firstTry, secondTry].filter((result) => result === "blocked").length;
  assert(placed === 1 && cooled === 1, "Two simultaneous prices cannot both pass a private minimum.");

  await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`);
  await run("postgres", `drop database if exists ${database}`);
  console.log("Offer concurrency checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
