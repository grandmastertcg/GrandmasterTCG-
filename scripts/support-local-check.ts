import { spawnSync } from "child_process";
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

function envValue(name: string) {
  const line = readFileSync(".env.local", "utf8").split(/\r?\n/).find((row) => row.startsWith(`${name}=`));
  return (line ?? "").slice(name.length + 1).trim().replace(/^"|"$/g, "");
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const shop = envValue("NEXT_PUBLIC_SUPABASE_URL");
assert(shop.startsWith("http://127.0.0.1:54321") || shop.startsWith("http://localhost:54321"), "This check refuses any shop that is not the local API.");
const base = process.env.SUPPORT_CHECK_BASE || "http://127.0.0.1:3010";
assert(base.startsWith("http://127.0.0.1:") || base.startsWith("http://localhost:"), "This check refuses a remote site.");

const adminClient = createClient(shop, envValue("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const anonClient = createClient(shop, envValue("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });

const stamp = Date.now().toString(36);
const sellerEmail = `support-seller-${stamp}@example.com`;
const buyerEmail = `support-buyer-${stamp}@example.com`;
const unverifiedEmail = `support-unverified-${stamp}@example.com`;
const adminEmail = `support-admin-${stamp}@example.com`;
const sellerPassword = `Tmp-${crypto.randomUUID()}`;
const buyerPassword = `Tmp-${crypto.randomUUID()}`;
const unverifiedPassword = `Tmp-${crypto.randomUUID()}`;
const adminPassword = `Tmp-${crypto.randomUUID()}`;
const stripeId = "acct_localtest1234";
const street = "10 Synthetic Street";

const created: string[] = [];
let productId = "";
let orderId = "";
let shipmentId = "";

async function signIn(email: string, password: string) {
  const signed = await anonClient.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error(signed.error?.message || "A local account could not sign in.");
  return signed.data.session.access_token;
}

async function api(token: string | null, path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  assert(!/action_link|access_token|refresh_token|encrypted_password|sk_live_|sk_test_/i.test(text), "A support response contained a secret.");
  assert(!text.includes(street), "A support response contained the street address.");
  const body = text ? JSON.parse(text) as Record<string, unknown> : {};
  return { status: response.status, body, text };
}

async function act(token: string, action: string, userId: string, phrase: string, note = "") {
  return api(token, "/api/admin/support", { method: "POST", body: JSON.stringify({ action, userId, phrase, note }) });
}

function sandboxPayoutAccount() {
  const listed = spawnSync("stripe", ["get", "/v1/accounts", "--limit", "20", "--live=false", "--color", "off"], {
    encoding: "utf8",
    windowsHide: true
  });
  const text = `${listed.stdout || ""}\n${listed.stderr || ""}`;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (listed.status !== 0 || start < 0 || end < start) throw new Error("The Stripe sandbox accounts could not be read.");
  const body = JSON.parse(text.slice(start, end + 1)) as { data?: Array<{ id?: string; payouts_enabled?: boolean }> };
  const ready = (body.data ?? []).find((row) => row.payouts_enabled === true && typeof row.id === "string");
  if (!ready?.id) throw new Error("No Stripe sandbox account has payouts enabled.");
  return ready.id;
}

async function listingPhotos(sellerId: string) {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const front = `${sellerId}/support-front.png`;
  const back = `${sellerId}/support-back.png`;
  const uploadedFront = await adminClient.storage.from("card-photos").upload(front, png, { contentType: "image/png", upsert: true });
  const uploadedBack = await adminClient.storage.from("card-photos").upload(back, png, { contentType: "image/png", upsert: true });
  if (uploadedFront.error || uploadedBack.error) throw new Error("The synthetic listing photographs could not be stored.");
  return {
    image_url: `${shop}/storage/v1/object/public/card-photos/${front}`,
    back_image_url: `${shop}/storage/v1/object/public/card-photos/${back}`
  };
}

function removeProtectedRows(userIds: string[]) {
  if (userIds.length === 0 && !productId) return;
  const ids = userIds.map((id) => `'${id}'`).join(",");
  const userClause = ids ? `user_id in (${ids})` : "false";
  const sellerClause = ids ? `seller_id in (${ids})` : "false";
  const sql = [
    ids ? `delete from public.messages where conversation_id in (select id from public.conversations where seller_id in (${ids}) or buyer_id in (${ids}));` : "",
    ids ? `delete from public.conversations where seller_id in (${ids}) or buyer_id in (${ids});` : "",
    `delete from public.seller_support_notes where ${userClause};`,
    `delete from public.seller_support_audit where ${userClause};`,
    `delete from public.seller_account_controls where ${userClause};`,
    `delete from public.seller_profiles where ${sellerClause};`,
    `delete from public.seller_recovery where ${userClause};`,
    `delete from public.seller_payout_accounts where ${userClause};`,
    productId ? `delete from public.products where id = '${productId}';` : ""
  ].filter(Boolean).join("\n");
  const result = spawnSync("C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe", ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
    encoding: "utf8"
  });
  if (result.status !== 0) throw new Error(result.stderr || "The synthetic rows could not be removed.");
}

