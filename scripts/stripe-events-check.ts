import { readFileSync } from "fs";
import { createRequire } from "module";
import {
  decideStripeClaim,
  parcelRefundPence,
  payoutAlreadyRecorded,
  payoutCronAuthorised,
  refundIdempotencyKey,
  reinstateIdempotencyKey,
  reversalIdempotencyKey,
  skipStaleDispute,
  transferIdempotencyKey
} from "../lib/payment-guards";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const eventsSql = readFileSync(`${root}/supabase/stripe-events.sql`, "utf8");
const auditSql = readFileSync(`${root}/supabase/permission-audit.sql`, "utf8");

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function main() {
  const now = 1_000_000;
  assert(decideStripeClaim(null, now, 120_000) === "process", "A new Stripe event is processed.");
  assert(decideStripeClaim({ status: "processed", updatedAt: now }, now, 120_000) === "skip", "A finished Stripe event is not processed again.");
  assert(decideStripeClaim({ status: "processing", updatedAt: now - 1_000 }, now, 120_000) === "busy", "A second delivery waits while the first is still working.");
  assert(decideStripeClaim({ status: "processing", updatedAt: now - 121_000 }, now, 120_000) === "process", "A stuck event can be retried.");
  assert(decideStripeClaim({ status: "failed", updatedAt: now }, now, 120_000) === "process", "A failed event can be retried.");

  assert(skipStaleDispute("charge.dispute.created", [{ type: "charge.dispute.closed", detail: "won" }]), "An older dispute opening does not undo a closed dispute.");
  assert(!skipStaleDispute("charge.dispute.funds_withdrawn", [{ type: "charge.dispute.closed", detail: "lost" }]), "A late withdrawal is still recovered after a lost dispute.");
  assert(skipStaleDispute("charge.dispute.funds_withdrawn", [{ type: "charge.dispute.closed", detail: "won" }]), "A withdrawal does not run after the dispute was already won.");
  assert(skipStaleDispute("charge.dispute.funds_withdrawn", [{ type: "charge.dispute.funds_reinstated", detail: null }]), "A withdrawal does not run after the funds were returned.");
  assert(!skipStaleDispute("checkout.session.completed", [{ type: "charge.dispute.closed", detail: "lost" }]), "A paid checkout is not treated as a stale dispute.");

  const shipment = "shipment-1";
  assert(transferIdempotencyKey(shipment, 640) === "shipment_shipment-1_640", "The seller transfer keeps its existing idempotency key.");
  assert(reversalIdempotencyKey(shipment, 640) === "reversal_shipment-1_640", "The reversal keeps its existing idempotency key.");
  assert(refundIdempotencyKey(shipment) === "refund_shipment-1", "The refund keeps its existing idempotency key.");
  assert(reinstateIdempotencyKey(shipment, "dp_1") === "reinstate_shipment-1_dp_1", "The repaid transfer keeps its existing idempotency key.");
  assert(refundIdempotencyKey(shipment) === refundIdempotencyKey(shipment), "A second refund of the same parcel uses the same Stripe key.");
  assert(payoutAlreadyRecorded({ transfer_id: "tr_1", released_at: null, refunded_at: null }), "A recorded transfer is not sent again.");
  assert(payoutAlreadyRecorded({ transfer_id: null, released_at: null, refunded_at: "2026-12-07" }), "A refunded parcel is not paid.");
  assert(!payoutAlreadyRecorded({ transfer_id: null, released_at: null, refunded_at: null }), "An unpaid parcel can still be paid.");

  const firstSeller = { proceeds_pence: 700, commission_pence: 25, stripe_fee_pence: 20 };
  const secondSeller = { proceeds_pence: 300, commission_pence: 10, stripe_fee_pence: 8 };
  assert(parcelRefundPence(firstSeller) === 745, "A partial refund covers that seller's cards, fee share, and postage.");
  assert(parcelRefundPence(firstSeller) + parcelRefundPence(secondSeller) === 1063, "Each seller in one order is refunded separately.");
  assert(parcelRefundPence({ proceeds_pence: 0, commission_pence: 0, stripe_fee_pence: 0 }) === 0, "An empty parcel has nothing to refund.");

  assert(!payoutCronAuthorised(null, undefined), "The payout schedule rejects a missing secret.");
  assert(!payoutCronAuthorised("Bearer wrong", "cron-secret"), "The payout schedule rejects the wrong secret.");
  assert(payoutCronAuthorised("Bearer cron-secret", "cron-secret"), "The payout schedule accepts its own secret.");

  const db = new PGlite();
  await db.exec(`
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
    alter table public.products enable row level security;
    grant select, insert, update on public.products to service_role;
    insert into public.products (id, price_pence, stock) values ('10000000-0000-4000-8000-000000000001', 250, 1);
  `);
  await db.exec(eventsSql);
  await db.exec(auditSql);
  await db.exec(`
    insert into public.stripe_events (id, event_type, stripe_created, status)
    values ('evt_paid', 'checkout.session.completed', 10, 'processed');
  `);
  let duplicateBlocked = false;
  try {
    await db.exec(`
      insert into public.stripe_events (id, event_type, stripe_created, status)
      values ('evt_paid', 'checkout.session.completed', 10, 'processing');
    `);
  } catch (error) {
    duplicateBlocked = error instanceof Error && /duplicate key|unique/i.test(error.message);
  }
  assert(duplicateBlocked, "The same Stripe event cannot be recorded twice.");

  await db.exec(`
    insert into public.stripe_events (id, event_type, object_id, stripe_created, status, updated_at)
    values
      ('evt_failed', 'checkout.session.completed', 'cs_failed', 11, 'failed', now()),
      ('evt_live', 'checkout.session.completed', 'cs_live', 12, 'processing', now()),
      ('evt_stuck', 'checkout.session.completed', 'cs_stuck', 13, 'processing', now() - interval '3 minutes'),
      ('evt_closed', 'charge.dispute.closed', 'dp_1', 30, 'processed', now()),
      ('evt_lost', 'charge.dispute.closed', 'dp_lost', 20, 'processed', now()),
      ('evt_late_withdrawal', 'charge.dispute.funds_withdrawn', 'dp_lost', 40, 'processing', now());
    update public.stripe_events set detail = 'won' where id = 'evt_closed';
    update public.stripe_events set detail = 'lost' where id = 'evt_lost';
  `);
  const failedBefore = await db.query<{ status: string; processed_at: string | null }>("select status, processed_at from public.stripe_events where id = 'evt_failed'");
  assert(failedBefore.rows[0].status === "failed" && failedBefore.rows[0].processed_at === null, "A failed event stays incomplete.");
  const retry = await db.query<{ id: string }>("update public.stripe_events set status = 'processing', attempt_count = attempt_count + 1, last_error = null, updated_at = now() where id = 'evt_failed' and status = 'failed' returning id");
  const retryAgain = await db.query<{ id: string }>("update public.stripe_events set status = 'processing', attempt_count = attempt_count + 1, updated_at = now() where id = 'evt_failed' and status = 'failed' returning id");
  const failedAfter = await db.query<{ status: string; processed_at: string | null }>("select status, processed_at from public.stripe_events where id = 'evt_failed'");
  assert(retry.rows.length === 1 && retryAgain.rows.length === 0, "Only one retry can claim a failed event.");
  assert(failedAfter.rows[0].status === "processing" && failedAfter.rows[0].processed_at === null, "A retry is not marked completed before the payment work finishes.");

  await db.exec("create temp table stuck_stamp as select updated_at from public.stripe_events where id = 'evt_stuck'");
  const resume = await db.query<{ id: string }>("update public.stripe_events set status = 'processing', attempt_count = attempt_count + 1, updated_at = now() where id = 'evt_stuck' and status = 'processing' and updated_at = (select updated_at from stuck_stamp) returning id");
  const resumeAgain = await db.query<{ id: string }>("update public.stripe_events set status = 'processing', attempt_count = attempt_count + 1, updated_at = now() where id = 'evt_stuck' and status = 'processing' and updated_at = (select updated_at from stuck_stamp) returning id");
  const stuckAfter = await db.query<{ status: string; processed_at: string | null }>("select status, processed_at from public.stripe_events where id = 'evt_stuck'");
  assert(resume.rows.length === 1 && resumeAgain.rows.length === 0, "Only one worker can resume an interrupted event.");
  assert(stuckAfter.rows[0].status === "processing" && stuckAfter.rows[0].processed_at === null, "An interrupted event is not marked completed when it is resumed.");

  const stolen = await db.query<{ id: string }>("update public.stripe_events set status = 'processing', updated_at = now() where id = 'evt_live' and status = 'processing' and updated_at = (select updated_at - interval '3 minutes' from public.stripe_events where id = 'evt_live') returning id");
  const liveAfter = await db.query<{ status: string; processed_at: string | null }>("select status, processed_at from public.stripe_events where id = 'evt_live'");
  assert(stolen.rows.length === 0 && liveAfter.rows[0].status === "processing" && liveAfter.rows[0].processed_at === null, "A second delivery cannot take an event that is still being processed.");

  const later = await db.query<{ event_type: string; detail: string | null }>("select event_type, detail from public.stripe_events where object_id = 'dp_1' and status = 'processed' and stripe_created > 10");
  assert(skipStaleDispute("charge.dispute.funds_withdrawn", later.rows.map((row) => ({ type: row.event_type, detail: row.detail }))), "An older withdrawal is skipped after a won dispute is already recorded.");
  const afterLoss = await db.query<{ event_type: string; detail: string | null }>("select event_type, detail from public.stripe_events where object_id = 'dp_lost' and status = 'processed' and stripe_created > 40");
  assert(!skipStaleDispute("charge.dispute.funds_withdrawn", afterLoss.rows.map((row) => ({ type: row.event_type, detail: row.detail }))), "A withdrawal that arrives after a lost dispute is still applied.");

  const first = await db.query<{ id: string | null }>("update public.products set stock = stock - 1 where id = '10000000-0000-4000-8000-000000000001' and stock = 1 returning id");
  const second = await db.query<{ id: string | null }>("update public.products set stock = stock - 1 where id = '10000000-0000-4000-8000-000000000001' and stock = 1 returning id");
  assert(first.rows.length === 1 && second.rows.length === 0, "Only one of two purchases can take the last copy.");
  const stock = await db.query<{ stock: number }>("select stock from public.products");
  assert(stock.rows[0].stock === 0, "The sold copy is no longer in stock.");
  await db.close();
  console.log("stripe event checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
