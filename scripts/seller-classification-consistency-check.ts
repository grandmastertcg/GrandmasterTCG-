import { spawnSync } from "child_process";
import { randomUUID } from "crypto";
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { commissionRefundShare, sellerRateBps } from "../lib/commission";
import { checkoutSellerBusiness, classifySeller, listingMatchesShop } from "../lib/seller-classification";

function envValue(name: string) {
  const line = readFileSync(".env.local", "utf8").split(/\r?\n/).find((row) => row.startsWith(`${name}=`));
  return (line ?? "").slice(name.length + 1).trim().replace(/^"|"$/g, "");
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const shopUrl = envValue("NEXT_PUBLIC_SUPABASE_URL");
assert(shopUrl.startsWith("http://127.0.0.1:54321") || shopUrl.startsWith("http://localhost:54321"), "This check refuses any shop that is not the local API.");
const base = "http://127.0.0.1:3025";
const psql = "C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe";
const adminClient = createClient(shopUrl, envValue("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const anonClient = createClient(shopUrl, envValue("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });

const stamp = Date.now().toString(36);
const privateEmail = `classify-private-${stamp}@example.test`;
const businessEmail = `classify-business-${stamp}@example.test`;
const otherEmail = `classify-other-${stamp}@example.test`;
const adminEmail = `classify-admin-${stamp}@example.test`;
const privatePassword = `Tmp-${randomUUID()}`;
const businessPassword = `Tmp-${randomUUID()}`;
const otherPassword = `Tmp-${randomUUID()}`;
const adminPassword = `Tmp-${randomUUID()}`;
const created: string[] = [];
const listingIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const mixedSeller = randomUUID();

function sql(statement: string) {
  const result = spawnSync(psql, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", statement], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8", PGSSLMODE: "disable" },
    encoding: "utf8"
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "The local database command failed.");
  return (result.stdout || "").trim();
}

async function signIn(email: string, password: string) {
  const signed = await anonClient.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error("A local account could not sign in.");
  return signed.data.session.access_token;
}

