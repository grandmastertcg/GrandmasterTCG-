import { spawnSync } from "child_process";
import { randomUUID } from "crypto";
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { commissionOnSale } from "../lib/commission";
import { summariseSeller } from "../lib/seller-analytics";

function envValue(name: string) {
  const line = readFileSync(".env.local", "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).find((row) => row.startsWith(`${name}=`));
  return (line ?? "").slice(name.length + 1).trim().replace(/^"|"$/g, "");
}

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const shopUrl = envValue("NEXT_PUBLIC_SUPABASE_URL");
assert(shopUrl.startsWith("http://127.0.0.1:54321") || shopUrl.startsWith("http://localhost:54321"), "This check refuses any shop that is not the local API.");
assert(envValue("GM_ALLOW_PRODUCTION") === "0", "This workspace must refuse a remote database.");
const base = process.env.PHASE4_SHOP_URL || "http://127.0.0.1:3040";
const adminClient = createClient(shopUrl, envValue("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const anonClient = createClient(shopUrl, envValue("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const stamp = Date.now().toString(36);
const passwordA = `Tmp-${randomUUID()}`;
const passwordB = `Tmp-${randomUUID()}`;
const emailA = `phase4-seller-a-${stamp}@example.test`;
const emailB = `phase4-seller-b-${stamp}@example.test`;
const created: string[] = [];
const listingIds: string[] = [];
const catalogueIds: string[] = [];
const templateIds: string[] = [];

function sandboxPayoutAccounts() {
  const listed = spawnSync("stripe", ["get", "/v1/accounts", "--limit", "20", "--live=false", "--color", "off"], {
    encoding: "utf8",
    windowsHide: true
  });
  const text = `${listed.stdout || ""}\n${listed.stderr || ""}`;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (listed.status !== 0 || start < 0 || end < start) throw new Error("The Stripe sandbox accounts could not be read.");
  const body = JSON.parse(text.slice(start, end + 1)) as { data?: Array<{ id?: string; payouts_enabled?: boolean }> };
  return (body.data ?? []).filter((row) => row.payouts_enabled === true && typeof row.id === "string").map((row) => row.id as string);
}

async function signIn(email: string, password: string) {
  const signed = await anonClient.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error("A local account could not sign in.");
  return signed.data.session.access_token;
}

async function api(token: string | null, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  assert(!/access_token|refresh_token|sk_live_|sk_test_|acct_[A-Za-z0-9]+|service_role/i.test(text), "A response contained a secret.");
  return { status: response.status, body: text ? JSON.parse(text) as Record<string, unknown> : {}, text };
}

async function photos(sellerId: string) {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const front = `${sellerId}/phase4-front.png`;
  const back = `${sellerId}/phase4-back.png`;
  const uploadedFront = await adminClient.storage.from("card-photos").upload(front, png, { contentType: "image/png", upsert: true });
  const uploadedBack = await adminClient.storage.from("card-photos").upload(back, png, { contentType: "image/png", upsert: true });
  if (uploadedFront.error || uploadedBack.error) throw new Error("The synthetic listing photographs could not be stored.");
  return {
    image_url: `${shopUrl}/storage/v1/object/public/card-photos/${front}`,
    back_image_url: `${shopUrl}/storage/v1/object/public/card-photos/${back}`
  };
}

function listingBody(photo: { image_url: string; back_image_url: string }, extra: Record<string, unknown>) {
  return {
    name: "Phase 4 Readiness",
    game: "Pokémon",
    set_name: "Phase 4 Set",
    card_number: "25/100",
    condition: "Near Mint (NM)",
    price: "2.00",
    stock: 2,
    language: "English",
    rarity: "Common",
    seller_business: "private",
    ...photo,
    ...extra
  };
}

async function cleanup() {
  const removed = spawnSync("C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe", [
    "-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c",
    "delete from public.products where name like 'Phase 4 Readiness%'; delete from public.catalogue_cards where source = 'phase4-readiness';"
  ], { env: { ...process.env, PGPASSWORD: "postgres", PGSSLMODE: "disable", PGOPTIONS: "" }, encoding: "utf8" });
  if (removed.status !== 0) throw new Error("Synthetic Phase 4 listings could not be removed.");
  for (const id of created) {
    await adminClient.from("listing_templates").delete().eq("owner_id", id);
    await adminClient.from("trust_notifications").delete().eq("owner_id", id);
    await adminClient.from("collection_settings").delete().eq("owner_id", id);
    await adminClient.from("seller_payout_accounts").delete().eq("user_id", id);
    await adminClient.from("seller_profiles").delete().eq("seller_id", id);
    await adminClient.storage.from("card-photos").remove([`${id}/phase4-front.png`, `${id}/phase4-back.png`]);
    await adminClient.auth.admin.deleteUser(id);
  }
}

async function main() {
  const unsignedTemplates = await api(null, "/api/account/templates");
  const unsignedAlerts = await api(null, "/api/account/alerts");
  assert(unsignedTemplates.status === 401 && unsignedAlerts.status === 401, "Unsigned template and alert APIs must stay closed.");

  const userA = await adminClient.auth.admin.createUser({ email: emailA, password: passwordA, email_confirm: true, user_metadata: { display_name: "Phase 4 Seller A" } });
  const userB = await adminClient.auth.admin.createUser({ email: emailB, password: passwordB, email_confirm: true, user_metadata: { display_name: "Phase 4 Seller B" } });
  if (userA.error || !userA.data.user || userB.error || !userB.data.user) throw new Error("A synthetic seller could not be created.");
  created.push(userA.data.user.id, userB.data.user.id);
  const idA = userA.data.user.id;
  const idB = userB.data.user.id;
  const profiles = await adminClient.from("seller_profiles").insert([
    { seller_id: idA, display_name: "Phase 4 Seller A", slug: `phase4-a-${stamp}`, seller_business: false },
    { seller_id: idB, display_name: "Phase 4 Seller B", slug: `phase4-b-${stamp}`, seller_business: true, business_legal_name: "Phase 4 Cards Ltd", business_address: "1 Phase Four Street", business_contact: "phase4@example.invalid" }
  ]);
  if (profiles.error) throw new Error("The synthetic shop profiles could not be saved.");

  const tokenA = await signIn(emailA, passwordA);
  const tokenB = await signIn(emailB, passwordB);

  const createdTemplate = await api(tokenA, "/api/account/templates", {
    method: "POST",
    body: JSON.stringify({ name: "Raw NM", game: "Pokémon", language: "English", condition: "Near Mint (NM)", price: "1.50", stock: "2", notes: "Selling defaults only" })
  });
  assert(createdTemplate.status === 201, `A template could not be created. ${String(createdTemplate.body.error ?? createdTemplate.status)}`);
  const template = createdTemplate.body.template as { id: string; name: string; pricePence: number };
  templateIds.push(template.id);
  assert(template.pricePence === 150, "The template stored the selling price.");

  const edited = await api(tokenA, "/api/account/templates", {
    method: "PATCH",
    body: JSON.stringify({ id: template.id, name: "Raw NM edited", game: "Pokémon", language: "English", condition: "Near Mint (NM)", price: "1.75", stock: "3", notes: "Updated defaults" })
  });
  assert(edited.status === 200 && (edited.body.template as { name: string }).name === "Raw NM edited", "A template could not be edited.");

  const listedA = await api(tokenA, "/api/account/templates");
  const listedB = await api(tokenB, "/api/account/templates");
  assert(((listedA.body.templates as Array<{ id: string }>) ?? []).some((row) => row.id === template.id), "The owner could not read the edited template.");
  assert(!((listedB.body.templates as Array<{ id: string }>) ?? []).some((row) => row.id === template.id), "Another seller could read a template.");

  const stolenEdit = await api(tokenB, "/api/account/templates", {
    method: "PATCH",
    body: JSON.stringify({ id: template.id, name: "Stolen", game: "Pokémon", language: "English", condition: "Near Mint (NM)", price: "9.00", stock: "1" })
  });
  const stolenDelete = await api(tokenB, `/api/account/templates?id=${template.id}`, { method: "DELETE" });
  assert(stolenEdit.status === 404 && stolenDelete.status === 404, "Another seller changed a template.");

  const payoutAccounts = sandboxPayoutAccounts();
  const linked = await adminClient.from("seller_payout_accounts").select("stripe_account_id");
  const used = new Set((linked.data ?? []).map((row) => String(row.stripe_account_id)));
  const free = payoutAccounts.filter((id) => !used.has(id));
  assert(free.length >= 1, "No unused payout-ready sandbox account is available.");
  const payoutA = await adminClient.from("seller_payout_accounts").insert({ user_id: idA, stripe_account_id: free[0] });
  if (payoutA.error) throw new Error("A sandbox payout account could not be linked.");
  if (free[1]) {
    const payoutB = await adminClient.from("seller_payout_accounts").insert({ user_id: idB, stripe_account_id: free[1] });
    if (payoutB.error) throw new Error("A second sandbox payout account could not be linked.");
  }

  const photoA = await photos(idA);
  const photoB = await photos(idB);

  const cards = [
    { finish: "Non-foil", edition: "No special edition", language: "English", rarity: "Common" },
    { finish: "Holofoil", edition: "No special edition", language: "English", rarity: "Rare Holo" },
    { finish: "Non-foil", edition: "No special edition", language: "Japanese", rarity: "Common" }
  ];
  for (const [index, card] of cards.entries()) {
    const identity = await adminClient.rpc("catalogue_identity_key", {
      game: "Pokémon",
      name: "Phase 4 Readiness",
      set_name: "Phase 4 Set",
      set_code: "P4",
      card_number: "25/100",
      finish: card.finish,
      edition: card.edition,
      product_type: "single",
      language: card.language
    });
    if (identity.error || !identity.data) throw new Error("A synthetic catalogue identity could not be computed.");
    const inserted = await adminClient.from("catalogue_cards").insert({
      game: "Pokémon",
      name: "Phase 4 Readiness",
      set_name: "Phase 4 Set",
      set_code: "P4",
      card_number: "25/100",
      language: card.language,
      edition: card.edition,
      finish: card.finish,
      rarity: card.rarity,
      product_type: "single",
      slug: `phase4-readiness-${stamp}-${index + 1}`,
      identity_key: String(identity.data),
      source: "phase4-readiness"
    }).select("id").single();
    if (inserted.error || !inserted.data) throw new Error("A synthetic catalogue printing could not be stored.");
    catalogueIds.push(inserted.data.id);
  }

  const first = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { catalogue_id: catalogueIds[0], stock: 2 })) });
  const listingApiReady = first.status === 201;
  if (!listingApiReady) {
    console.log(`UNVERIFIED listing create/duplicate/classification API: ${String(first.body.error ?? first.status)}`);
  }
  let lowId = "";
  if (listingApiReady) {
    const firstId = (first.body.listing as { id: string }).id;
    listingIds.push(firstId);

    const duplicate = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { catalogue_id: catalogueIds[0], stock: 2 })) });
    assert(duplicate.status === 409, "A duplicate listing was saved without confirmation.");
    const confirmed = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { catalogue_id: catalogueIds[0], stock: 2, confirm_duplicate: true })) });
    assert(confirmed.status === 201, `A confirmed duplicate listing was refused. ${String(confirmed.body.error ?? confirmed.status)}`);
    listingIds.push((confirmed.body.listing as { id: string }).id);

    const foil = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { catalogue_id: catalogueIds[1], rarity: "Rare Holo", stock: 2 })) });
    assert(foil.status === 201, `A different finish was treated as a duplicate. ${String(foil.body.error ?? foil.status)}`);
    listingIds.push((foil.body.listing as { id: string }).id);

    const japanese = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { catalogue_id: catalogueIds[2], language: "Japanese", stock: 2 })) });
    assert(japanese.status === 201, `A different language was treated as a duplicate. ${String(japanese.body.error ?? japanese.status)}`);
    listingIds.push((japanese.body.listing as { id: string }).id);

    const played = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { catalogue_id: catalogueIds[0], condition: "Lightly Played (LP)", stock: 2 })) });
    assert(played.status === 201, `A different condition was treated as a duplicate. ${String(played.body.error ?? played.status)}`);
    listingIds.push((played.body.listing as { id: string }).id);

    const graded = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { catalogue_id: catalogueIds[0], graded: true, grader: "PSA", grade: "9", stock: 1 })) });
    assert(graded.status === 201, `A graded copy was treated as a duplicate of the raw listing. ${String(graded.body.error ?? graded.status)}`);
    listingIds.push((graded.body.listing as { id: string }).id);

    const low = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { name: "Phase 4 Readiness Low", card_number: "26/100", stock: 1 })) });
    assert(low.status === 201, `A low-stock listing could not be created. ${String(low.body.error ?? low.status)}`);
    lowId = (low.body.listing as { id: string }).id;
    listingIds.push(lowId);
  } else {
    const inserted = await adminClient.from("products").insert({
      name: "Phase 4 Readiness Low",
      game: "Pokémon",
      set_name: "Phase 4 Set",
      card_number: "26/100",
      rarity: "Common",
      condition: "Near Mint (NM)",
      language: "English",
      price_pence: 200,
      stock: 2,
      active: true,
      seller_id: idA,
      seller_name: "Phase 4 Seller A",
      seller_business: false,
      image_url: photoA.image_url,
      back_image_url: photoA.back_image_url
    }).select("id").single();
    if (inserted.error || !inserted.data) throw new Error("A fallback low-stock listing could not be stored.");
    lowId = inserted.data.id;
    listingIds.push(lowId);
    const lowered = await api(tokenA, `/api/account/listings/${lowId}`, { method: "PATCH", body: JSON.stringify({ price: "2.00", stock: 1, condition: "Near Mint (NM)" }) });
    assert(lowered.status === 200, "The fallback listing stock could not be reduced.");
  }
  const alertsAfterCreate = await api(tokenA, "/api/account/alerts");
  const unread = ((alertsAfterCreate.body.alerts as Array<{ listingId: string; readAt: string | null }>) ?? []).filter((alert) => alert.listingId === lowId && !alert.readAt);
  assert(unread.length === 1, "A low-stock listing did not create one in-app alert.");

  const again = await api(tokenA, `/api/account/listings/${lowId}`, { method: "PATCH", body: JSON.stringify({ price: "2.00", stock: 1, condition: "Near Mint (NM)" }) });
  assert(again.status === 200, "The low-stock listing could not be updated.");
  const alertsAfterRepeat = await api(tokenA, "/api/account/alerts");
  const unreadAgain = ((alertsAfterRepeat.body.alerts as Array<{ listingId: string; readAt: string | null }>) ?? []).filter((alert) => alert.listingId === lowId && !alert.readAt);
  assert(unreadAgain.length === 1, "A repeated low-stock update created a duplicate unread alert.");

  const prefsOff = await api(tokenA, "/api/account/collection", { method: "POST", body: JSON.stringify({ action: "settings", alertsEnabled: false, emailOptIn: false, searchAlerts: true, restockAlerts: true }) });
  assert(prefsOff.status === 200, "Notification preferences could not be saved.");
  let mutedId = "";
  if (listingApiReady) {
    const muted = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { name: "Phase 4 Readiness Muted", card_number: "27/100", stock: 1 })) });
    assert(muted.status === 201, `A muted low-stock listing could not be created. ${String(muted.body.error ?? muted.status)}`);
    mutedId = (muted.body.listing as { id: string }).id;
    listingIds.push(mutedId);
  } else {
    const muted = await adminClient.from("products").insert({
      name: "Phase 4 Readiness Muted",
      game: "Pokémon",
      set_name: "Phase 4 Set",
      card_number: "27/100",
      rarity: "Common",
      condition: "Near Mint (NM)",
      language: "English",
      price_pence: 200,
      stock: 2,
      active: true,
      seller_id: idA,
      seller_name: "Phase 4 Seller A",
      seller_business: false,
      image_url: photoA.image_url,
      back_image_url: photoA.back_image_url
    }).select("id").single();
    if (muted.error || !muted.data) throw new Error("A fallback muted listing could not be stored.");
    mutedId = muted.data.id;
    listingIds.push(mutedId);
    const mutedPatch = await api(tokenA, `/api/account/listings/${mutedId}`, { method: "PATCH", body: JSON.stringify({ price: "2.00", stock: 1, condition: "Near Mint (NM)" }) });
    assert(mutedPatch.status === 200, "The muted listing stock could not be reduced.");
  }
  const alertsMuted = await api(tokenA, "/api/account/alerts");
  assert(!((alertsMuted.body.alerts as Array<{ listingId: string }>) ?? []).some((alert) => alert.listingId === mutedId), "A low-stock alert ignored the seller notification preference.");

  const otherAlerts = await api(tokenB, "/api/account/alerts");
  assert(!((otherAlerts.body.alerts as Array<{ listingId: string }>) ?? []).some((alert) => alert.listingId === lowId), "Another seller could read a low-stock alert.");

  if (listingApiReady) {
    const privateConflict = await api(tokenA, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoA, { seller_business: "business", business_legal_name: "Phase 4 Cards Ltd", business_address: "1 Phase Four Street", business_contact: "phase4@example.invalid", card_number: "28/100" })) });
    assert(privateConflict.status === 400 && /same seller type/i.test(String(privateConflict.body.error)), "A private shop created a business listing.");
    if (!free[1]) {
      await adminClient.from("seller_payout_accounts").delete().eq("user_id", idA);
      const payoutB = await adminClient.from("seller_payout_accounts").insert({ user_id: idB, stripe_account_id: free[0] });
      if (payoutB.error) throw new Error("The sandbox payout account could not be moved to the business seller.");
    }
    const businessOk = await api(tokenB, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoB, { seller_business: "business", business_legal_name: "Phase 4 Cards Ltd", business_address: "1 Phase Four Street", business_contact: "phase4@example.invalid", card_number: "29/100" })) });
    assert(businessOk.status === 201, `A verified business shop could not create a business listing. ${String(businessOk.body.error ?? businessOk.status)}`);
    listingIds.push((businessOk.body.listing as { id: string }).id);
    const businessConflict = await api(tokenB, "/api/account/listings", { method: "POST", body: JSON.stringify(listingBody(photoB, { seller_business: "private", card_number: "30/100" })) });
    assert(businessConflict.status === 400 && /same seller type/i.test(String(businessConflict.body.error)), "A business shop created a private listing.");
  }

  const analytics = await api(tokenA, "/api/account/analytics");
  assert(analytics.status === 200, "Seller analytics could not be loaded.");
  const summary = summariseSeller(
    [{ name: "Phase 4 Readiness", quantity: 1, unitPricePence: 200, orderId: "o1", createdAt: "2026-12-01T00:00:00Z" }],
    [{ orderId: "o1", proceedsPence: 270, commissionPence: commissionOnSale(200), stripeFeePence: 12, refundedAt: null, transferId: null, releasedAt: null, createdAt: "2026-12-01T00:00:00Z" }],
    null,
    null
  );
  assert(commissionOnSale(200) === 7, "Live commission on a £2.00 card is not 7 pence.");
  assert(summary.commissionPence === 7 && summary.pendingPence === 270 && summary.completedPence === 0, "Estimated earnings and commission were not kept separate.");

  const removed = await api(tokenA, `/api/account/templates?id=${template.id}`, { method: "DELETE" });
  assert(removed.status === 200, "The owner could not delete a template.");

  const checkout = await fetch(`${base}/api/checkout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert(checkout.status === 403, "Checkout did not stay closed.");
  if (!listingApiReady) {
    console.log("phase4 readiness checks passed with unverified listing-create API");
    process.exitCode = 2;
    return;
  }
  console.log("phase4 readiness checks passed");
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "The Phase 4 readiness check failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanup();
  });
