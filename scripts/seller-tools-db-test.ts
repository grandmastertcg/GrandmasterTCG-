import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new (options?: { extensions?: Record<string, unknown> }) => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function main() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create table public.products (
      id uuid primary key,
      name text not null,
      game text not null,
      set_name text,
      card_number text,
      condition text not null,
      price_pence integer not null,
      stock integer not null,
      active boolean not null default true,
      seller_id uuid,
      sku text,
      image_url text,
      back_image_url text,
      created_at timestamptz not null default now()
    );
    alter table public.products enable row level security;
    revoke all on table public.products from public, anon, authenticated;
    grant select, insert, update on table public.products to service_role;
    insert into public.products (id, name, game, condition, price_pence, stock, seller_id)
    values
      ('10000000-0000-4000-8000-000000000001', 'Pikachu', 'Pokémon', 'Near Mint (NM)', 99, 5, '20000000-0000-4000-8000-000000000001'),
      ('10000000-0000-4000-8000-000000000002', 'Removed', 'Pokémon', 'Near Mint (NM)', 50, 0, '20000000-0000-4000-8000-000000000001');
    update public.products set active = false where id = '10000000-0000-4000-8000-000000000002';
  `);
  await db.exec(readFileSync(`${root}/supabase/seller-tools.sql`, "utf8"));
  await db.exec(readFileSync(`${root}/supabase/permission-audit.sql`, "utf8"));

  await db.exec(`
    update public.products set paused = true where id = '10000000-0000-4000-8000-000000000001' and active = true;
  `);
  const paused = await db.query<{ price_pence: number; stock: number; paused: boolean }>("select price_pence, stock, paused from public.products where id = '10000000-0000-4000-8000-000000000001'");
  assert(paused.rows[0].paused && paused.rows[0].price_pence === 99 && paused.rows[0].stock === 5, "Pausing keeps the price and stock.");
  const resumed = await db.query<{ id: string }>(`
    update public.products set paused = false
    where id = '10000000-0000-4000-8000-000000000002' and active = true and paused = true
    returning id
  `);
  assert(resumed.rows.length === 0, "A removed listing is not resumed.");
  await db.exec(`
    insert into public.seller_profiles (seller_id, display_name, slug) values ('20000000-0000-4000-8000-000000000001', 'Test Shop', 'test-shop');
    update public.seller_profiles set vacation = true where seller_id = '20000000-0000-4000-8000-000000000001';
  `);
  const afterVacation = await db.query<{ paused: boolean; stock: number }>("select paused, stock from public.products where id = '10000000-0000-4000-8000-000000000001'");
  assert(afterVacation.rows[0].paused && afterVacation.rows[0].stock === 5, "Vacation mode does not change listing state.");
  const offered = await db.query<{ offered: boolean }>("select public.listing_offered(active, paused, seller_id) as offered from public.products where id = '10000000-0000-4000-8000-000000000001'");
  assert(offered.rows[0].offered === false, "A paused shop or listing is not for sale.");

  const stale = await db.query<{ id: string }>(`
    update public.products set price_pence = 120
    where id = '10000000-0000-4000-8000-000000000001' and price_pence = 80
    returning id
  `);
  assert(stale.rows.length === 0, "A stale price does not overwrite a newer price.");
  await db.exec("update public.products set stock = stock - 1 where id = '10000000-0000-4000-8000-000000000001' and stock = 5");
  const relative = await db.query<{ stock: number }>(`
    update public.products set stock = stock - 1
    where id = '10000000-0000-4000-8000-000000000001' and active = true and stock - 1 >= 1
    returning stock
  `);
  assert(relative.rows[0].stock === 3, "A stock decrease applies to the stock left after a sale.");
  const overwritten = await db.query<{ id: string }>(`
    update public.products set stock = 8
    where id = '10000000-0000-4000-8000-000000000001' and stock = 5
    returning id
  `);
  assert(overwritten.rows.length === 0, "An old stock total does not replace a sale.");

  await db.exec(`
    insert into public.products (id, name, game, condition, price_pence, stock, active, seller_id)
    select ('30000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Bulk', 'Pokémon', 'Near Mint (NM)', 100, 1, true, '20000000-0000-4000-8000-000000000001'
    from generate_series(1, 5000) as n;
  `);
  const started = Date.now();
  const counted = await db.query<{ count: number }>(`
    select count(*)::integer as count
    from public.products
    where seller_id = '20000000-0000-4000-8000-000000000001'
      and active = true
      and paused = false
      and stock > 0
      and name ilike '%Bulk%'
  `);
  const elapsed = Date.now() - started;
  assert(counted.rows[0].count === 5000, "The inventory filter counts the seller's own rows.");
  assert(elapsed < 2000, `Filtering 5,000 listings took ${elapsed}ms.`);
  console.log(`seller tools migration passed in ${elapsed}ms`);
  await db.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
