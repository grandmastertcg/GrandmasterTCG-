/**
 * Local-only administrator commission checks.
 * Refuses any database host other than 127.0.0.1.
 * Does not call Stripe, create a payment, or print secrets.
 */
import { spawnSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function loadEnv() {
  const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    const value = match[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}

loadEnv();

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function base32Decode(input: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = input.replace(/=+$/g, "").replace(/\s+/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("The authenticator secret could not be read.");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 0xff);
    }
  }
  return Buffer.from(out);
}

function authenticatorCode(secret: string, at = Date.now()) {
  const counter = Math.floor(at / 30000);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", base32Decode(secret)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0xf;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return (binary % 1_000_000).toString().padStart(6, "0");
}

const shop = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
assert(shop.startsWith("http://127.0.0.1:54321") || shop.startsWith("http://localhost:54321"), "This check refuses any shop that is not the local API.");
const base = process.env.COMMISSION_CHECK_BASE || "http://127.0.0.1:3025";
assert(base.startsWith("http://127.0.0.1:") || base.startsWith("http://localhost:"), "This check refuses a remote site.");

const adminClient = createClient(shop, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { autoRefreshToken: false, persistSession: false } });
const stamp = Date.now().toString(36);
const adminEmail = `commission-admin-${stamp}@example.invalid`;
const privateEmail = `commission-private-${stamp}@example.invalid`;
const businessEmail = `commission-business-${stamp}@example.invalid`;
const buyerEmail = `commission-buyer-${stamp}@example.invalid`;
const adminPassword = `Tmp-${randomUUID()}`;
const sellerPassword = `Tmp-${randomUUID()}`;
const created: string[] = [];
const productIds: string[] = [];
const orderIds: string[] = [];
const keep = process.argv.includes("--keep");
const cleanupOnly = process.argv.includes("--cleanup");
const setupOnly = process.argv.includes("--setup");
const handoff = "C:\\Users\\james\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\72332850-0290-4092-94b2-a9383b404b22\\files\\commission-admin-handoff.json";

function localSql(sql: string) {
  const result = spawnSync("C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe", ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8", PGSSLMODE: "disable" },
    encoding: "utf8"
  });
  if (result.status !== 0) throw new Error(result.stderr || "A local commission row could not be changed.");
  return (result.stdout || "").trim();
}

function localFile(path: string) {
  const result = spawnSync("C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe", ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-f", path], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8", PGSSLMODE: "disable" },
    encoding: "utf8"
  });
  if (result.status !== 0) throw new Error(result.stderr || "A local commission SQL file could not be applied.");
}

function restoreSchedule() {
  localSql("update public.commission_schedule set live_private_bps = 350, live_business_bps = 350, proposed_private_bps = 500, proposed_business_bps = 400, published = false, cap_pence = 15000 where id = 1;");
}

async function api(token: string | null, path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  assert(!/otpauth|access_token|refresh_token|sk_live_|sk_test_/i.test(text), "An administrator response contained a secret.");
  const body = text ? JSON.parse(text) as Record<string, unknown> : {};
  return { status: response.status, body };
}

async function signIn(email: string, password: string) {
  const client = createClient(shop, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", { auth: { autoRefreshToken: false, persistSession: false } });
  const signed = await client.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error("A local account could not sign in.");
  return { client, token: signed.data.session.access_token };
}

async function confirmAuthenticator(client: SupabaseClient, factorId: string, secret: string) {
  const challenge = await client.auth.mfa.challenge({ factorId });
  if (challenge.error || !challenge.data) throw new Error(challenge.error?.message || "The authenticator challenge was refused.");
  const verified = await client.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code: authenticatorCode(secret) });
  if (verified.error || !verified.data) throw new Error(verified.error?.message || "The authenticator code was refused.");
  return verified.data.access_token;
}

async function freshGrant(client: SupabaseClient, factorId: string, secret: string, action: string) {
  await sleep((30 - (Math.floor(Date.now() / 1000) % 30) + 1) * 1000);
  const token = await confirmAuthenticator(client, factorId, secret);
  const minted = await api(token, "/api/account/mfa/step-up", { method: "POST", body: JSON.stringify({ action }) });
  assert(minted.status === 200 && typeof minted.body.grantId === "string", "A fresh authenticator grant was not issued.");
  return { token, grantId: String(minted.body.grantId), nonce: randomUUID().replace(/-/g, "") };
}

