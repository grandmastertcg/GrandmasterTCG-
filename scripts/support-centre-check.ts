import { readFileSync } from "fs";
import { createRequire } from "module";
import { RATE_RULES } from "../lib/rate-limit";
import {
  BUYER_SELLING_BLOCK_MESSAGE,
  SUPPORT_PHRASES,
  assembleSupportRecord,
  classifyLookup,
  cleanNote,
  containsSensitive,
  sellingControlMissing,
  listingReasons,
  maskEmail,
  maskStripeAccount,
  moneyView,
  payoutReasons,
  prepareSensitiveAction,
  publicMatch,
  refundObligationsRemain,
  releasePayout,
  supportAuditDetail,
  sellingBlockMessage,
  stripeSupportView,
  supportHttpStatus,
  type SupportFacts
} from "../lib/support-centre";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const adminId = "11111111-1111-4111-8111-111111111111";
const sellerId = "22222222-2222-4222-8222-222222222222";
const buyerId = "33333333-3333-4333-8333-333333333333";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function facts(control: SupportFacts["seller"]["control"]): SupportFacts {
  return {
    account: {
      userId: sellerId,
      email: "seller@example.com",
      createdAt: "2026-12-01T00:00:00.000Z",
      emailConfirmedAt: null,
      lastSignInAt: "2026-12-02T00:00:00.000Z",
      displayName: "Card Seller"
    },
    seller: {
      type: "Private seller",
      vacation: false,
      addressOnFile: true,
      profileSince: "2026-12-01T00:00:00.000Z",
      control,
      reason: "Stock problem",
      messagingUntil: null
    },
    stripe: {
      linked: true,
      account: maskStripeAccount("acct_1234567890abcd"),
      payoutsEnabled: false,
      detailsSubmitted: false,
      transfers: "inactive",
      due: ["A bank account for payouts"],
      disabledReason: "Stripe is waiting for details that are past due.",
      unread: ""
    },
    listings: { active: 2, paused: 1, stock: 4, listedValuePence: 1200, capped: false },
    sales: [{ createdAt: "2026-12-03T00:00:00.000Z", proceedsPence: 500, released: false, tracked: true, refunded: false, payoutError: "4242424242424242" }],
    purchases: [{ createdAt: "2026-12-04T00:00:00.000Z", totalPence: 800 }],
    money: { debtPence: 300, reservedPence: 500, refundedPence: 100, releasedPence: 700 },
    disputes: [{ kind: "dispute_fee", amountPence: 2000, createdAt: "2026-12-05T00:00:00.000Z" }],
    emails: [{ kind: "sale", status: "failed", updatedAt: "2026-12-05T00:00:00.000Z" }],
    notes: [{ createdAt: "2026-12-05T00:00:00.000Z", body: "Called the seller." }],
    audit: [{ createdAt: "2026-12-05T00:00:00.000Z", action: "view", detail: "Opened the support record.", admin: "11111111" }],
    installed: true,
    historyCapped: false
  };
}