async function removeShopRows() {
  if (shipmentId) await adminClient.from("shipments").delete().eq("id", shipmentId);
  if (orderId) await adminClient.from("orders").delete().eq("id", orderId);
}

async function main() {
  const adminUser = await adminClient.auth.admin.createUser({ email: adminEmail, password: adminPassword, email_confirm: true, user_metadata: { display_name: "Support Admin" } });
  const sellerUser = await adminClient.auth.admin.createUser({ email: sellerEmail, password: sellerPassword, email_confirm: true, user_metadata: { display_name: "Support Seller" } });
  const buyerUser = await adminClient.auth.admin.createUser({ email: buyerEmail, password: buyerPassword, email_confirm: true, user_metadata: { display_name: "Support Buyer" } });
  const unverifiedUser = await adminClient.auth.admin.createUser({ email: unverifiedEmail, password: unverifiedPassword, email_confirm: false, user_metadata: { display_name: "Support Unverified" } });
  for (const result of [adminUser, sellerUser, buyerUser, unverifiedUser]) {
    if (result.error || !result.data.user) throw new Error(result.error?.message || "A synthetic account could not be created.");
    created.push(result.data.user.id);
  }
  const adminId = adminUser.data.user!.id;
  const sellerId = sellerUser.data.user!.id;
  const buyerId = buyerUser.data.user!.id;
  const unverifiedId = unverifiedUser.data.user!.id;
  const granted = await adminClient.from("admin_users").insert({ user_id: adminId });
  if (granted.error) throw new Error(granted.error.message);

  const profile = await adminClient.from("seller_profiles").insert({
    seller_id: sellerId,
    display_name: "Support Seller",
    slug: `support-seller-${stamp}`,
    seller_business: false,
    business_address: street,
    vacation: false
  });
  if (profile.error) throw new Error(profile.error.message);
  const product = await adminClient.from("products").insert({
    name: "Support Card",
    game: "Pokémon",
    set_name: "Support Set",
    condition: "Near Mint (NM)",
    price_pence: 250,
    stock: 2,
    active: true,
    paused: false,
    seller_id: sellerId,
    seller_name: "Support Seller",
    postage_size: "large-letter",
    bundle_size: 1
  }).select("id").single();
  if (product.error || !product.data) throw new Error(product.error?.message || "The synthetic listing could not be saved.");
  productId = product.data.id;
  const debt = await adminClient.from("seller_recovery").upsert({ user_id: sellerId, owed_pence: 250 });
  if (debt.error) throw new Error(debt.error.message);
  const order = await adminClient.from("orders").insert({
    stripe_session_id: `local-support-${stamp}`,
    customer_email: buyerEmail,
    total_pence: 250,
    status: "paid",
    buyer_id: buyerId,
    stock_adjusted: true
  }).select("id").single();
  if (order.error || !order.data) throw new Error(order.error?.message || "The synthetic order could not be saved.");
  orderId = order.data.id;
  const shipment = await adminClient.from("shipments").insert({
    order_id: orderId,
    seller_key: sellerId,
    seller_id: sellerId,
    seller_name: "Support Seller",
    carrier: "Royal Mail",
    tracking_number: "TRACKLOCAL1",
    shipped_at: new Date().toISOString(),
    proceeds_pence: 200,
    commission_pence: 9
  }).select("id").single();
  if (shipment.error || !shipment.data) throw new Error(shipment.error?.message || "The synthetic parcel could not be saved.");
  shipmentId = shipment.data.id;

  const adminToken = await signIn(adminEmail, adminPassword);
  const sellerToken = await signIn(sellerEmail, sellerPassword);
  const buyerToken = await signIn(buyerEmail, buyerPassword);

  const anonymous = await api(null, "/api/admin/support?q=Support");
  assert(anonymous.status === 401, "An anonymous visitor was not refused.");
  const sellerRead = await api(sellerToken, `/api/admin/support?user=${sellerId}`);
  const sellerChange = await act(sellerToken, "suspend", sellerId, "SUSPEND ACCOUNT", "Synthetic suspension");
  assert(sellerRead.status === 403 && sellerChange.status === 403, "An ordinary seller was not refused.");

  const byName = await api(adminToken, "/api/admin/support?q=Support%20Seller");
  const byEmail = await api(adminToken, `/api/admin/support?q=${encodeURIComponent(sellerEmail)}`);
  const byId = await api(adminToken, `/api/admin/support?q=${sellerId}`);
  assert(byName.status === 200 && byEmail.status === 200 && byId.status === 200, "Username, email and seller ID search failed.");
  const nameMatches = byName.body.matches as { userId: string; email: string }[];
  const emailMatches = byEmail.body.matches as { userId: string; email: string }[];
  const idMatches = byId.body.matches as { userId: string }[];
  assert(nameMatches.some((row) => row.userId === sellerId), "The username search missed the synthetic seller.");
  assert(emailMatches.some((row) => row.userId === sellerId) && emailMatches.every((row) => row.email.includes("***")), "The email search did not mask the address.");
  assert(idMatches.some((row) => row.userId === sellerId), "The seller ID search missed the synthetic seller.");

  const linked = await adminClient.from("seller_payout_accounts").insert({ user_id: sellerId, stripe_account_id: stripeId });
  if (linked.error) throw new Error(linked.error.message);
  const byStripe = await api(adminToken, `/api/admin/support?q=${stripeId}`);
  await adminClient.from("seller_payout_accounts").delete().eq("user_id", sellerId);
  const stripeMatches = byStripe.body.matches as { userId: string }[];
  assert(byStripe.status === 200 && stripeMatches.some((row) => row.userId === sellerId), "The Stripe account search missed the synthetic seller.");
  assert(!byStripe.text.includes(stripeId), "The search result repeated the full Stripe account ID.");

  const opened = await api(adminToken, `/api/admin/support?user=${sellerId}`);
  assert(opened.status === 200, "The administrator could not open the support record.");
  const record = opened.body.record as {
    account: { email: string; emailVerified: boolean; registeredAt: string | null; lastSignInAt: string | null; userId: string };
    seller: { type: string; addressOnFile: boolean; selling: string };
    listingReasons: string[];
    payoutReasons: string[];
    money: { debtPence: number; exposurePence: number };
    listings: { active: number; stock: number };
    sales: { tracked: boolean; proceedsPence: number }[];
    stripe: { linked: boolean };
  };
  assert(record.account.email === sellerEmail && record.account.emailVerified && Boolean(record.account.registeredAt) && Boolean(record.account.lastSignInAt), "The account diagnostics were incomplete.");
  assert(record.seller.type === "Private seller" && record.seller.addressOnFile && record.seller.selling === "open", "The seller diagnostics were incomplete.");
  assert(record.money.debtPence === 250 && record.money.exposurePence === 450, "Debt and the unsent payout were not both counted.");
  assert(record.listings.active === 1 && record.listings.stock === 2, "The listing stock was wrong.");
  assert(record.sales.some((sale) => sale.tracked && sale.proceedsPence === 200), "The parcel history was missing.");
  assert(record.listingReasons.some((reason) => /Stripe has not confirmed/i.test(reason)) && record.listingReasons.some((reason) => /unpaid/i.test(reason)), "The listing explanation missed Stripe or debt.");
  assert(record.payoutReasons.some((reason) => /does not hold a payout/i.test(reason)) === false, "An open account was described as restricted.");
  assert(record.stripe.linked === false, "Stripe was contacted for an unlinked account.");

  const verifiedEarly = await act(adminToken, "verify", unverifiedId, "RESEND VERIFICATION");
  assert(verifiedEarly.status === 200 || verifiedEarly.status === 400, "Email verification returned an unexpected result.");
  assert(!verifiedEarly.text.includes("http"), "Email verification returned a link.");
  const closedBefore = await api(buyerToken, "/api/checkout", { method: "POST", body: JSON.stringify({ items: [{ product_id: productId, quantity: 1 }] }) });
  assert(closedBefore.status === 403 && String(closedBefore.body.error).includes("Commercial trading is closed"), "Closed trading did not block checkout for an open seller.");
  assert(!closedBefore.text.includes("checkout.stripe.com"), "Closed trading created a payment.");

  const noted = await act(adminToken, "note", sellerId, "SAVE NOTE", "Synthetic support note");
  assert(noted.status === 200, "The support note was not saved.");
  const afterNote = await api(adminToken, `/api/admin/support?user=${sellerId}`);
  const notedRecord = afterNote.body.record as { notes: { body: string }[]; audit: { action: string; detail: string; admin: string; createdAt: string }[] };
  assert(notedRecord.notes.some((note) => note.body === "Synthetic support note"), "The saved note was not on the record.");
  const noteAudit = notedRecord.audit.find((entry) => entry.action === "note");
  assert(Boolean(noteAudit) && noteAudit!.admin === adminId.slice(0, 8) && noteAudit!.detail.includes("Synthetic support note"), "The note audit missed the administrator or the reason.");
  assert(Date.now() - new Date(noteAudit!.createdAt).getTime() < 10 * 60 * 1000, "The note audit had no recent timestamp.");

  const wrong = await act(adminToken, "suspend", sellerId, "suspend", "Synthetic suspension");
  assert(wrong.status === 400, "A suspension without the confirmation phrase was accepted.");
  const restricted = await act(adminToken, "restrict", sellerId, "RESTRICT SELLING", "Synthetic restriction");
  assert(restricted.status === 200, "The selling restriction was not saved.");
  const paused = await adminClient.from("products").select("paused,price_pence,stock").eq("id", productId).single();
  assert(paused.data?.paused === true && paused.data.price_pence === 250 && paused.data.stock === 2, "Restriction changed the price or the stock, or left the listing live.");
  const resumeWhileRestricted = await api(sellerToken, "/api/account/inventory/bulk", { method: "POST", body: JSON.stringify({ kind: "resume", action: "apply", ids: [productId] }) });
  assert(resumeWhileRestricted.status === 403, "A restricted seller resumed a listing.");

  const suspended = await act(adminToken, "suspend", sellerId, "SUSPEND ACCOUNT", "Synthetic suspension");
  assert(suspended.status === 200, "The suspension was not saved.");
  const suspendedRecord = await api(adminToken, `/api/admin/support?user=${sellerId}`);
  const suspendedReasons = (suspendedRecord.body.record as { payoutReasons: string[]; seller: { selling: string } });
  assert(suspendedReasons.seller.selling === "suspended" && suspendedReasons.payoutReasons.some((reason) => /does not hold a payout/i.test(reason)), "Suspension was described as holding a payout.");
  const own = await act(adminToken, "suspend", adminId, "SUSPEND ACCOUNT", "Synthetic suspension");
  assert(own.status === 400, "An administrator suspended their own account.");
  await adminClient.from("products").update({ paused: false }).eq("id", productId);
  const closedSuspended = await api(buyerToken, "/api/checkout", { method: "POST", body: JSON.stringify({ items: [{ product_id: productId, quantity: 1 }] }) });
  assert(closedSuspended.status === 403 && String(closedSuspended.body.error).includes("Commercial trading is closed"), "Closed trading did not block checkout for a suspended seller.");
  assert(!closedSuspended.text.includes("checkout.stripe.com"), "Checkout created a payment for a suspended seller.");
  const payoutAccount = sandboxPayoutAccount();
  const alreadyLinked = await adminClient.from("seller_payout_accounts").select("user_id").eq("stripe_account_id", payoutAccount).maybeSingle();
  if (alreadyLinked.data?.user_id) throw new Error("The payout-ready sandbox account is already linked.");
  const linkedReady = await adminClient.from("seller_payout_accounts").insert({ user_id: sellerId, stripe_account_id: payoutAccount });
  if (linkedReady.error) throw new Error("The sandbox payout account could not be linked.");
  const photos = await listingPhotos(sellerId);
  const debtBeforeListing = await adminClient.from("seller_recovery").select("owed_pence").eq("user_id", sellerId).single();
  const clearedDebt = await adminClient.from("seller_recovery").update({ owed_pence: 0 }).eq("user_id", sellerId);
  if (clearedDebt.error) throw new Error("The synthetic seller debt could not be cleared for the listing check.");
  const suspendedListing = await api(sellerToken, "/api/account/listings", {
    method: "POST",
    body: JSON.stringify({
      name: "Suspended Card",
      game: "Pokémon",
      set_name: "Support Set",
      card_number: "1/100",
      condition: "Near Mint (NM)",
      price: "2.50",
      stock: 1,
      language: "English",
      seller_business: "private",
      ...photos
    })
  });
  const restoredDebt = await adminClient.from("seller_recovery").update({ owed_pence: debtBeforeListing.data?.owed_pence ?? 250 }).eq("user_id", sellerId);
  if (restoredDebt.error) throw new Error("The synthetic seller debt could not be restored.");
  assert(suspendedListing.status === 403 && /suspended/i.test(String(suspendedListing.body.error)), `A suspended seller created a new listing. ${suspendedListing.status} ${String(suspendedListing.body.error ?? "")}`);
  await adminClient.from("seller_payout_accounts").delete().eq("user_id", sellerId);
  await adminClient.storage.from("card-photos").remove([`${sellerId}/support-front.png`, `${sellerId}/support-back.png`]);
  const tracked = await api(sellerToken, `/api/account/shipments/${shipmentId}`, { method: "POST", body: JSON.stringify({ action: "ship", carrier: "Royal Mail", trackingNumber: "TRACKLOCAL2" }) });
  assert(tracked.status === 200, "A suspended seller could not update tracking on an existing parcel.");
  const storedTracking = await adminClient.from("shipments").select("tracking_number,refunded_at,transfer_id").eq("id", shipmentId).single();
  assert(storedTracking.data?.tracking_number === "TRACKLOCAL2" && !storedTracking.data.refunded_at && !storedTracking.data.transfer_id, "Tracking was not saved, or the parcel was refunded or paid.");
  const conversation = await api(buyerToken, "/api/account/messages", { method: "POST", body: JSON.stringify({ action: "open-seller", slug: `support-seller-${stamp}` }) });
  assert(conversation.status === 200 || (conversation.status === 503 && /not ready/i.test(String(conversation.body.error))), "A buyer could not contact a suspended seller.");

  await adminClient.from("products").update({ paused: true }).eq("id", productId);
  const restored = await act(adminToken, "restore", sellerId, "RESTORE SELLING");
  assert(restored.status === 200, "Selling was not restored.");
  const afterRestore = await adminClient.from("products").select("paused").eq("id", productId).single();
  const debtAfter = await adminClient.from("seller_recovery").select("owed_pence").eq("user_id", sellerId).single();
  const controlAfter = await adminClient.from("seller_account_controls").select("selling,reason,updated_by").eq("user_id", sellerId).single();
  assert(afterRestore.data?.paused === true, "Restore put the listing back on sale.");
  assert(debtAfter.data?.owed_pence === 250, "Restore changed the seller debt.");
  assert(controlAfter.data?.selling === "open" && controlAfter.data.updated_by === adminId, "Restore did not keep the administrator on the control row.");
  const createAfterRestore = await api(sellerToken, "/api/account/listings", { method: "POST", body: JSON.stringify({ name: "Another Card", game: "Pokémon", set_name: "Support Set", condition: "Near Mint (NM)", price: "2.50", stock: 1 }) });
  assert(createAfterRestore.status === 400 && /Stripe/i.test(String(createAfterRestore.body.error)), "Restore let the seller list without Stripe verification.");
  const auditRows = await adminClient.from("seller_support_audit").select("admin_id,action,detail,created_at").eq("user_id", sellerId).order("created_at", { ascending: false });
  const suspendAudit = (auditRows.data ?? []).find((row) => row.action === "suspend");
  const restoreAudit = (auditRows.data ?? []).find((row) => row.action === "restore");
  assert(suspendAudit?.admin_id === adminId && suspendAudit.detail.includes("Synthetic suspension") && suspendAudit.created_at, "The suspension audit missed the administrator, reason or time.");
  assert(restoreAudit?.admin_id === adminId && /Stripe verification, seller debt and payout rules/i.test(restoreAudit.detail), "The restore audit did not record that the financial rules stayed in place.");

  const fulfillment = readFileSync("lib/fulfillment.ts", "utf8");
  const refundRoute = readFileSync("app/api/admin/refunds/[id]/route.ts", "utf8");
  const shipRoute = readFileSync("app/api/account/shipments/[id]/route.ts", "utf8");
  assert(!fulfillment.includes("payoutHeld") && !fulfillment.includes("seller_account_controls"), "A payout now depends on the selling suspension.");
  assert(!refundRoute.includes("sellingBlocked") && !shipRoute.includes("sellingBlocked"), "Refunds or parcel updates consult the selling suspension.");

  const recoveryAdmin = await adminClient.auth.admin.createUser({ email: `support-recovery-${stamp}@example.com`, password: adminPassword, email_confirm: true });
  if (recoveryAdmin.error || !recoveryAdmin.data.user) throw new Error(recoveryAdmin.error?.message || "The recovery administrator could not be created.");
  created.push(recoveryAdmin.data.user.id);
  const recoveryGrant = await adminClient.from("admin_users").insert({ user_id: recoveryAdmin.data.user.id });
  if (recoveryGrant.error) throw new Error(recoveryGrant.error.message);
  const recoveryToken = await signIn(`support-recovery-${stamp}@example.com`, adminPassword);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const sent = await act(recoveryToken, "recovery", sellerId, "SEND RECOVERY");
    assert(sent.status === 200 || sent.status === 400, "Password recovery returned an unexpected result.");
    assert(!sent.text.includes("http"), "Password recovery returned a link.");
  }
  const limitedRecovery = await act(recoveryToken, "recovery", sellerId, "SEND RECOVERY");
  assert(limitedRecovery.status === 429, "A fourth password recovery in an hour was allowed.");
  const stillOwes = await adminClient.from("seller_recovery").select("owed_pence").eq("user_id", sellerId).single();
  assert(stillOwes.data?.owed_pence === 250, "A support message changed the seller debt.");

  console.log("local seller support checks passed");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "The local support check failed.");
  process.exitCode = 1;
}).finally(async () => {
  await removeShopRows();
  removeProtectedRows(created);
  for (const userId of created) {
    await adminClient.from("seller_recovery").delete().eq("user_id", userId);
    await adminClient.from("seller_payout_accounts").delete().eq("user_id", userId);
    await adminClient.from("seller_profiles").delete().eq("seller_id", userId);
    await adminClient.from("seller_account_controls").delete().eq("user_id", userId);
    await adminClient.from("seller_support_notes").delete().eq("user_id", userId);
    await adminClient.from("seller_support_audit").delete().eq("user_id", userId);
    await adminClient.from("admin_users").delete().eq("user_id", userId);
    await adminClient.auth.admin.deleteUser(userId);
  }
});