async function adminPost(client: SupabaseClient, factorId: string, secret: string, body: Record<string, unknown>) {
  const proof = await freshGrant(client, factorId, secret, "commission-settings");
  return api(proof.token, "/api/admin/commission", {
    method: "POST",
    headers: { "X-Step-Up": proof.grantId, "X-Step-Nonce": proof.nonce },
    body: JSON.stringify(body)
  });
}

async function publicCommission() {
  const response = await fetch(`${base}/api/commission`, { cache: "no-store" });
  const body = await response.json() as { published?: boolean; privateBps?: number; businessBps?: number; capPence?: number };
  return { status: response.status, body };
}

async function createUser(email: string, password: string) {
  const createdUser = await adminClient.auth.admin.createUser({ email, password, email_confirm: true });
  if (createdUser.error || !createdUser.data.user) throw new Error("A synthetic account could not be created.");
  created.push(createdUser.data.user.id);
  return createdUser.data.user.id;
}

async function cleanup() {
  try {
    const tables = localSql("select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'commission_schedule';");
    if (tables !== "1") localFile("supabase/commission-schedule.sql");
    restoreSchedule();
  } catch {
    localFile("supabase/commission-schedule.sql");
    restoreSchedule();
  }
  if (orderIds.length) {
    localSql(`delete from public.orders where id in (${orderIds.map((id) => `'${id}'`).join(",")});`);
  }
  localSql("delete from public.orders where stripe_session_id like 'synthetic-commission-%';");
  if (productIds.length) {
    localSql(`delete from public.products where id in (${productIds.map((id) => `'${id}'`).join(",")});`);
  }
  localSql("delete from public.products where name like 'SYNTHETIC COMMISSION %';");
  const leftover = localSql("select id from auth.users where email like 'commission-%@example.invalid';");
  const ids = [...new Set([...created, ...leftover.split(/\r?\n/).filter(Boolean)])];
  if (ids.length) {
    const list = ids.map((id) => `'${id}'`).join(",");
    localSql([
      `delete from public.seller_commission_approvals where seller_id in (${list});`,
      `delete from public.commission_schedule_audit where admin_id in (${list}) or seller_id in (${list});`,
      `delete from public.admin_step_up_use where grant_id in (select id from public.admin_step_up where admin_id in (${list}));`,
      `delete from public.admin_step_up where admin_id in (${list});`,
      `delete from public.admin_users where user_id in (${list});`
    ].join("\n"));
    for (const id of ids) await adminClient.auth.admin.deleteUser(id);
  }
  restoreSchedule();
}

