import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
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
      seller_id uuid,
      stock integer not null,
      active boolean not null default true
    );
    create table public.order_items (
      id uuid primary key,
      order_id uuid,
      product_id uuid,
      product_name text not null,
      quantity integer not null,
      unit_price_pence integer not null
    );
    alter table public.order_items enable row level security;
    revoke all on table public.order_items from public, anon, authenticated;
    grant select, insert, update on table public.order_items to service_role;
    create table public.catalogue_cards (
      id uuid primary key,
      game text not null,
      name text not null,
      set_name text not null,
      card_number text not null,
      language text,
      edition text,
      finish text,
      product_type text
    );
    alter table public.products enable row level security;
    alter table public.catalogue_cards enable row level security;
    revoke all on table public.products from public, anon, authenticated;
    revoke all on table public.catalogue_cards from public, anon, authenticated;
    grant select, insert, update on table public.products to service_role;
    grant select, insert, update, delete on table public.catalogue_cards to service_role;
    create or replace function public.gen_random_uuid() returns uuid language sql as $$ select md5(random()::text || clock_timestamp()::text)::uuid $$;
  `);
  await db.exec(readFileSync(`${root}/supabase/collection.sql`, "utf8"));
  await db.exec(readFileSync(`${root}/supabase/permission-audit.sql`, "utf8"));

  const owner = "20000000-0000-4000-8000-000000000001";
  const other = "20000000-0000-4000-8000-000000000002";
  const listing = "10000000-0000-4000-8000-000000000001";
  await db.exec(`
    insert into public.products (id, seller_id, stock) values ('${listing}', '${owner}', 1);
    insert into public.collection_items (owner_id, game, name, set_name, card_number, language, edition, finish, condition, quantity)
    values ('${owner}', 'Pokémon', 'Pikachu', 'Base', '58', 'English', 'Unlimited', 'Normal', 'Near Mint (NM)', 2);
  `);
  const mine = await db.query<{ quantity: number }>(`select quantity from public.collection_items where owner_id = '${owner}'`);
  assert(mine.rows[0].quantity === 2, "A collection row can be stored.");
  async function fails(sql: string) {
    try {
      await db.exec(sql);
      return false;
    } catch {
      await db.exec("rollback");
      return true;
    }
  }
  assert(await fails(`
    insert into public.collection_items (owner_id, game, name, set_name, quantity, linked_quantity)
    values ('${owner}', 'Pokémon', 'Too many', 'Base', 1, 2);
  `), "A linked quantity cannot exceed the owned quantity.");
  await db.exec(`update public.collection_items set listing_id = '${listing}', linked_quantity = 1 where owner_id = '${owner}'`);
  assert(await fails(`
    insert into public.collection_items (owner_id, game, name, set_name, quantity, listing_id, linked_quantity)
    values ('${other}', 'Pokémon', 'Other', 'Base', 1, '${listing}', 1);
  `), "One listing cannot be linked to two collection cards.");
  await db.exec("set role authenticated");
  assert(await fails("select name from public.collection_items"), "A signed-in shop role cannot read the collection table directly.");
  await db.exec("reset role");
  const hidden = await db.query<{ name: string }>(`select name from public.collection_items where owner_id = '${other}'`);
  assert(hidden.rows.length === 0, "Another collector's row is not in this owner's result.");

  let kept = "";
  try {
    await db.exec(readFileSync(`${root}/supabase/collection-rollback.sql`, "utf8"));
  } catch (error) {
    kept = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(kept.includes("collection cards still exist"), "Rollback stops while collection cards exist.");
  await db.exec("delete from public.collection_items");
  await db.exec(readFileSync(`${root}/supabase/collection-rollback.sql`, "utf8"));
  const gone = await db.query<{ exists: string | null }>("select to_regclass('public.collection_items') as exists");
  assert(gone.rows[0].exists == null, "Rollback removes the collection tables only after they are empty.");
  await db.close();
  console.log("Collection database checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