async function isolatedDatabase() {
  const sql = readFileSync(`${root}/supabase/seller-support.sql`, "utf8");
  assert(!/encrypted_password/.test(sql), "The lookup does not read a password.");
  assert(!/access_token|refresh_token/.test(sql), "The lookup does not read a session token.");
  const db = new PGlite();
  await db.exec(`
    create or replace function gen_random_uuid() returns uuid language sql volatile as $$ select md5(random()::text || clock_timestamp()::text)::uuid $$;
    create schema if not exists auth;
    create table auth.users (
      id uuid primary key,
      email text,
      created_at timestamptz,
      email_confirmed_at timestamptz,
      last_sign_in_at timestamptz,
      raw_user_meta_data jsonb,
      encrypted_password text
    );
    insert into auth.users (id, email, created_at, email_confirmed_at, last_sign_in_at, raw_user_meta_data, encrypted_password)
    values
      ('${adminId}', 'admin@example.com', '2026-12-01', '2026-12-01', '2026-12-02', '{"display_name":"Shop Admin"}', 'secret-admin-password'),
      ('${sellerId}', 'seller@example.com', '2026-12-03', null, '2026-12-04', '{"display_name":"Card Seller"}', 'secret-seller-password'),
      ('${buyerId}', 'buyer@example.com', '2026-12-05', '2026-12-05', null, '{}', 'secret-buyer-password');
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
  `);
  await db.exec(sql);
  const seller = await db.query<{ email: string; email_confirmed_at: string | null; display_name: string }>(
    "select email, email_confirmed_at, display_name from public.support_lookup('email', 'seller@example.com')"
  );
  assert(seller.rows.length === 1 && seller.rows[0].email === "seller@example.com" && seller.rows[0].email_confirmed_at === null, "An email search finds the unverified seller.");
  assert(seller.rows[0].display_name === "Card Seller", "The username stored on the account is returned.");
  const columns = await db.query<{ column_name: string }>(
    "select column_name from information_schema.columns where table_name = 'support_lookup'"
  );
  assert(columns.rows.length === 0, "The lookup is a function, not a table that could expose every account column.");
  const dumped = JSON.stringify(seller.rows);
  assert(!dumped.includes("secret-seller-password") && !dumped.includes("encrypted_password"), "A lookup result has no password.");
  const byName = await db.query<{ user_id: string }>("select user_id from public.support_lookup('username', 'card seller')");
  assert(byName.rows[0]?.user_id === sellerId, "A username search finds the seller.");
  const buyer = await db.query<{ user_id: string }>(`select user_id from public.support_lookup('id', '${buyerId}')`);
  assert(buyer.rows[0]?.user_id === buyerId, "A buyer can be found by account ID.");

  await db.exec(`
    insert into public.seller_account_controls (user_id, selling, reason, updated_by)
    values ('${sellerId}', 'suspended', 'Unpaid parcels', '${adminId}');
    insert into public.seller_support_notes (user_id, admin_id, body)
    values ('${sellerId}', '${adminId}', 'Internal note');
    insert into public.seller_support_audit (admin_id, user_id, action, detail)
    values ('${adminId}', '${sellerId}', 'suspend', 'The selling control was saved.');
  `);
  let anonDenied = false;
  try {
    await db.exec("set role anon; select * from public.seller_support_notes;");
  } catch {
    anonDenied = true;
  }
  await db.exec("reset role");
  assert(anonDenied, "An anonymous database role cannot read support notes.");
  let anonLookup = false;
  try {
    await db.exec("set role anon; select * from public.support_lookup('email', 'seller@example.com');");
  } catch {
    anonLookup = true;
  }
  await db.exec("reset role");
  assert(anonLookup, "An anonymous database role cannot look up an account.");
  let signedInDenied = false;
  try {
    await db.exec("set role authenticated; select * from public.seller_account_controls;");
  } catch {
    signedInDenied = true;
  }
  await db.exec("reset role");
  assert(signedInDenied, "A signed-in database role cannot read selling controls.");
  await db.exec("set role service_role");
  const allowed = await db.query<{ selling: string }>(`select selling from public.seller_account_controls where user_id = '${sellerId}'`);
  await db.exec("reset role");
  assert(allowed.rows[0]?.selling === "suspended", "The server role can read the selling control.");
  await db.close();
}