async function main() {
  const startOrders = Number(localSql("select count(*) from public.orders;"));
  const startSchedule = localSql("select live_private_bps || ',' || live_business_bps || ',' || proposed_private_bps || ',' || proposed_business_bps || ',' || published || ',' || cap_pence from public.commission_schedule where id = 1;");
  assert(startSchedule === "350,350,500,400,f,15000" || startSchedule === "350,350,500,400,false,15000", "The local schedule did not start at unpublished 3.5%.");

  const before = await publicCommission();
  assert(before.status === 200 && before.body.published === false && before.body.privateBps === 350 && before.body.businessBps === 350, "Public commission was not 3.5% before the administrator tests.");

  const adminId = await createUser(adminEmail, adminPassword);
  const privateId = await createUser(privateEmail, sellerPassword);
  const businessId = await createUser(businessEmail, sellerPassword);
  const buyerId = await createUser(buyerEmail, sellerPassword);
  const granted = await adminClient.from("admin_users").insert({ user_id: adminId });
  if (granted.error) throw new Error("The synthetic administrator could not be recorded.");

  const enrolledSession = await signIn(adminEmail, adminPassword);
  const enrolled = await enrolledSession.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "GrandmasterTCG", issuer: "GrandmasterTCG" });
  if (enrolled.error || !enrolled.data?.totp?.secret || !enrolled.data.id) throw new Error(enrolled.error?.message || "Local authenticator enrolment was refused.");
  const factorId = enrolled.data.id;
  const secret = enrolled.data.totp.secret;
  const elevated = await confirmAuthenticator(enrolledSession.client, factorId, secret);
  const ready = await api(elevated, "/api/admin/check");
  assert(ready.status === 200 && ready.body.admin === true && ready.body.fresh === true && ready.body.assurance === "aal2", "A confirmed administrator was not recognised.");

  const panel = await api(elevated, "/api/admin/commission");
  assert(panel.status === 200 && panel.body.published === false && panel.body.livePrivateBps === 350 && panel.body.proposedPrivateBps === 500 && panel.body.proposedBusinessBps === 400, "The commission management read did not open with the active 3.5% rates.");

  const seller = await signIn(businessEmail, sellerPassword);
  const sellerDenied = await api(seller.token, "/api/admin/commission");
  assert(sellerDenied.status === 403, "A seller opened the administrator commission read.");
  const sellerWrite = await api(seller.token, "/api/admin/commission", { method: "POST", body: JSON.stringify({ sellerId: businessId, approved: true }) });
  assert(sellerWrite.status === 403, "A seller approved their own discounted rate.");

  const noGrant = await api(elevated, "/api/admin/commission", { method: "POST", body: JSON.stringify({ proposedPrivateBps: 500, proposedBusinessBps: 400 }) });
  assert(noGrant.status === 403 && noGrant.body.code === "step_up_required", "A commission change was accepted without a fresh authenticator grant.");

  localSql(`insert into public.admin_step_up (admin_id, action, auth_at, expires_at, max_uses) values ('${adminId}', 'commission-settings', now() - interval '10 minutes', now() - interval '1 minute', 1);`);
  const expiredId = localSql(`select id from public.admin_step_up where admin_id = '${adminId}' and action = 'commission-settings' order by expires_at asc limit 1;`);
  const expired = await api(elevated, "/api/admin/commission", {
    method: "POST",
    headers: { "X-Step-Up": expiredId, "X-Step-Nonce": randomUUID().replace(/-/g, "") },
    body: JSON.stringify({ proposedPrivateBps: 510, proposedBusinessBps: 410 })
  });
  assert(expired.status === 403, "An expired authenticator grant changed the commission rates.");
  assert(localSql("select proposed_private_bps from public.commission_schedule where id = 1;") === "500", "An expired grant changed the proposed rates.");

  const savedAway = await adminPost(enrolledSession.client, factorId, secret, { proposedPrivateBps: 510, proposedBusinessBps: 410 });
  assert(savedAway.status === 200 && savedAway.body.duplicate !== true, "The proposed rates could not be saved with fresh MFA.");
  const stillLive = await publicCommission();
  assert(stillLive.body.published === false && stillLive.body.privateBps === 350, "Saving proposed rates activated them.");
  const savedBack = await adminPost(enrolledSession.client, factorId, secret, { proposedPrivateBps: 500, proposedBusinessBps: 400 });
  assert(savedBack.status === 200, "The proposed rates could not be restored to 5% and 4%.");

  const selfApprove = await adminPost(enrolledSession.client, factorId, secret, { sellerId: adminId, approved: true, note: "self" });
  assert(selfApprove.status === 403, "An administrator approved their own discounted rate.");

  const approved = await adminPost(enrolledSession.client, factorId, secret, { sellerId: businessId, approved: true, note: "synthetic local approval" });
  assert(approved.status === 200, "The synthetic business discount could not be approved.");
  const revoked = await adminPost(enrolledSession.client, factorId, secret, { sellerId: businessId, approved: false, note: "synthetic local revoke" });
  assert(revoked.status === 200, "The synthetic business discount could not be revoked.");
  const approvedAgain = await adminPost(enrolledSession.client, factorId, secret, { sellerId: businessId, approved: true, note: "synthetic local approval for activation" });
  assert(approvedAgain.status === 200, "The synthetic business discount could not be approved for the activation order.");

  const privateProduct = await adminClient.from("products").insert({
    name: "SYNTHETIC COMMISSION PRIVATE",
    game: "Pokémon",
    condition: "Near Mint (NM)",
    price_pence: 10000,
    stock: 2,
    seller_id: privateId,
    seller_name: "Synthetic Private",
    seller_business: false,
    language: "English"
  }).select("id").single();
  const businessProduct = await adminClient.from("products").insert({
    name: "SYNTHETIC COMMISSION BUSINESS",
    game: "Pokémon",
    condition: "Near Mint (NM)",
    price_pence: 10000,
    stock: 2,
    seller_id: businessId,
    seller_name: "Synthetic Business",
    seller_business: true,
    language: "English"
  }).select("id").single();
  if (privateProduct.error || !privateProduct.data || businessProduct.error || !businessProduct.data) throw new Error("A synthetic listing could not be saved.");
  productIds.push(privateProduct.data.id, businessProduct.data.id);

  const { createPendingOrder } = await import("../lib/fulfillment");
  const { readCommissionSchedule, applyOrderCommission } = await import("../lib/commission-store");
  const snapshot = await readCommissionSchedule();
  const previewLines = [
    { seller_id: privateId, seller_business: false, lineTotal: 10000, commission_pence: 0 },
    { seller_id: businessId, seller_business: true, lineTotal: 10000, commission_pence: 0 }
  ];
  const preview = await applyOrderCommission(previewLines, snapshot);
  assert(preview.commissionPence === 700, "The mixed basket was not £7.00 while 3.5% was active.");

  const beforeOrder = await createPendingOrder({
    sessionId: `synthetic-commission-before-${stamp}`,
    buyerId,
    email: buyerEmail,
    products: [
      { id: privateProduct.data.id, name: "SYNTHETIC COMMISSION PRIVATE", price_pence: 10000, stock: 2, seller_id: privateId, seller_name: "Synthetic Private", seller_business: false, condition: "Near Mint (NM)", language: "English" },
      { id: businessProduct.data.id, name: "SYNTHETIC COMMISSION BUSINESS", price_pence: 10000, stock: 2, seller_id: businessId, seller_name: "Synthetic Business", seller_business: true, condition: "Near Mint (NM)", language: "English" }
    ],
    items: [{ product_id: privateProduct.data.id, quantity: 1 }, { product_id: businessProduct.data.id, quantity: 1 }],
    commissionPence: 700,
    totalPence: 20000,
    schedule: snapshot
  });
  orderIds.push(beforeOrder);
  assert(localSql(`select commission_pence || ',' || commission_private_bps || ',' || commission_business_bps from public.orders where id = '${beforeOrder}';`) === "700,350,350", "The pre-activation synthetic order did not keep 3.5%.");

  const activated = await adminPost(enrolledSession.client, factorId, secret, { activate: true });
  assert(activated.status === 200 && activated.body.published === true, "The proposed rates could not be activated with fresh MFA.");
  const liveNow = await publicCommission();
  assert(liveNow.body.published === true && liveNow.body.privateBps === 500 && liveNow.body.businessBps === 400, "Activation did not make 5% and 4% the public rates.");

  const snapshotOrder = await createPendingOrder({
    sessionId: `synthetic-commission-snapshot-${stamp}`,
    buyerId,
    email: buyerEmail,
    products: [
      { id: privateProduct.data.id, name: "SYNTHETIC COMMISSION PRIVATE", price_pence: 10000, stock: 2, seller_id: privateId, seller_name: "Synthetic Private", seller_business: false, condition: "Near Mint (NM)", language: "English" },
      { id: businessProduct.data.id, name: "SYNTHETIC COMMISSION BUSINESS", price_pence: 10000, stock: 2, seller_id: businessId, seller_name: "Synthetic Business", seller_business: true, condition: "Near Mint (NM)", language: "English" }
    ],
    items: [{ product_id: privateProduct.data.id, quantity: 1 }, { product_id: businessProduct.data.id, quantity: 1 }],
    commissionPence: 700,
    totalPence: 20000,
    schedule: snapshot
  });
  orderIds.push(snapshotOrder);
  assert(localSql(`select commission_pence || ',' || commission_private_bps || ',' || commission_business_bps from public.orders where id = '${snapshotOrder}';`) === "700,350,350", "A checkout that started before activation did not keep £7.00.");

  const afterSnapshot = await readCommissionSchedule();
  let staleFeeBlocked = false;
  try {
    await createPendingOrder({
      sessionId: `synthetic-commission-stale-${stamp}`,
      buyerId,
      email: buyerEmail,
      products: [
        { id: privateProduct.data.id, name: "SYNTHETIC COMMISSION PRIVATE", price_pence: 10000, stock: 2, seller_id: privateId, seller_name: "Synthetic Private", seller_business: false, condition: "Near Mint (NM)", language: "English" },
        { id: businessProduct.data.id, name: "SYNTHETIC COMMISSION BUSINESS", price_pence: 10000, stock: 2, seller_id: businessId, seller_name: "Synthetic Business", seller_business: true, condition: "Near Mint (NM)", language: "English" }
      ],
      items: [{ product_id: privateProduct.data.id, quantity: 1 }, { product_id: businessProduct.data.id, quantity: 1 }],
      commissionPence: 700,
      totalPence: 20000,
      schedule: afterSnapshot
    });
  } catch (error) {
    staleFeeBlocked = error instanceof Error && error.message.includes("The commission changed before this order could be saved.");
  }
  assert(staleFeeBlocked, "An order was saved with the old commission after the active rates changed.");

  const afterLines = [
    { seller_id: privateId, seller_business: false, lineTotal: 10000, commission_pence: 0 },
    { seller_id: businessId, seller_business: true, lineTotal: 10000, commission_pence: 0 }
  ];
  const afterPreview = await applyOrderCommission(afterLines, afterSnapshot);
  assert(afterPreview.commissionPence === 900, "The mixed basket was not £9.00 after activation.");
  const afterOrder = await createPendingOrder({
    sessionId: `synthetic-commission-after-${stamp}`,
    buyerId,
    email: buyerEmail,
    products: [
      { id: privateProduct.data.id, name: "SYNTHETIC COMMISSION PRIVATE", price_pence: 10000, stock: 2, seller_id: privateId, seller_name: "Synthetic Private", seller_business: false, condition: "Near Mint (NM)", language: "English" },
      { id: businessProduct.data.id, name: "SYNTHETIC COMMISSION BUSINESS", price_pence: 10000, stock: 2, seller_id: businessId, seller_name: "Synthetic Business", seller_business: true, condition: "Near Mint (NM)", language: "English" }
    ],
    items: [{ product_id: privateProduct.data.id, quantity: 1 }, { product_id: businessProduct.data.id, quantity: 1 }],
    commissionPence: 900,
    totalPence: 20000,
    schedule: afterSnapshot
  });
  orderIds.push(afterOrder);
  assert(localSql(`select commission_pence || ',' || commission_private_bps || ',' || commission_business_bps from public.orders where id = '${afterOrder}';`) === "900,500,400", "The activation synthetic order did not save 5% and 4%.");
  assert(localSql(`select commission_pence from public.orders where id = '${beforeOrder}';`) === "700", "Activation rewrote the earlier synthetic order.");

  const duplicate = await adminPost(enrolledSession.client, factorId, secret, { activate: true });
  assert(duplicate.status === 409, "A duplicate activation was accepted.");

  restoreSchedule();
  const restored = await publicCommission();
  assert(restored.body.published === false && restored.body.privateBps === 350 && restored.body.businessBps === 350, "The local active commission was not restored to 3.5%.");
  assert(localSql(`select commission_pence || ',' || commission_private_bps from public.orders where id = '${afterOrder}';`) === "900,500", "Restoring 3.5% rewrote the activation order.");
  assert(localSql("select proposed_private_bps || ',' || proposed_business_bps || ',' || published from public.commission_schedule where id = 1;") === "500,400,false" || localSql("select proposed_private_bps || ',' || proposed_business_bps || ',' || published from public.commission_schedule where id = 1;") === "500,400,f", "Proposed rates were not left at unpublished 5% and 4%.");

  const auditSession = await confirmAuthenticator(enrolledSession.client, factorId, secret);
  const audit = await api(auditSession, "/api/admin/commission");
  const actions = Array.isArray(audit.body.audit) ? (audit.body.audit as { action?: string }[]).map((row) => row.action) : [];
  for (const action of ["configure", "approve-discount", "revoke-discount", "publish"]) {
    assert(actions.includes(action), `The audit log did not record ${action}.`);
  }
  const configureCount = Number(localSql(`select count(*) from public.commission_schedule_audit where admin_id = '${adminId}' and action = 'configure';`));
  const approveCount = Number(localSql(`select count(*) from public.commission_schedule_audit where admin_id = '${adminId}' and action = 'approve-discount';`));
  const revokeCount = Number(localSql(`select count(*) from public.commission_schedule_audit where admin_id = '${adminId}' and action = 'revoke-discount';`));
  const publishCount = Number(localSql(`select count(*) from public.commission_schedule_audit where admin_id = '${adminId}' and action = 'publish';`));
  assert(configureCount >= 2 && approveCount >= 2 && revokeCount >= 1 && publishCount === 1, "An administrator action was missing from the audit log.");

  localFile("supabase/commission-schedule-rollback.sql");
  const missing = await publicCommission();
  assert(missing.status === 200 && missing.body.published === false && missing.body.privateBps === 350 && missing.body.capPence === 15000, "The shop did not stay on 3.5% before the commission migration.");
  const missingBasket = await fetch(`${base}/api/commission`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: [{ product_id: privateProduct.data.id, quantity: 1 }] })
  });
  const missingBody = await missingBasket.json() as { commissionPence?: number };
  assert(missingBasket.status === 200 && missingBody.commissionPence === 350, "A basket did not stay on 3.5% before the commission migration.");

  localFile("supabase/commission-schedule.sql");
  restoreSchedule();
  const afterMigration = await publicCommission();
  assert(afterMigration.status === 200 && afterMigration.body.published === false && afterMigration.body.privateBps === 350 && afterMigration.body.businessBps === 350, "The shop did not stay on unpublished 3.5% after the commission migration.");
  const afterBasket = await fetch(`${base}/api/commission`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: [{ product_id: privateProduct.data.id, quantity: 1 }, { product_id: businessProduct.data.id, quantity: 1 }] })
  });
  const afterBasketBody = await afterBasket.json() as { commissionPence?: number };
  assert(afterBasket.status === 200 && afterBasketBody.commissionPence === 700, "A mixed basket did not stay on 3.5% after the commission migration.");

  const release = readFileSync("docs/commercial/commission-release.md", "utf8");
  assert(release.includes("Commit and push only the commission files after a separate deployment approval."), "The deployment sequence is missing.");
  assert(release.includes("Apply `supabase/commission-schedule.sql` only after a separate production SQL approval."), "The migration sequence is missing.");
  assert(release.includes("Leave activation until a later administrator approval."), "Activation is not kept separate from deployment.");
  assert(release.includes("restore the live rates to 350 and 350 and set `published` false before any wider rollback."), "The rollback sequence does not restore 3.5% first.");
  assert(readFileSync("lib/sealed.ts", "utf8").includes("SEALED_TRADING_OPEN = false"), "Sealed sales were opened.");

  if (keep) {
    mkdirSync("C:\\Users\\james\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\72332850-0290-4092-94b2-a9383b404b22\\files", { recursive: true });
    writeFileSync(handoff, JSON.stringify({ email: adminEmail, password: adminPassword, secret, factorId }));
  }

  const endOrders = Number(localSql("select count(*) from public.orders;"));
  assert(endOrders === startOrders + orderIds.length, "Unexpected local orders were created.");
  console.log("local administrator commission checks passed");
}

