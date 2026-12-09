import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new (options?: { extensions?: Record<string, unknown> }) => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const seller = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const buyer = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const other = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const listing = "11111111-1111-4111-8111-111111111111";
const first = "22222222-2222-4222-8222-222222222222";
const second = "33333333-3333-4333-8333-333333333333";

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
      seller_id uuid,
      name text not null default 'Card',
      price_pence integer not null,
      stock integer not null,
      active boolean not null default true,
      paused boolean not null default false
    );
    alter table public.products enable row level security;
    grant select, insert, update on public.products to service_role;
  `);
  await db.exec(readFileSync(`${root}/supabase/offers.sql`, "utf8"));
  await db.exec(readFileSync(`${root}/supabase/permission-audit.sql`, "utf8"));
  await db.exec(`
    insert into public.products (id, seller_id, price_pence, stock) values ('${listing}', '${seller}', 1000, 1);
    insert into public.listing_offer_settings (listing_id, seller_id, enabled, minimum_pence, auto_accept_pence, expiry_hours)
      values ('${listing}', '${seller}', true, 500, 800, 48);
    insert into public.offers (id, listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn)
      values
        ('${first}', '${listing}', '${seller}', '${buyer}', 'pending', 900, 1000, now() + interval '2 days', 'seller'),
        ('${second}', '${listing}', '${seller}', '${other}', 'pending', 850, 1000, now() + interval '2 days', 'seller');
  `);
  const accepted = await db.query<{ offer_try_accept: string }>(`select public.offer_try_accept('${first}', 48) as offer_try_accept`);
  const blocked = await db.query<{ offer_try_accept: string }>(`select public.offer_try_accept('${second}', 48) as offer_try_accept`);
  assert(accepted.rows[0].offer_try_accept === "accepted", "The first accepted offer reserves the only copy.");
  assert(blocked.rows[0].offer_try_accept === "stock", "A second acceptance at the same time cannot reserve the same copy.");
  const deadline = await db.query<{ hours: number }>(`select extract(epoch from (expires_at - now())) / 3600 as hours from public.offers where id = '${first}'`);
  assert(Number(deadline.rows[0].hours) > 23.5 && Number(deadline.rows[0].hours) < 24.5, "Acceptance gives 24 hours to pay, whatever expiry the listing uses for negotiation.");
  const reserved = await db.query<{ count: number }>(`select public.offer_reserved_count('${listing}', null) as count`);
  assert(Number(reserved.rows[0].count) === 1, "The accepted offer is the only reservation.");
  const paid = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${listing}', 1, '${first}') as take_listing_stock`);
  const oversold = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${listing}', 1, null) as take_listing_stock`);
  assert(paid.rows[0].take_listing_stock === true, "Paying the reserved offer can take its copy.");
  assert(oversold.rows[0].take_listing_stock === false, "Another checkout cannot take the copy that was just paid.");
  await db.exec(`update public.products set stock = 1 where id = '${listing}'`);
  await db.exec(`update public.offers set expires_at = now() - interval '1 minute' where id = '${first}'`);
  const released = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${listing}', 1, null) as take_listing_stock`);
  assert(released.rows[0].take_listing_stock === true, "An unpaid accepted offer stops reserving the copy after it expires.");
  await db.exec(`update public.products set paused = true where id = '${listing}'`);
  const paused = await db.query<{ offer_try_accept: string }>(`select public.offer_try_accept('${second}', 48) as offer_try_accept`);
  assert(paused.rows[0].offer_try_accept === "unavailable", "A paused listing cannot accept an offer.");
  await db.exec(`update public.products set paused = false, active = true, stock = 1 where id = '${listing}'`);
  await db.exec(`
    update public.offers
      set status = 'accepted', expires_at = now() - interval '1 minute', turn = 'none'
      where id = '${first}';
    insert into public.offer_checkouts (offer_id, session_id, hold_until)
      values ('${first}', 'cs_open', now() + interval '30 minutes');
  `);
  const duringPayment = await db.query<{ count: number; take_listing_stock: boolean }>(`
    select public.offer_reserved_count('${listing}', null) as count,
           public.take_listing_stock('${listing}', 1, null) as take_listing_stock
  `);
  assert(Number(duringPayment.rows[0].count) === 1 && duringPayment.rows[0].take_listing_stock === false, "An open checkout keeps the copy after the payment deadline.");
  const payingBuyer = await db.query<{ take_listing_stock: boolean }>(`select public.take_listing_stock('${listing}', 1, '${first}') as take_listing_stock`);
  assert(payingBuyer.rows[0].take_listing_stock === true, "The buyer who already started checkout can still complete that payment.");
  await db.exec(`update public.products set stock = 1 where id = '${listing}'`);
  await db.exec(`select public.offer_release_session('cs_open')`);
  const releasedHold = await db.query<{ count: number }>(`select public.offer_reserved_count('${listing}', null) as count`);
  assert(Number(releasedHold.rows[0].count) === 0, "A failed or abandoned checkout releases the extra hold, and the passed deadline releases the copy.");
  const again = await db.query<{ offer_begin_payment: string }>(`select public.offer_begin_payment('${first}', '${buyer}') as offer_begin_payment`);
  assert(again.rows[0].offer_begin_payment === "expired", "An expired offer cannot start another checkout.");
  const probe = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const placed = await db.query<{ offer_place: string }>(`select public.offer_place('${listing}', '${seller}', '${probe}', 100, 1000, now() + interval '1 day', true) as offer_place`);
  const repeat = await db.query<{ offer_place: string }>(`select public.offer_place('${listing}', '${seller}', '${probe}', 200, 1000, now() + interval '1 day', true) as offer_place`);
  assert(placed.rows[0].offer_place.startsWith("placed:"), "The first offer below the private minimum is stored.");
  assert(repeat.rows[0].offer_place === "blocked", "The same buyer cannot immediately try another price.");

  let duplicate = "";
  try {
    await db.exec(`
      insert into public.offers (listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn)
      values ('${listing}', '${seller}', '${other}', 'pending', 700, 1000, now() + interval '1 day', 'seller');
    `);
  } catch (error) {
    duplicate = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(/offers_one_open|duplicate key/i.test(duplicate), "One buyer cannot have two open offers on the same card.");

  let own = "";
  try {
    await db.exec(`
      insert into public.offers (listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn)
      values ('${listing}', '${seller}', '${seller}', 'pending', 700, 1000, now() + interval '1 day', 'seller');
    `);
  } catch (error) {
    own = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(/buyer_id|check/i.test(own), "The seller cannot be stored as the buyer.");

  await db.exec("set role authenticated");
  let hidden = "";
  try {
    await db.query("select minimum_pence from public.listing_offer_settings");
  } catch (error) {
    hidden = error instanceof Error ? error.message : "";
  }
  await db.exec("reset role");
  assert(/permission denied/i.test(hidden), "A signed-in shop role cannot read a seller's minimum.");

  let kept = "";
  try {
    await db.exec(readFileSync(`${root}/supabase/offers-rollback.sql`, "utf8"));
  } catch (error) {
    kept = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(kept.includes("offers still exist"), "Rollback stops while offers exist.");
  await db.exec(`
    delete from public.offer_checkouts;
    delete from public.offer_notifications;
    delete from public.offer_events;
    delete from public.offers;
    delete from public.offer_blocks;
    delete from public.listing_offer_settings;
  `);
  await db.exec(readFileSync(`${root}/supabase/offers-rollback.sql`, "utf8"));
  const gone = await db.query<{ exists: string | null }>("select to_regclass('public.offers') as exists");
  const cards = await db.query<{ stock: number }>(`select stock from public.products where id = '${listing}'`);
  assert(gone.rows[0].exists == null, "Rollback removes the offer tables only after they are empty.");
  assert(cards.rows.length === 1, "Rollback leaves the listing in place.");
  await db.close();
  console.log("Offer database checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
