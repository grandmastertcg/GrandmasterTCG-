import { spawnSync } from "child_process";
import { randomUUID } from "crypto";
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

function envValue(name: string) {
  const line = readFileSync(".env.local", "utf8").split(/\r?\n/).find((row) => row.startsWith(`${name}=`));
  return (line ?? "").slice(name.length + 1).trim().replace(/^"|"$/g, "");
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const shopUrl = envValue("NEXT_PUBLIC_SUPABASE_URL");
assert(shopUrl.startsWith("http://127.0.0.1:54321") || shopUrl.startsWith("http://localhost:54321"), "This check refuses any shop that is not the local API.");
const base = "http://127.0.0.1:3010";
const adminClient = createClient(shopUrl, envValue("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const anonClient = createClient(shopUrl, envValue("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const stamp = Date.now().toString(36);
const privateEmail = `listing-private-${stamp}@example.test`;
const businessEmail = `listing-business-${stamp}@example.test`;
const privatePassword = `Tmp-${randomUUID()}`;
const businessPassword = `Tmp-${randomUUID()}`;
const created: string[] = [];
const listingIds: string[] = [];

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
  const ready = (body.data ?? []).filter((row) => row.payouts_enabled === true && typeof row.id === "string").map((row) => row.id as string);
  if (ready.length < 1) throw new Error("No Stripe sandbox account has payouts enabled.");
  return ready;
}

async function signIn(email: string, password: string) {
  const signed = await anonClient.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error("A local account could not sign in.");
  return signed.data.session.access_token;
}

async function api(token: string, path: string, body: unknown) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  assert(!/access_token|refresh_token|sk_live_|sk_test_|acct_[A-Za-z0-9]+|service_role/i.test(text), "A listing response contained a secret.");
  return { status: response.status, body: text ? JSON.parse(text) as Record<string, unknown> : {}, text };
}

async function photos(sellerId: string) {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const front = `${sellerId}/listing-front.png`;
  const back = `${sellerId}/listing-back.png`;
  const uploadedFront = await adminClient.storage.from("card-photos").upload(front, png, { contentType: "image/png", upsert: true });
  const uploadedBack = await adminClient.storage.from("card-photos").upload(back, png, { contentType: "image/png", upsert: true });
  if (uploadedFront.error || uploadedBack.error) throw new Error("The synthetic listing photographs could not be stored.");
  return {
    image_url: `${shopUrl}/storage/v1/object/public/card-photos/${front}`,
    back_image_url: `${shopUrl}/storage/v1/object/public/card-photos/${back}`
  };
}

function listingBody(kind: "private" | "business", photo: { image_url: string; back_image_url: string }, name: string) {
  return {
    name,
    game: "Pokémon",
    set_name: "Listing Check Set",
    card_number: "25/100",
    condition: "Near Mint (NM)",
    price: "2.00",
    stock: 1,
    language: "English",
    seller_business: kind,
    ...(kind === "business" ? {
      business_legal_name: "Listing Cards Ltd",
      business_address: "1 Listing Street",
      business_contact: "listings@example.invalid"
    } : {}),
    ...photo
  };
}

async function cleanup() {
  if (listingIds.length) {
    spawnSync("C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe", ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `delete from public.products where id in ('${listingIds.join("','")}') or name like 'SYNTHETIC LISTING%';`], {
      env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
      encoding: "utf8"
    });
  }
  for (const id of created) {
    await adminClient.from("seller_payout_accounts").delete().eq("user_id", id);
    await adminClient.from("seller_profiles").delete().eq("seller_id", id);
    await adminClient.storage.from("card-photos").remove([`${id}/listing-front.png`, `${id}/listing-back.png`]);
    await adminClient.auth.admin.deleteUser(id);
  }
}