async function setupPanel() {
  const adminId = await createUser(adminEmail, adminPassword);
  const granted = await adminClient.from("admin_users").insert({ user_id: adminId });
  if (granted.error) throw new Error("The synthetic administrator could not be recorded.");
  const enrolledSession = await signIn(adminEmail, adminPassword);
  const enrolled = await enrolledSession.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "GrandmasterTCG", issuer: "GrandmasterTCG" });
  if (enrolled.error || !enrolled.data?.totp?.secret || !enrolled.data.id) throw new Error(enrolled.error?.message || "Local authenticator enrolment was refused.");
  await confirmAuthenticator(enrolledSession.client, enrolled.data.id, enrolled.data.totp.secret);
  mkdirSync("C:\\Users\\james\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\72332850-0290-4092-94b2-a9383b404b22\\files", { recursive: true });
  writeFileSync(handoff, JSON.stringify({ email: adminEmail, password: adminPassword, secret: enrolled.data.totp.secret, factorId: enrolled.data.id }));
  console.log("local administrator commission panel account ready");
}

async function run() {
  if (cleanupOnly) {
    await cleanup();
    console.log("local administrator commission cleanup passed");
    return;
  }
  await cleanup();
  if (setupOnly) {
    await setupPanel();
    return;
  }
  try {
    await main();
  } finally {
    if (!keep) await cleanup();
    else restoreSchedule();
  }
}

run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The local administrator commission check failed.");
  process.exitCode = 1;
});