async function main() {
  assert(supportHttpStatus(null, false) === 401, "An anonymous caller is rejected.");
  assert(supportHttpStatus({ id: sellerId }, false) === 403, "An ordinary seller is rejected.");
  assert(supportHttpStatus({ id: buyerId }, false) === 403, "An ordinary buyer is rejected.");
  assert(supportHttpStatus({ id: adminId }, true) === 200, "An administrator is allowed.");
  assert(sellingControlMissing("Could not find the table 'public.seller_account_controls' in the schema cache"), "A shop without the support table keeps the existing selling rules.");
  assert(!sellingControlMissing("permission denied for table seller_account_controls"), "A refused read does not count as a missing table.");

  const emailLookup = classifyLookup("seller@example.com");
  const idLookup = classifyLookup(sellerId);
  const stripeLookup = classifyLookup("acct_1234567890abcd");
  const nameLookup = classifyLookup("Card Seller");
  assert(!("error" in emailLookup) && emailLookup.kind === "email", "An email is recognised.");
  assert(!("error" in idLookup) && idLookup.kind === "id", "A seller ID is recognised.");
  assert(!("error" in stripeLookup) && stripeLookup.kind === "stripe", "A Stripe account ID is recognised.");
  assert(!("error" in nameLookup) && nameLookup.kind === "username", "A username is recognised.");
  assert("error" in classifyLookup("sk_test_secret"), "A secret key is not a search.");
  assert(maskEmail("seller@example.com") === "s***@example.com", "A search result masks the email.");
  assert(maskStripeAccount("acct_1234567890abcd") === "acct_…abcd", "A Stripe account is shown by its last four characters.");
  assert(publicMatch({ userId: sellerId, email: "seller@example.com", displayName: "Card Seller" }).email === "s***@example.com", "A match list does not show the full email.");

  const suspended = { selling: "suspended" as const };
  assert(sellingBlockMessage(suspended) !== null && refundObligationsRemain(suspended), "Suspension leaves refund obligations in place.");
  assert(!sellingBlockMessage(suspended)!.toLowerCase().includes("payouts stay off"), "Suspension does not describe a payout hold.");
  assert(releasePayout(suspended, true).release === true, "Suspension does not hold a payout the existing rules would send.");
  assert(releasePayout(suspended, false).release === false, "Stripe confirmation still gates the payout after suspension.");
  assert(releasePayout(null, true).release === true, "An account with no support row can still be paid under the existing rules.");
  assert(releasePayout({ selling: "restricted" }, true).release === true, "A selling restriction leaves an unsent payout available.");
  assert(RATE_RULES["support-recovery"].limit <= 3 && RATE_RULES["support-recovery"].windowSeconds >= 3600, "Password recovery is limited to three messages an hour.");
  assert(RATE_RULES["support-verify"].limit <= 3 && RATE_RULES["support-verify"].windowSeconds >= 3600, "Verification email is limited to three messages an hour.");
  const audited = supportAuditDetail("Selling was restricted.", "Unpaid parcels");
  assert(audited.includes("Unpaid parcels") && audited.includes("Selling was restricted."), "An audit detail keeps the action and the reason.");
  assert(BUYER_SELLING_BLOCK_MESSAGE.length > 20, "A buyer sees a short reason.");
  const reasons = listingReasons({ stripeReady: false, debtPence: 300, vacation: true, control: suspended, stripeDue: ["A bank account for payouts"] });
  assert(reasons.length >= 4, "Listing checks name Stripe, debt, vacation and the suspension.");
  const payouts = payoutReasons({ linked: false, payoutsEnabled: false, transfersActive: false, transfersKnown: false, debtPence: 0, control: null, stripeDue: [] });
  assert(payouts[0] === "No Stripe account is linked.", "A missing Stripe account is explained.");
  const money = moneyView({ debtPence: 300, reservedPence: 500, refundedPence: 100, releasedPence: 700 });
  assert(money.exposurePence === 800 && money.releasedPence === 700, "Exposure adds debt and unsent payouts, and keeps a sent payout separate.");

  const wrong = prepareSensitiveAction({ action: "suspend", phrase: "suspend", actorId: adminId, targetId: sellerId, emailVerified: false, note: "Unpaid parcels" });
  assert(!wrong.ok, "A sensitive change without the confirmation phrase is refused.");
  const own = prepareSensitiveAction({ action: "suspend", phrase: SUPPORT_PHRASES.suspend, actorId: adminId, targetId: adminId, emailVerified: true, note: "Unpaid parcels" });
  assert(!own.ok, "An administrator cannot suspend their own account from this page.");
  const recovery = prepareSensitiveAction({ action: "recovery", phrase: SUPPORT_PHRASES.recovery, actorId: adminId, targetId: sellerId, emailVerified: false, note: "" });
  assert(recovery.ok && !JSON.stringify(recovery).includes("http") && !JSON.stringify(recovery).includes("token"), "A confirmed recovery decision contains no link and no token.");
  const verified = prepareSensitiveAction({ action: "verify", phrase: SUPPORT_PHRASES.verify, actorId: adminId, targetId: sellerId, emailVerified: true, note: "" });
  assert(!verified.ok, "A verified email is not sent another verification message.");
  const card = cleanNote("The card is 4242424242424242");
  assert("error" in card, "A note cannot store a card number.");
  const ready = prepareSensitiveAction({ action: "restrict", phrase: SUPPORT_PHRASES.restrict, actorId: adminId, targetId: sellerId, emailVerified: false, note: "Unpaid parcels" });
  assert(ready.ok && ready.note === "Unpaid parcels", "A confirmed restriction keeps the note.");

  const stripe = stripeSupportView("acct_1234567890abcd", {
    payouts_enabled: false,
    details_submitted: false,
    requirements: { currently_due: ["external_account", "individual.verification.document"], disabled_reason: "requirements.past_due" },
    external_accounts: { data: [{ account_number: "12345678", routing_number: "108800" }] },
    capabilities: { transfers: "inactive" },
    configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { status: "restricted" } } } } }
  });
  assert(stripe.transfers === "restricted" && stripe.due.includes("A bank account for payouts"), "Stripe requirements are named without copying bank details.");
  assert(!JSON.stringify(stripe).includes("12345678") && !JSON.stringify(stripe).includes("acct_1234567890abcd"), "The Stripe view drops the bank account and the full account ID.");

  const record = assembleSupportRecord(facts(suspended));
  assert(record.account.email === "seller@example.com", "The opened record shows the account email to the administrator.");
  assert(record.seller.addressOnFile === true && !JSON.stringify(record).includes("10 High Street"), "A business address is recorded only as present.");
  assert(record.sales[0].payoutError === "[removed]", "A card number in an old payout error is removed.");
  assert(!containsSensitive(record), "The support record does not contain a password, token, full Stripe account or card number.");
  assert(containsSensitive({ password: "encrypted_password" }) && containsSensitive({ link: "https://example.com?action_link=1" }), "Secrets are recognised before a response is sent.");

  await isolatedDatabase();
  console.log("support centre checks passed");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
