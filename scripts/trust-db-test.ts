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
const admin = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const listing = "11111111-1111-4111-8111-111111111111";
const order = "22222222-2222-4222-8222-222222222222";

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
      active boolean not null default true
    );
    alter table public.products enable row level security;
    grant select, insert, update on public.products to service_role;
  `);
  await db.exec(readFileSync(`${root}/supabase/trust.sql`, "utf8"));
  await db.exec(readFileSync(`${root}/supabase/permission-audit.sql`, "utf8"));
  await db.exec(`
    insert into public.products (id, seller_id, price_pence, stock) values ('${listing}', '${seller}', 99, 1);
    insert into public.conversations (buyer_id, seller_id, listing_id, subject, buyer_name, seller_name)
      values ('${buyer}', '${seller}', '${listing}', 'Yanma', 'Buyer', 'Seller');
  `);
  const conversation = await db.query<{ id: string }>(`select id from public.conversations where listing_id = '${listing}'`);
  await db.exec(`insert into public.messages (conversation_id, sender_id, body) values ('${conversation.rows[0].id}', '${buyer}', 'Is this still available?')`);
  let duplicate = "";
  try {
    await db.exec(`insert into public.conversations (buyer_id, seller_id, listing_id, subject) values ('${buyer}', '${seller}', '${listing}', 'Again')`);
  } catch (error) {
    duplicate = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(/duplicate|unique/i.test(duplicate), "The same buyer and seller have one conversation for a listing.");
  let selfReview = "";
  try {
    await db.exec(`insert into public.seller_reviews (order_id, shipment_id, buyer_id, seller_id, stars) values ('${order}', '${order}', '${seller}', '${seller}', 5)`);
  } catch (error) {
    selfReview = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(/check|violates/i.test(selfReview), "A seller cannot insert a review of their own sale.");
  await db.exec(`insert into public.seller_reviews (order_id, shipment_id, buyer_id, seller_id, stars, body) values ('${order}', '${order}', '${buyer}', '${seller}', 2, 'The card was more worn than the listing.')`);
  let second = "";
  try {
    await db.exec(`insert into public.seller_reviews (order_id, shipment_id, buyer_id, seller_id, stars) values ('${order}', '${order}', '${buyer}', '${seller}', 5)`);
  } catch (error) {
    second = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(/duplicate|unique/i.test(second), "A second review of the same seller order is rejected.");
  let longMessage = "";
  try {
    await db.exec(`insert into public.messages (conversation_id, sender_id, body) values ('${conversation.rows[0].id}', '${buyer}', '${"x".repeat(2001)}')`);
  } catch (error) {
    longMessage = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(/check|violates/i.test(longMessage), "A message over 2,000 characters is rejected.");
  await db.exec(`insert into public.moderation_actions (admin_id, action, target_type, target_id, note) values ('${admin}', 'view', 'conversation', '${conversation.rows[0].id}', 'Opened a reported conversation.')`);
  let hidden = "";
  try {
    await db.exec("set role authenticated");
    await db.query("select body from public.messages");
  } catch (error) {
    hidden = error instanceof Error ? error.message : "";
  }
  await db.exec("reset role");
  assert(/permission denied/i.test(hidden), "A signed-in shop role cannot read another person's messages.");

  let kept = "";
  try {
    await db.exec(readFileSync(`${root}/supabase/trust-rollback.sql`, "utf8"));
  } catch (error) {
    kept = error instanceof Error ? error.message : "";
    await db.exec("rollback");
  }
  assert(kept.includes("messages still exist"), "Rollback stops while messages exist.");
  await db.exec(`
    delete from public.moderation_actions;
    delete from public.messages;
    delete from public.seller_reviews;
    delete from public.conversations;
  `);
  await db.exec(readFileSync(`${root}/supabase/trust-rollback.sql`, "utf8"));
  const gone = await db.query<{ exists: string | null }>("select to_regclass('public.messages') as exists");
  const cards = await db.query<{ stock: number }>(`select stock from public.products where id = '${listing}'`);
  assert(gone.rows[0].exists == null, "Rollback removes the messaging tables only after they are empty.");
  assert(cards.rows.length === 1 && cards.rows[0].stock === 1, "Rollback leaves the listing in place.");
  await db.close();
  console.log("Trust database checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