async function main() {
  const payoutAccounts = sandboxPayoutAccounts();
  const linked = await adminClient.from("seller_payout_accounts").select("stripe_account_id");
  const used = new Set((linked.data ?? []).map((row) => String(row.stripe_account_id)));
  const free = payoutAccounts.filter((id) => !used.has(id));
  if (free.length < 1) throw new Error("Every payout-ready sandbox account is already linked.");
  const privatePayout = free[0];
  const businessPayout = free[1] ?? free[0];
  const privateUser = await adminClient.auth.admin.createUser({ email: privateEmail, password: privatePassword, email_confirm: true, user_metadata: { display_name: "Listing Private" } });
  const businessUser = await adminClient.auth.admin.createUser({ email: businessEmail, password: businessPassword, email_confirm: true, user_metadata: { display_name: "Listing Business" } });
  if (privateUser.error || !privateUser.data.user || businessUser.error || !businessUser.data.user) throw new Error("A synthetic seller could not be created.");
  created.push(privateUser.data.user.id, businessUser.data.user.id);
  const privateId = privateUser.data.user.id;
  const businessId = businessUser.data.user.id;

  const profiles = await adminClient.from("seller_profiles").insert([
    { seller_id: privateId, display_name: "Listing Private", slug: `listing-private-${stamp}`, seller_business: false },
    { seller_id: businessId, display_name: "Listing Business", slug: `listing-business-${stamp}`, seller_business: true, business_legal_name: "Listing Cards Ltd", business_address: "1 Listing Street", business_contact: "listings@example.invalid" }
  ]);
  if (profiles.error) throw new Error("The synthetic shop profiles could not be saved.");

  const privateToken = await signIn(privateEmail, privatePassword);
  const businessToken = await signIn(businessEmail, businessPassword);
  const privatePhotos = await photos(privateId);
  const businessPhotos = await photos(businessId);

  const privateLinked = await adminClient.from("seller_payout_accounts").insert({ user_id: privateId, stripe_account_id: privatePayout });
  if (privateLinked.error) throw new Error("The sandbox payout account could not be linked.");
  const privateOk = await api(privateToken, "/api/account/listings", listingBody("private", privatePhotos, "SYNTHETIC LISTING PRIVATE"));
  assert(privateOk.status === 201, `A private shop could not create a private listing. ${String(privateOk.body.error ?? privateOk.status)}`);
  if (typeof (privateOk.body.listing as { id?: string } | undefined)?.id === "string") listingIds.push((privateOk.body.listing as { id: string }).id);

  const privateConflict = await api(privateToken, "/api/account/listings", listingBody("business", privatePhotos, "SYNTHETIC LISTING PRIVATE CONFLICT"));
  assert(privateConflict.status === 400 && /same seller type/i.test(String(privateConflict.body.error)), "A private shop created a business listing.");
  await adminClient.from("seller_payout_accounts").delete().eq("user_id", privateId);

  const businessLinked = await adminClient.from("seller_payout_accounts").insert({ user_id: businessId, stripe_account_id: businessPayout });
  if (businessLinked.error) throw new Error("The sandbox payout account could not be linked.");
  const businessOk = await api(businessToken, "/api/account/listings", listingBody("business", businessPhotos, "SYNTHETIC LISTING BUSINESS"));
  assert(businessOk.status === 201, `A business shop could not create a business listing. ${String(businessOk.body.error ?? businessOk.status)}`);
  if (typeof (businessOk.body.listing as { id?: string } | undefined)?.id === "string") listingIds.push((businessOk.body.listing as { id: string }).id);

  const businessConflict = await api(businessToken, "/api/account/listings", listingBody("private", businessPhotos, "SYNTHETIC LISTING BUSINESS CONFLICT"));
  assert(businessConflict.status === 400 && /same seller type/i.test(String(businessConflict.body.error)), "A business shop created a private listing.");

  const stored = await adminClient.from("products").select("id,seller_id,seller_business,active").in("id", listingIds);
  assert((stored.data ?? []).length === 2, "The matching listings were not saved.");
  assert((stored.data ?? []).some((row) => row.seller_id === privateId && row.seller_business === false), "The private listing did not keep the private classification.");
  assert((stored.data ?? []).some((row) => row.seller_id === businessId && row.seller_business === true), "The business listing did not keep the business classification.");
  console.log("seller-classification-listing-create-check passed");
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "The listing creation check failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanup();
  });
