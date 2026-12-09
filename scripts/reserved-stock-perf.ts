import { spawn } from "child_process";
import { readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const psql = `${process.env.LOCALAPPDATA}\\gm-postgres\\pgsql\\bin\\psql.exe`;
const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const database = "gmphase14stock";

function run(dbName: string, args: string[]) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(psql, ["-h", "127.0.0.1", "-p", "5433", "-U", "postgres", "-d", dbName, "-v", "ON_ERROR_STOP=1", "-t", "-A", ...args], {
      env: { ...process.env, PGSSLMODE: "disable" }
    });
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

function file(sql: string) {
  const path = join(tmpdir(), `gm-stock-${Date.now()}-${Math.random().toString(16).slice(2)}.sql`);
  writeFileSync(path, sql);
  return path;
}

async function main() {
  await run("postgres", ["-c", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`]);
  await run("postgres", ["-c", `drop database if exists ${database}`]);
  await run("postgres", ["-c", `create database ${database}`]);
  const setup = file(`
    create table public.products (
      id uuid primary key default gen_random_uuid(),
      seller_id uuid,
      name text not null default 'Card',
      game text not null default 'Pokemon',
      set_name text,
      card_number text,
      rarity text,
      condition text not null default 'Near Mint (NM)',
      grader text,
      grade text,
      cert_number text,
      price_pence integer not null default 99,
      image_url text,
      back_image_url text,
      stock integer not null default 1,
      description text,
      seller_name text,
      seller_business boolean,
      language text default 'English',
      postage_size text,
      bundle_size integer,
      catalogue_id uuid,
      active boolean not null default true,
      paused boolean not null default false,
      created_at timestamptz not null default now()
    );
    create table public.catalogue_cards (
      id uuid primary key default gen_random_uuid(),
      slug text,
      name text,
      set_name text,
      card_number text,
      set_code text,
      rarity text,
      finish text,
      edition text,
      product_type text,
      language text,
      image_url text
    );
  `);
  await run(database, ["-f", setup]);
  await run(database, ["-f", `${root}/supabase/seller-tools.sql`]);
  await run(database, ["-f", `${root}/supabase/seller-tools-search.sql`]);
  await run(database, ["-f", `${root}/supabase/offers.sql`]);
  await run(database, ["-f", `${root}/supabase/market-available-stock.sql`]);
  const seller = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  await run(database, ["-c", `
    insert into public.products (id, seller_id, name, set_name, price_pence, stock)
    values ('11111111-1111-4111-8111-111111111111', '${seller}', 'Yanma', 'Destined Rivals', 99, 2);
    insert into public.listing_offer_settings (listing_id, seller_id, enabled, minimum_pence, auto_accept_pence, expiry_hours)
    values ('11111111-1111-4111-8111-111111111111', '${seller}', true, 50, 80, 48);
    insert into public.offers (id, listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn)
    values ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', '${seller}', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'accepted', 90, 99, now() + interval '1 day', 'none');
  `]);
  const shown = await run(database, ["-c", `select (public.market_search('{"q":"Yanma"}'::jsonb)->'groups'->0->>'stock')`]);
  if (shown !== "1") throw new Error(`Expected the reserved Yanma copy to leave one on sale, got ${shown}`);

  const results: { listings: number; storedMs: number; availableMs: number; searchMs: number }[] = [];
  let have = 1;
  for (const target of [1000, 10000, 100000]) {
    const add = target - have;
    await run(database, ["-c", `
      insert into public.products (seller_id, name, game, set_name, card_number, price_pence, stock, language)
      select '${seller}', 'Card ' || i, 'Pokemon', 'Destined Rivals', lpad((i % 200)::text, 3, '0'), 99, 1, 'English'
      from generate_series(${have}, ${have + add - 1}) as i
    `]);
    have = target;
    const stored = await run(database, ["-c", "explain (analyze, format text) select count(*) from public.products where active and stock > 0"]);
    const available = await run(database, ["-c", "explain (analyze, format text) select count(*) from public.products p left join public.market_hold_counts() h on h.listing_id = p.id where p.active and greatest(0, p.stock - coalesce(h.holds, 0)) > 0"]);
    const search = await run(database, ["-c", "explain (analyze, format text) select public.market_search('{\"page\":1,\"pageSize\":24}'::jsonb)"]);
    const ms = (text: string) => Number(text.match(/Execution Time: ([0-9.]+) ms/)?.[1] ?? "0");
    results.push({ listings: target, storedMs: ms(stored), availableMs: ms(available), searchMs: ms(search) });
  }
  console.log(JSON.stringify({ shown, results }));
  await run("postgres", ["-c", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`]);
  await run("postgres", ["-c", `drop database if exists ${database}`]);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