async function api(token: string | null, path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  assert(!/access_token|refresh_token|sk_live_|sk_test_|service_role/i.test(text), "A response contained a secret.");
  let body: Record<string, unknown> = {};
  try { body = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { body = { text }; }
  return { status: response.status, body, text };
}

async function createUser(email: string, password: string) {
  const createdUser = await adminClient.auth.admin.createUser({ email, password, email_confirm: true });
  if (createdUser.error || !createdUser.data.user) throw new Error("A local synthetic account could not be created.");
  created.push(createdUser.data.user.id);
  return createdUser.data.user.id;
}

function restore() {
  sql(`
    delete from public.order_items where product_name like 'SYNTHETIC CONSISTENCY%';
    delete from public.orders where stripe_session_id like 'cs_consistency_%';
    delete from public.products where id in ('${listingIds.join("','")}') or name like 'SYNTHETIC CONSISTENCY%';
    delete from public.seller_profiles where slug like 'classify-consistency-%';
    delete from public.seller_commission_approvals where note = 'synthetic classification consistency check';
    delete from public.admin_users where user_id in (select id from auth.users where email like 'classify-%@example.test');
  `);
}

async function cleanupUsers() {
  for (const id of created) await adminClient.auth.admin.deleteUser(id);
}

async function main() {
  restore();
  const ordersBefore = sql("select count(*) from public.orders");
  const itemsBefore = sql("select count(*) from public.order_items");
  const historical = sql("select coalesce(sum(commission_pence),0)::text || ':' || coalesce(sum(unit_price_pence * quantity),0)::text from public.order_items");
  const historicalKinds = sql("select count(*) from public.order_items where seller_kind is not null");
  const approvalsBefore = sql("select count(*) from public.seller_commission_approvals where approved is true");
  const ratesBefore = sql("select live_private_bps::text || ':' || live_business_bps::text || ':' || published::text || ':' || cap_pence::text from public.commission_schedule");

  const privateId = await createUser(privateEmail, privatePassword);
  const businessId = await createUser(businessEmail, businessPassword);
  const otherId = await createUser(otherEmail, otherPassword);
  const adminId = await createUser(adminEmail, adminPassword);
  sql(`insert into public.admin_users (user_id) values ('${adminId}') on conflict do nothing`);

  sql(`
    insert into public.seller_profiles (seller_id, display_name, slug, seller_business, business_legal_name, business_address, business_contact)
    values
      ('${privateId}', 'Consistency Private', 'classify-consistency-private-${stamp}', false, null, null, null),
      ('${businessId}', 'Consistency Business', 'classify-consistency-business-${stamp}', true, 'Consistency Cards Ltd', '1 Consistency Street', 'trade-consistency@example.invalid'),
      ('${otherId}', 'Consistency Other', 'classify-consistency-other-${stamp}', false, null, null, null);
    insert into public.products (id, name, game, condition, price_pence, stock, active, paused, seller_id, seller_name, seller_business, language, postage_size, bundle_size, business_legal_name, business_address, business_contact)
    values
      ('${listingIds[0]}', 'SYNTHETIC CONSISTENCY PRIVATE', 'Pokemon', 'Near Mint (NM)', 200, 2, true, false, '${privateId}', 'Consistency Private', false, 'English', 'large-letter', 1, null, null, null),
      ('${listingIds[1]}', 'SYNTHETIC CONSISTENCY BUSINESS', 'Pokemon', 'Near Mint (NM)', 400, 2, true, false, '${businessId}', 'Consistency Business', true, 'English', 'large-letter', 1, 'Consistency Cards Ltd', '1 Consistency Street', 'trade-consistency@example.invalid'),
      ('${listingIds[2]}', 'SYNTHETIC CONSISTENCY CONFLICT', 'Pokemon', 'Near Mint (NM)', 300, 2, true, false, '${privateId}', 'Consistency Private', true, 'English', 'large-letter', 1, 'Should Not Publish', 'Hidden Address 99', 'hidden@example.invalid'),
      ('${listingIds[3]}', 'SYNTHETIC CONSISTENCY OTHER', 'Pokemon', 'Near Mint (NM)', 250, 2, true, false, '${otherId}', 'Consistency Other', false, 'English', 'large-letter', 1, null, null, null);
  `);

  const privateToken = await signIn(privateEmail, privatePassword);
  const businessToken = await signIn(businessEmail, businessPassword);
  const otherToken = await signIn(otherEmail, otherPassword);
  const adminToken = await signIn(adminEmail, adminPassword);

  const privateShop = await api(privateToken, "/api/account/shop");
  const businessShop = await api(businessToken, "/api/account/shop");
  const privateCommission = await api(privateToken, "/api/account/commission");
  const businessCommission = await api(businessToken, "/api/account/commission");
  assert(privateShop.status === 200 && (privateShop.body.classification as { kind?: string; conflict?: boolean })?.kind === "private", "Shop settings used the private classification.");
  assert((privateShop.body.classification as { conflict?: boolean })?.conflict === true, "Shop settings flagged the existing listing conflict.");
  assert(businessShop.status === 200 && (businessShop.body.classification as { kind?: string })?.kind === "business", "Shop settings used the business classification.");
  assert(privateCommission.status === 200 && privateCommission.body.sellerKind === "private" && privateCommission.body.discountApproved === false, "A private shop stayed private without a discount approval.");
  assert(businessCommission.status === 200 && businessCommission.body.sellerKind === "business" && businessCommission.body.discountApproved === false, "An unverified business shop stayed a business without a discount approval.");
  assert(privateCommission.body.rateBps === 350 && businessCommission.body.rateBps === 350, "Live commission stayed 3.5% for private and unverified business shops.");

  sql(`
    insert into public.seller_commission_approvals (seller_id, approved, approved_at, note)
    values ('${businessId}', true, now(), 'synthetic classification consistency check')
    on conflict (seller_id) do update set approved = true, approved_at = now(), note = 'synthetic classification consistency check';
  `);
  const approvedCommission = await api(businessToken, "/api/account/commission");
  assert(approvedCommission.body.sellerKind === "business" && approvedCommission.body.discountApproved === true, "Discount approval stayed separate from legal classification.");
  assert(approvedCommission.body.rateBps === 350, "An approved business shop stayed on the live 3.5% rate.");
  assert(sellerRateBps({ sellerBusiness: true, discountedApproved: true, privateBps: 500, businessBps: 400 }) === 400, "A published discount would still need both business classification and approval.");
  assert(sellerRateBps({ sellerBusiness: false, discountedApproved: true, privateBps: 500, businessBps: 400 }) === 500, "Discount approval does not turn a private shop into a business rate.");

  const privateListings = await api(privateToken, "/api/account/listings");
  assert(privateListings.status === 200 && (privateListings.body.classification as { conflict?: boolean })?.conflict === true, "Listing management flagged the existing conflict.");
  const storedConflict = sql(`select seller_business from public.products where id = '${listingIds[2]}'`);
  assert(storedConflict === "t", "The existing conflicting listing was not rewritten.");

  const conflictPatch = await api(privateToken, `/api/account/listings/${listingIds[0]}`, {
    method: "PATCH",
    body: JSON.stringify({ price: "2.00", stock: 2, condition: "Near Mint (NM)", seller_business: "business", business_legal_name: "Consistency Cards Ltd", business_address: "1 Consistency Street", business_contact: "trade-consistency@example.invalid" })
  });
  assert(conflictPatch.status === 400, "A private shop could not change a listing to business.");
  const keepConflict = await api(privateToken, `/api/account/listings/${listingIds[2]}`, {
    method: "PATCH",
    body: JSON.stringify({ price: "3.10", stock: 2, condition: "Near Mint (NM)", seller_business: "business", business_legal_name: "Should Not Publish", business_address: "Hidden Address 99", business_contact: "hidden@example.invalid" })
  });
  assert(keepConflict.status === 200, "An existing conflicting listing could still be edited without being rewritten to the shop type.");
  assert(sql(`select seller_business from public.products where id = '${listingIds[2]}'`) === "t", "Editing a conflicting listing did not automatically reclassify it.");

  const isolated = await api(otherToken, `/api/account/listings/${listingIds[0]}`, {
    method: "PATCH",
    body: JSON.stringify({ price: "9.00", stock: 1, condition: "Near Mint (NM)", seller_business: "private" })
  });
  assert(isolated.status === 404, "Another seller could not change this listing.");
  const isolatedShop = await api(otherToken, "/api/account/shop");
  assert((isolatedShop.body.shop as { display_name?: string } | null)?.display_name === "Consistency Other", "Shop settings stayed isolated to the signed-in account.");
  const otherListings = await api(otherToken, "/api/account/listings");
  const otherIds = Array.isArray(otherListings.body.listings) ? (otherListings.body.listings as Array<{ id: string }>).map((row) => row.id) : [];
  assert(!otherIds.includes(listingIds[0]) && !otherIds.includes(listingIds[1]), "Listing management stayed isolated to the signed-in account.");

  const shopSave = await api(privateToken, "/api/account/shop", {
    method: "PATCH",
    body: JSON.stringify({
      displayName: "Consistency Private",
      description: "",
      imageUrl: "",
      imageRight: false,
      sellerBusiness: false,
      businessLegalName: "",
      businessAddress: "",
      businessContact: ""
    })
  });
  assert(shopSave.status === 200 && (shopSave.body.classification as { conflict?: boolean })?.conflict === true, "Saving shop settings warned about the existing conflict.");
  assert(sql(`select seller_business from public.products where id = '${listingIds[2]}'`) === "t", "Saving shop settings did not rewrite the conflicting listing.");

  const mixedQuote = await api(null, "/api/commission", {
    method: "POST",
    body: JSON.stringify({ items: [{ product_id: listingIds[0], quantity: 1 }, { product_id: listingIds[1], quantity: 1 }] })
  });
  assert(mixedQuote.status === 200 && mixedQuote.body.commissionPence === 21, "A mixed private and business basket used the live 3.5% fee.");
  const conflictQuote = await api(null, "/api/commission", {
    method: "POST",
    body: JSON.stringify({ items: [{ product_id: listingIds[2], quantity: 1 }] })
  });
  assert(conflictQuote.status === 200 && conflictQuote.body.commissionPence === 11, "A conflicting listing used the private shop classification for the basket quote.");

  sql(`update public.seller_profiles set seller_business = true, business_legal_name = 'Consistency Cards Ltd', business_address = '1 Consistency Street', business_contact = 'trade-consistency@example.invalid' where seller_id = '${privateId}'`);
  const afterChange = await api(privateToken, "/api/account/commission");
  const afterQuote = await api(null, "/api/commission", {
    method: "POST",
    body: JSON.stringify({ items: [{ product_id: listingIds[0], quantity: 1 }] })
  });
  assert(afterChange.body.sellerKind === "business", "A concurrent shop classification change was visible on the next commission read.");
  assert(afterQuote.status === 200 && afterQuote.body.commissionPence === 7, "The next basket quote used the updated shop classification.");
  sql(`update public.seller_profiles set seller_business = false, business_legal_name = null, business_address = null, business_contact = null where seller_id = '${privateId}'`);

  const unsignedAdmin = await api(null, "/api/admin/classification");
  const sellerAdmin = await api(privateToken, "/api/admin/classification");
  const adminReview = await api(adminToken, "/api/admin/classification");
  assert(unsignedAdmin.status === 401 && sellerAdmin.status === 403, "The classification review list stayed closed to visitors and sellers.");
  assert(adminReview.status === 200, "An administrator could load the classification review list.");
  const conflicts = Array.isArray(adminReview.body.conflicts) ? adminReview.body.conflicts as Array<{ sellerId: string }> : [];
  assert(conflicts.some((row) => row.sellerId === privateId), "The existing conflict was flagged for administrator review.");
  assert(!adminReview.text.includes("Hidden Address 99") && !adminReview.text.includes("hidden@example.invalid") && !adminReview.text.includes("Should Not Publish"), "The review list did not publish private identity.");
  assert(sql(`select seller_business from public.products where id = '${listingIds[2]}'`) === "t", "Administrator review did not rewrite the conflicting listing.");

  const supportDenied = await api(privateToken, `/api/admin/support?user=${privateId}`);
  assert(supportDenied.status === 403, "A seller could not open a support record.");

  process.env.NEXT_PUBLIC_SUPABASE_URL = shopUrl;
  process.env.SUPABASE_SERVICE_ROLE_KEY = envValue("SUPABASE_SERVICE_ROLE_KEY");
  const { createPendingOrder } = await import("../lib/fulfillment");
  const sessionId = `cs_consistency_${stamp}`;
  await createPendingOrder({
    sessionId,
    buyerId: otherId,
    email: otherEmail,
    products: [
      { id: listingIds[0], name: "SYNTHETIC CONSISTENCY PRIVATE", price_pence: 200, stock: 2, seller_id: privateId, seller_name: "Consistency Private", seller_business: false, condition: "Near Mint (NM)", language: "English" },
      { id: listingIds[1], name: "SYNTHETIC CONSISTENCY BUSINESS", price_pence: 400, stock: 2, seller_id: businessId, seller_name: "Consistency Business", seller_business: true, condition: "Near Mint (NM)", language: "English" }
    ],
    items: [{ product_id: listingIds[0], quantity: 1 }, { product_id: listingIds[1], quantity: 1 }],
    commissionPence: 21,
    totalPence: 600
  });
  const savedKinds = sql(`select string_agg(seller_kind, ',' order by product_name) from public.order_items where product_name like 'SYNTHETIC CONSISTENCY%'`);
  assert(savedKinds === "business,private", "A new pending order saved the shared seller classification.");
  sql(`update public.seller_profiles set seller_business = true, business_legal_name = 'Consistency Cards Ltd', business_address = '1 Consistency Street', business_contact = 'trade-consistency@example.invalid' where seller_id = '${privateId}'`);
  assert(sql(`select seller_kind from public.order_items where product_id = '${listingIds[0]}' and product_name like 'SYNTHETIC CONSISTENCY%'`) === "private", "A later classification change did not rewrite the saved order classification.");
  sql(`update public.seller_profiles set seller_business = false, business_legal_name = null, business_address = null, business_contact = null where seller_id = '${privateId}'`);

  const storedCommission = Number(sql("select commission_pence from public.order_items where commission_pence is not null order by id limit 1") || "0");
  const storedGoods = Number(sql("select unit_price_pence * quantity from public.order_items where commission_pence is not null order by id limit 1") || "0");
  const refundShare = commissionRefundShare(storedCommission, storedGoods, storedGoods);
  assert(refundShare === storedCommission, "A refund used the commission stored on the historical order.");
  assert(sql("select coalesce(sum(commission_pence),0)::text || ':' || coalesce(sum(unit_price_pence * quantity),0)::text from public.order_items where product_name not like 'SYNTHETIC CONSISTENCY%'") === historical, "Historical commission calculations stayed unchanged.");
  assert(sql("select count(*) from public.order_items where seller_kind is not null and product_name not like 'SYNTHETIC CONSISTENCY%'") === historicalKinds, "Historical order items were not backfilled.");

  const checkout = await api(null, "/api/checkout", { method: "POST", body: JSON.stringify({ items: [{ product_id: listingIds[0], quantity: 1 }] }) });
  assert(checkout.status === 403, "Checkout stayed closed.");
  const liveRates = await api(null, "/api/commission");
  assert(liveRates.body.published === false && liveRates.body.privateBps === 350 && liveRates.body.businessBps === 350 && liveRates.body.capPence === 15000, "Live commission stayed unpublished 3.5% with the £150 cap.");

  const unresolved = classifySeller({ profileBusiness: null, listingFlags: [true, false] });
  assert(unresolved.kind === "unresolved" && checkoutSellerBusiness(unresolved.kind) === false, "Mixed listings with no profile stayed unresolved.");
  assert(listingMatchesShop("private", true) === false, "A new listing cannot conflict with a private shop.");
  void mixedSeller;

  restore();
  assert(sql("select count(*) from public.orders") === ordersBefore, "The consistency fixtures did not leave extra orders.");
  assert(sql("select count(*) from public.order_items") === itemsBefore, "The consistency fixtures did not leave extra order items.");
  assert(sql("select count(*) from public.seller_commission_approvals where approved is true") === approvalsBefore, "Commission approvals were restored.");
  assert(sql("select live_private_bps::text || ':' || live_business_bps::text || ':' || published::text || ':' || cap_pence::text from public.commission_schedule") === ratesBefore, "Financial commission settings were unchanged.");
  console.log("seller-classification-consistency-check passed");
}

main()
  .catch((error) => {
    try { restore(); } catch { /* restore already attempted */ }
    console.error(error instanceof Error ? error.message : "The consistency check failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    try { restore(); } catch { /* restore already attempted */ }
    await cleanupUsers();
  });
