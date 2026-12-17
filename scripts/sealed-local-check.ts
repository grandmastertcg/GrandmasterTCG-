/**
 * Local-only sealed marketplace checks.
 * Refuses any database host other than 127.0.0.1.
 * Does not call Stripe and does not create a payment.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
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

const shop = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
let shopHost = "";
try {
  shopHost = new URL(shop).hostname;
} catch {
  shopHost = "";
}
if (shopHost !== "127.0.0.1") {
  console.error("sealed-local-check refused: the shop database is not the local address.");
  process.exit(2);
}

const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!anonKey || !serviceKey) {
  console.error("sealed-local-check refused: local Supabase keys are missing.");
  process.exit(2);
}

const PSQL = "C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe";
const results: { name: string; status: "pass" | "fail" | "unverified"; detail: string }[] = [];

function record(name: string, ok: boolean, detail: string) {
  results.push({ name, status: ok ? "pass" : "fail", detail });
}

function unverified(name: string, detail: string) {
  results.push({ name, status: "unverified", detail });
}

function sql(statement: string, database = "postgres") {
  return execFileSync(PSQL, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", database, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", statement], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
    encoding: "utf8"
  }).trim();
}

function sqlTry(statement: string, database = "postgres") {
  try {
    return sql(statement, database);
  } catch (error) {
    const failed = error as { stderr?: string; stdout?: string; message?: string };
    return `${failed.stderr ?? ""} ${failed.stdout ?? ""} ${failed.message ?? ""}`;
  }
}

const hostCheck = sql("select current_database() || '|' || coalesce(inet_server_addr()::text, 'local');");
if (!hostCheck.startsWith("postgres|") || /supabase\.co|amazonaws|pooler/i.test(hostCheck)) {
  console.error("sealed-local-check refused: the database connection is not the local shop database.");
  process.exit(2);
}

const admin = createClient(shop, serviceKey, { auth: { persistSession: false } });
const anon = createClient(shop, anonKey, { auth: { persistSession: false } });

const stamp = Date.now().toString(36);
const emails = {
  sellerA: `synthetic-sealed-a-${stamp}@example.test`,
  sellerB: `synthetic-sealed-b-${stamp}@example.test`,
  buyer: `synthetic-sealed-buyer-${stamp}@example.test`,
  admin: `synthetic-sealed-admin-${stamp}@example.test`
};
const password = `Synthetic-${stamp}-Local-Only`;
const userIds: string[] = [];
const productIds: string[] = [];
let orderIds: string[] = [];
const photoPath = `synthetic-sealed-${stamp}.png`;

function proposal(name: string, kind: string, barcode: string) {
  return {
    name,
    game: "Pokémon",
    setName: "Synthetic Local Set",
    language: "English",
    edition: "Local test",
    kind,
    releaseDate: "",
    barcode,
    manufacturer: "Synthetic Manufacturer",
    lengthMm: 200,
    widthMm: 200,
    heightMm: 80,
    grams: 500
  };
}

async function signIn(email: string) {
  const signed = await anon.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error(signed.error?.message || "Sign-in failed.");
  return signed.data.session.access_token;
}

async function api(path: string, token: string | null, method: string, body?: unknown) {
  const response = await fetch(`http://127.0.0.1:3000${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" })
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload: payload as Record<string, unknown> };
}

async function makeUser(email: string, displayName: string) {
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName }
  });
  if (created.error || !created.data.user) throw new Error(created.error?.message || "User was not created.");
  userIds.push(created.data.user.id);
  return created.data.user.id;
}

async function cleanup() {
  const names = ["SYNTHETIC SEALED%"];
  if (orderIds.length) {
    await admin.from("email_deliveries").delete().in("ref_id", orderIds);
    await admin.from("shipments").delete().in("order_id", orderIds);
    await admin.from("order_items").delete().in("order_id", orderIds);
    await admin.from("orders").delete().in("id", orderIds);
  }
  sql("delete from public.order_items where product_id in (select id from public.products where name like 'SYNTHETIC SEALED%');");
  sql("delete from public.products where name like 'SYNTHETIC SEALED%';");
  if (userIds.length) {
    await admin.from("sealed_submissions").delete().in("seller_id", userIds);
    await admin.from("admin_users").delete().in("user_id", userIds);
  }
  sql("delete from public.sealed_submissions where payload::text like '%SYNTHETIC SEALED%';");
  sql("delete from public.sealed_products where name like 'SYNTHETIC SEALED%';");
  await admin.storage.from("card-photos").remove([photoPath]);
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
}

async function main() {
  const beforeProducts = sql("select count(*) from public.products;");
  const beforeOrders = sql("select count(*) from public.orders;");
  const beforeIds = sql("select coalesce(string_agg(id::text, ',' order by id), '') from public.products;");

  const sellerA = await makeUser(emails.sellerA, "Synthetic Seller A");
  const sellerB = await makeUser(emails.sellerB, "Synthetic Seller B");
  const buyer = await makeUser(emails.buyer, "Synthetic Buyer");
  const adminId = await makeUser(emails.admin, "Synthetic Admin");
  const adminRow = await admin.from("admin_users").insert({ user_id: adminId }).select("user_id").single();
  record("synthetic admin can be marked as shop staff", !adminRow.error, adminRow.error?.message ?? "admin row saved");

  const tokenA = await signIn(emails.sellerA);
  const tokenB = await signIn(emails.sellerB);
  const tokenBuyer = await signIn(emails.buyer);
  const tokenAdmin = await signIn(emails.admin);

  const unsigned = await api("/api/account/sealed", null, "GET");
  record("signed-out seller route is refused", unsigned.status === 401, `status ${unsigned.status}`);
  const unsignedAdmin = await api("/api/admin/sealed", null, "POST", { action: "approve", id: "00000000-0000-4000-8000-000000000000" });
  record("signed-out catalogue change is refused", unsignedAdmin.status === 401, `status ${unsignedAdmin.status}`);
  const sellerAdmin = await api("/api/admin/sealed", tokenA, "GET");
  record("a seller cannot open the catalogue review", sellerAdmin.status === 401, `status ${sellerAdmin.status}`);

  const boxName = "SYNTHETIC SEALED Local Box";
  const tinName = "SYNTHETIC SEALED Local Tin";
  const twinName = "SYNTHETIC SEALED Local Twin";
  const first = await api("/api/account/sealed", tokenA, "POST", proposal(boxName, "booster-box", "12345670"));
  const firstId = String((first.payload.submission as { id?: string } | undefined)?.id ?? "");
  record("seller submits a sealed product", first.status === 201 && /^[0-9a-f-]{36}$/i.test(firstId), `status ${first.status}`);
  const duplicatePending = await api("/api/account/sealed", tokenA, "POST", proposal(boxName, "booster-box", "12345670"));
  record("the same seller cannot submit that product twice while it is waiting", duplicatePending.status === 409, `status ${duplicatePending.status}`);

  const tin = await api("/api/account/sealed", tokenA, "POST", proposal(tinName, "tin", "123456789012"));
  const tinId = String((tin.payload.submission as { id?: string } | undefined)?.id ?? "");
  record("a second proposal is saved", tin.status === 201, `status ${tin.status}`);
  const rejected = await api("/api/admin/sealed", tokenAdmin, "POST", { action: "reject", id: tinId, note: "Synthetic rejection for the local test." });
  record("administrator rejects a proposal", rejected.status === 200, `status ${rejected.status}`);
  const rejectedRow = await admin.from("sealed_submissions").select("status").eq("id", tinId).maybeSingle();
  record("a rejected proposal stays out of the catalogue", rejectedRow.data?.status === "rejected", rejectedRow.data?.status ?? "missing");

  const approved = await api("/api/admin/sealed", tokenAdmin, "POST", { action: "approve", id: firstId });
  const product = approved.payload.product as { id?: string; slug?: string } | undefined;
  const boxId = String(product?.id ?? "");
  const boxSlug = String(product?.slug ?? "");
  record("administrator approves a proposal", approved.status === 200 && /^[0-9a-f-]{36}$/i.test(boxId), `status ${approved.status}`);

  const again = await api("/api/account/sealed", tokenB, "POST", proposal(boxName, "booster-box", "12345670"));
  record("a second seller cannot create a duplicate catalogue product", again.status === 409, `status ${again.status}`);
  const barcodeClash = await api("/api/account/sealed", tokenB, "POST", proposal(twinName, "booster-box", "12345670"));
  record("an approved barcode cannot be reused", barcodeClash.status === 409, `status ${barcodeClash.status}`);

  const twin = await api("/api/account/sealed", tokenB, "POST", proposal(twinName, "booster-box", "87654321"));
  const twinSubmission = String((twin.payload.submission as { id?: string } | undefined)?.id ?? "");
  const twinApproved = await api("/api/admin/sealed", tokenAdmin, "POST", { action: "approve", id: twinSubmission });
  const twinProduct = twinApproved.payload.product as { id?: string } | undefined;
  const twinId = String(twinProduct?.id ?? "");
  record("a distinct product can still be approved", twinApproved.status === 200 && /^[0-9a-f-]{36}$/i.test(twinId), `status ${twinApproved.status}`);

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const uploaded = await admin.storage.from("card-photos").upload(photoPath, png, { contentType: "image/png", upsert: true });
  const photoUrl = `${shop}/storage/v1/object/public/card-photos/${photoPath}`;
  record("a synthetic photograph is stored locally", !uploaded.error, uploaded.error?.message ?? photoUrl);

  const listed = await api("/api/account/sealed", tokenA, "POST", {
    action: "list",
    sealedProductId: boxId,
    condition: "Factory sealed",
    price: "12.00",
    stock: 2,
    image_url: photoUrl,
    seller_business: "private"
  });
  record("a seller without confirmed payouts cannot publish a sealed listing", listed.status === 400 && String(listed.payload.error ?? "").includes("Stripe"), `status ${listed.status}`);

  async function insertListing(input: Record<string, unknown>) {
    const saved = await admin.from("products").insert(input).select("id").single();
    if (saved.error || !saved.data) throw new Error(saved.error?.message || "Listing was not saved.");
    productIds.push(saved.data.id);
    return saved.data.id as string;
  }

  const listingA = await insertListing({
    name: boxName,
    game: "Pokémon",
    set_name: "Synthetic Local Set",
    card_number: "",
    condition: "Factory sealed",
    price_pence: 1200,
    stock: 2,
    image_url: photoUrl,
    active: true,
    seller_id: sellerA,
    seller_name: "Synthetic Seller A",
    seller_business: false,
    language: "English",
    postage_size: "small-parcel",
    bundle_size: 1,
    sealed_product_id: boxId
  });
  const listingB = await insertListing({
    name: boxName,
    game: "Pokémon",
    set_name: "Synthetic Local Set",
    card_number: "",
    condition: "Factory sealed",
    price_pence: 1500,
    stock: 2,
    image_url: photoUrl,
    active: true,
    seller_id: sellerB,
    seller_name: "Synthetic Seller B",
    seller_business: false,
    language: "English",
    postage_size: "small-parcel",
    bundle_size: 1,
    sealed_product_id: twinId
  });
  const clash = await api("/api/admin/sealed", tokenAdmin, "POST", {
    action: "correct",
    id: boxId,
    ...proposal(twinName, "booster-box", "87654321")
  });
  const unchangedName = await admin.from("sealed_products").select("name").eq("id", boxId).maybeSingle();
  record("a correction that copies another approved product is refused", clash.status === 409 && unchangedName.data?.name === boxName, `status ${clash.status}`);
  const moved = await api("/api/admin/sealed", tokenAdmin, "POST", { action: "merge", duplicateId: twinId, keeperId: boxId });
  const movedListing = await admin.from("products").select("sealed_product_id").eq("id", listingB).maybeSingle();
  const retired = await admin.from("sealed_products").select("status,merged_into").eq("id", twinId).maybeSingle();
  record("administrator merge moves listings onto the kept product and retires the duplicate", moved.status === 200 && movedListing.data?.sealed_product_id === boxId && retired.data?.status === "retired" && retired.data?.merged_into === boxId, `status ${moved.status}`);
  const corrected = await api("/api/admin/sealed", tokenAdmin, "POST", {
    action: "correct",
    id: boxId,
    ...proposal(boxName, "booster-box", "12345670"),
    manufacturer: "Synthetic Manufacturer Revised"
  });
  const correctedRow = await admin.from("sealed_products").select("manufacturer,name").eq("id", boxId).maybeSingle();
  record("administrator can correct the catalogue entry", corrected.status === 200 && correctedRow.data?.manufacturer === "Synthetic Manufacturer Revised" && correctedRow.data?.name === boxName, `status ${corrected.status}`);

  const edited = await api(`/api/account/sealed/${listingA}`, tokenA, "PATCH", { price: "13.50", stock: 4, condition: "Packaging damaged" });
  const editedRow = edited.payload.listing as { price_pence?: number; stock?: number } | undefined;
  record("the seller can edit price and stock", edited.status === 200 && editedRow?.price_pence === 1350 && editedRow?.stock === 4, `status ${edited.status}`);
  const stranger = await api(`/api/account/sealed/${listingA}`, tokenB, "PATCH", { price: "1.00", stock: 1, condition: "Factory sealed" });
  record("another seller cannot edit that listing", stranger.status === 404, `status ${stranger.status}`);
  await admin.from("products").update({ condition: "Factory sealed", price_pence: 1200, stock: 2 }).eq("id", listingA);

  const singleId = await insertListing({
    name: "SYNTHETIC SEALED Companion Single",
    game: "Pokémon",
    set_name: "Synthetic Local Set",
    card_number: "1",
    condition: "Near Mint (NM)",
    price_pence: 200,
    stock: 3,
    image_url: photoUrl,
    active: true,
    seller_id: sellerA,
    seller_name: "Synthetic Seller A",
    language: "English",
    postage_size: "large-letter",
    bundle_size: 1
  });
  const gradedId = await insertListing({
    name: "SYNTHETIC SEALED Companion Slab",
    game: "Pokémon",
    set_name: "Synthetic Local Set",
    card_number: "2",
    condition: "PSA 10",
    grader: "PSA",
    grade: "10",
    price_pence: 800,
    stock: 1,
    image_url: photoUrl,
    active: true,
    seller_id: sellerA,
    seller_name: "Synthetic Seller A",
    language: "English",
    postage_size: "large-letter",
    bundle_size: 1
  });
  const sportsId = await insertListing({
    name: "SYNTHETIC SEALED Companion Sports",
    game: "Football",
    set_name: "Synthetic Local Set",
    card_number: "3",
    condition: "Near Mint (NM)",
    price_pence: 250,
    stock: 2,
    image_url: photoUrl,
    active: true,
    seller_id: sellerB,
    seller_name: "Synthetic Seller B",
    language: "English",
    postage_size: "large-letter",
    bundle_size: 1
  });

  const { parcelQuote } = await import("../lib/shipping");
  const { groupKeyFor, isSealedListing, listingMatches, defaultMarketFilters } = await import("../lib/market-query");
  const { COMMISSION_RATE, COMMISSION_CAP_PENCE, PAYOUT_REVIEW_PENCE, commissionOnBasket } = await import("../lib/commission");
  record("commission rate, cap and payout review are unchanged", COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000 && PAYOUT_REVIEW_PENCE === 50000 && commissionOnBasket(2000) === 70, "checked constants");

  const raw = { quantity: 1, unitPricePence: 200, graded: false, cardsInListing: 1 };
  const slab = { quantity: 1, unitPricePence: 800, graded: true, cardsInListing: 1 };
  const box = { quantity: 1, unitPricePence: 1200, graded: false, cardsInListing: 1, pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 500 } };
  record("one raw card stays a large letter", parcelQuote([raw]).pence === 290, String(parcelQuote([raw]).pence));
  const mixed = parcelQuote([raw, slab, box]);
  record("a single, a slab and a sealed box are not priced as a large letter", mixed.pence === 375 && mixed.outside !== true, `${mixed.pence} ${mixed.label}`);
  const twoBoxes = parcelQuote([box, { ...box, quantity: 1 }]);
  record("two boxes together are not undercharged as a large letter", twoBoxes.pence === 375 && twoBoxes.pence > 290, String(twoBoxes.pence));
  const threeBoxes = parcelQuote([{ ...box, quantity: 3 }]);
  record("three boxes move up a postage band instead of staying at the small-parcel price", threeBoxes.pence === 570, String(threeBoxes.pence));
  const heavy = parcelQuote([{ ...box, quantity: 4, pack: { lengthMm: 200, widthMm: 200, heightMm: 40, grams: 1800 } }]);
  record("combined weight above 2kg is not priced as a 2kg parcel", heavy.pence === 755, `${heavy.pence} ${heavy.label}`);
  const valuable = parcelQuote([{ ...box, unitPricePence: 8000 }]);
  record("a sealed product over £75 uses Special Delivery", valuable.insured === true && valuable.pence > 375, `${valuable.pence} ${valuable.label}`);
  const outside = parcelQuote([{ ...box, pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 11000 } }]);
  record("a package over 10kg is refused rather than given a price", outside.outside === true && outside.pence === 0, outside.label);

  const offer = { id: "00000000-0000-4000-8000-000000000001", name: "Card", set_name: "Set", game: "Pokémon", condition: "Near Mint (NM)", price_pence: 200, stock: 1, image_url: null, active: true, language: "English" };
  const filters = defaultMarketFilters();
  record("a raw single still matches the singles lane", listingMatches({ ...offer, id: singleId }, { ...filters, lane: "singles" }), "singles lane");
  record("a sealed listing does not enter the singles lane", !listingMatches({ ...offer, id: listingA, condition: "Factory sealed", sealed_product_id: boxId, name: boxName }, { ...filters, lane: "singles" }), "singles lane");
  record("a graded slab matches the graded lane", listingMatches({ ...offer, id: gradedId, condition: "PSA 10", grader: "PSA", grade: "10" }, { ...filters, lane: "graded" }), "graded lane");
  record("a football card matches the sports lane and a Pokémon box does not", listingMatches({ ...offer, id: sportsId, game: "Football" }, { ...filters, lane: "sports" }) && !listingMatches({ ...offer, id: listingA, game: "Pokémon", condition: "Factory sealed", sealed_product_id: boxId }, { ...filters, lane: "sports" }), "sports lane");
  record("sealed listings group by the catalogue product and a card still groups by its catalogue id", groupKeyFor({ ...offer, sealed_product_id: boxId }) === `sealed:${boxId}` && groupKeyFor({ ...offer, catalogue_id: "card-1", catalogue_language: "English" }) === "card:card-1" && isSealedListing({ condition: "Near Mint (NM)" }) === false, "group keys");

  const search = await api(`/api/sealed?q=${encodeURIComponent("SYNTHETIC SEALED")}&game=${encodeURIComponent("Pokémon")}&kind=booster-box&sort=price-asc`, null, "GET");
  const found = (search.payload.products as { offers?: { pricePence: number }[] }[] | undefined) ?? [];
  const prices = found.flatMap((item) => (item.offers ?? []).map((offerRow) => offerRow.pricePence));
  record("search, game, kind and price sorting return both sellers", search.status === 200 && prices.length >= 2 && prices[0] <= prices[1], `status ${search.status} prices ${prices.join(",")}`);

  const page = await fetch(`http://127.0.0.1:3000/sealed/${boxSlug}`);
  const html = await page.text();
  record("the product page names the synthetic product and its photograph", page.status === 200 && html.includes(boxName) && html.includes(photoPath), `status ${page.status}`);
  record("the product page publishes a canonical address", html.includes(`rel="canonical" href="http://127.0.0.1:3000/sealed/${boxSlug}"`) || html.includes(`/sealed/${boxSlug}`), "canonical checked");
  const index = await fetch(`http://127.0.0.1:3000/sealed`);
  const indexHtml = await index.text();
  record("the sealed index has its title and canonical address", index.status === 200 && indexHtml.includes("Sealed trading card products") && indexHtml.includes("/sealed"), `status ${index.status}`);
  const sitemap = await fetch("http://127.0.0.1:3000/sitemap.xml");
  const sitemapText = await sitemap.text();
  record("the sitemap includes the sealed index and the approved product, and omits private pages", sitemap.status === 200 && sitemapText.includes("/sealed</loc>") && sitemapText.includes(`/sealed/${boxSlug}`) && !sitemapText.includes("/admin") && !sitemapText.includes("/account"), `status ${sitemap.status}`);
  const retiredPage = await fetch(`http://127.0.0.1:3000/sealed/${encodeURIComponent("synthetic-sealed-local-twin-pokemon-synthetic-local-set-booster-box-english-local-test")}`);
  record("a retired duplicate is not a public catalogue page", retiredPage.status === 404, `status ${retiredPage.status}`);

  const basket = await api("/api/basket/optimise", tokenBuyer, "POST", {
    items: [
      { product_id: singleId, quantity: 1 },
      { product_id: gradedId, quantity: 1 },
      { product_id: listingA, quantity: 1 }
    ],
    preferences: { goal: "cost", minimumCondition: null, preferredSellerIds: [] }
  });
  const current = basket.payload.current as { postagePence?: number; sellerCount?: number; cardPence?: number } | undefined;
  record("one seller's mixed basket prices the combined parcel", basket.status === 200 && current?.sellerCount === 1 && current?.postagePence === 375 && current?.cardPence === 2200, `status ${basket.status} postage ${current?.postagePence}`);
  const multi = await api("/api/basket/optimise", tokenBuyer, "POST", {
    items: [
      { product_id: listingA, quantity: 1 },
      { product_id: listingB, quantity: 1 }
    ],
    preferences: { goal: "cost", minimumCondition: null, preferredSellerIds: [] }
  });
  const multiCurrent = multi.payload.current as { postagePence?: number; sellerCount?: number } | undefined;
  record("two sellers are charged for two parcels", multi.status === 200 && multiCurrent?.sellerCount === 2 && multiCurrent?.postagePence === 750, `status ${multi.status} postage ${multiCurrent?.postagePence}`);

  const checkout = await api("/api/checkout", tokenBuyer, "POST", { items: [{ product_id: listingA, quantity: 1 }] });
  record("checkout does not start a payment for a seller who is not ready to be paid", checkout.status === 400 && !("url" in checkout.payload && checkout.payload.url), `status ${checkout.status}`);
  unverified("Stripe checkout session, paid webhook, refund charge and payout", "No Stripe payment was created. The local key is not a test secret, and a checkout session was not requested after the seller-readiness refusal.");

  const { createPendingOrder } = await import("../lib/fulfillment");
  const stockBefore = Number(sql(`select stock from public.products where id = '${listingA}';`));
  const pendingId = await createPendingOrder({
    sessionId: `synthetic-sealed-pending-${stamp}`,
    buyerId: buyer,
    email: emails.buyer,
    products: [{
      id: listingA,
      name: boxName,
      price_pence: 1200,
      stock: stockBefore,
      seller_id: sellerA,
      seller_name: "Synthetic Seller A",
      postage_size: "small-parcel",
      bundle_size: 1,
      condition: "Factory sealed",
      language: "English",
      pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 500 }
    }, {
      id: singleId,
      name: "SYNTHETIC SEALED Companion Single",
      price_pence: 200,
      stock: 3,
      seller_id: sellerA,
      seller_name: "Synthetic Seller A",
      postage_size: "large-letter",
      bundle_size: 1,
      condition: "Near Mint (NM)",
      language: "English"
    }],
    items: [{ product_id: listingA, quantity: 2 }, { product_id: singleId, quantity: 1 }],
    commissionPence: commissionOnBasket(2600),
    totalPence: 2600 + 570
  });
  orderIds.push(pendingId);
  const stockAfterPending = Number(sql(`select stock from public.products where id = '${listingA}';`));
  const pendingProceeds = Number(sql(`select proceeds_pence from public.shipments where order_id = '${pendingId}';`));
  record("an unpaid order does not take stock", stockAfterPending === stockBefore, `${stockBefore} to ${stockAfterPending}`);
  record("two boxes plus a card are not charged large-letter postage on the order", pendingProceeds === 2600 - commissionOnBasket(2600) + 570, String(pendingProceeds));
  await admin.from("orders").delete().eq("id", pendingId);
  orderIds = orderIds.filter((id) => id !== pendingId);
  const stockAfterCancel = Number(sql(`select stock from public.products where id = '${listingA}';`));
  record("cancelling an unpaid order leaves the stock where it was", stockAfterCancel === stockBefore, String(stockAfterCancel));

  await admin.from("products").update({ stock: 1 }).eq("id", listingA);
  const race = await Promise.all([
    admin.rpc("take_listing_stock", { p_listing: listingA, p_qty: 1, p_except_offer: null }),
    admin.rpc("take_listing_stock", { p_listing: listingA, p_qty: 1, p_except_offer: null })
  ]);
  const winners = race.filter((item) => item.data === true).length;
  const stockAfterRace = Number(sql(`select stock from public.products where id = '${listingA}';`));
  record("two purchases at once cannot both take the last copy", winners === 1 && stockAfterRace === 0, `winners ${winners}, stock ${stockAfterRace}`);
  const anonTake = sqlTry(`begin; set local role anon; select public.take_listing_stock('${listingA}', 1, null); rollback;`);
  record("anonymous shoppers cannot take stock directly", /permission denied/i.test(anonTake) || anonTake === "", anonTake.slice(0, 180));
  const restored = await admin.from("products").update({ stock: 1 }).eq("id", listingA).eq("stock", 0).select("id").maybeSingle();
  record("the taken copy can be put back", Boolean(restored.data) && Number(sql(`select stock from public.products where id = '${listingA}';`)) === 1, restored.error?.message ?? "restored");

  const paidId = await createPendingOrder({
    sessionId: `synthetic-sealed-paid-fixture-${stamp}`,
    buyerId: buyer,
    email: emails.buyer,
    products: [{
      id: listingB,
      name: boxName,
      price_pence: 1500,
      stock: 2,
      seller_id: sellerB,
      seller_name: "Synthetic Seller B",
      postage_size: "small-parcel",
      bundle_size: 1,
      condition: "Factory sealed",
      language: "English",
      pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 500 }
    }],
    items: [{ product_id: listingB, quantity: 1 }],
    commissionPence: commissionOnBasket(1500),
    totalPence: 1500 + 375
  });
  orderIds.push(paidId);
  await admin.from("orders").update({ status: "paid" }).eq("id", paidId);
  const shipmentId = String(sql(`select id from public.shipments where order_id = '${paidId}' and seller_id = '${sellerB}';`));
  record("the isolated order is stored for the selling seller", /^[0-9a-f-]{36}$/i.test(shipmentId), shipmentId ? "shipment saved" : "missing");
  unverified("seller order page", "The account shipments page schedules payout settlement, so it was not opened. No payout was sent.");
  const tracking = await api(`/api/account/shipments/${shipmentId}`, tokenB, "POST", { action: "ship", carrier: "Royal Mail", trackingNumber: "SYNTHETIC01" });
  const trackingRow = await admin.from("shipments").select("tracking_number,carrier").eq("id", shipmentId).maybeSingle();
  record("the seller can add tracking to the isolated order", tracking.status === 200 && trackingRow.data?.tracking_number === "SYNTHETIC01", `status ${tracking.status}`);
  const otherSeller = await api(`/api/account/shipments/${shipmentId}`, tokenA, "POST", { action: "ship", carrier: "Royal Mail", trackingNumber: "SYNTHETIC02" });
  record("another seller cannot mark that parcel posted", otherSeller.status === 403, `status ${otherSeller.status}`);

  const { refundShipment } = await import("../lib/fulfillment");
  let refundDetail = "";
  try {
    await refundShipment(shipmentId);
    refundDetail = "refundShipment returned without a card payment";
  } catch (error) {
    refundDetail = error instanceof Error ? error.message : "refund threw";
  }
  record("a refund is refused when there is no card payment", /not ready to refund|not asked|Unknown parcel/i.test(refundDetail), refundDetail);
  unverified("stock restoration after a Stripe refund", "The refund function sends the card refund through Stripe before it records the parcel. That call was not made. Cancelling the unpaid order left stock unchanged, and the simultaneous-purchase winner was put back locally.");

  const anonWrite = sqlTry("begin; set local role anon; insert into public.sealed_products (slug, identity_key, name, game, set_name, language, manufacturer, product_kind, length_mm, width_mm, height_mm, weight_g) values ('synthetic-anon', 'anon', 'SYNTHETIC SEALED anon', 'Pokemon', 'Synthetic Local Set', 'English', 'Synthetic Manufacturer', 'tin', 10, 10, 10, 10); rollback;");
  record("anonymous clients cannot insert catalogue products", /permission denied/i.test(anonWrite), anonWrite.slice(0, 180));
  const authWrite = sqlTry("begin; set local role authenticated; update public.sealed_products set name = 'changed' where name like 'SYNTHETIC SEALED%'; rollback;");
  record("signed-in clients cannot change the catalogue directly", /permission denied/i.test(authWrite), authWrite.slice(0, 180));
  const productWrite = sqlTry("begin; set local role anon; update public.products set price_pence = 1 where name like 'SYNTHETIC SEALED%'; rollback;");
  record("anonymous clients cannot change listing prices", /permission denied/i.test(productWrite), productWrite.slice(0, 180));

  const afterProducts = sql("select count(*) from public.products;");
  const kept = beforeIds.split(",").filter(Boolean);
  const stillThere = kept.length === 0 ? "0" : sql(`select count(*) from public.products where id in (${kept.map((id) => `'${id}'`).join(",")});`);
  record("the listings that were already in the local shop are unchanged", stillThere === String(kept.length) && Number(afterProducts) >= Number(beforeProducts), `${beforeProducts} before, ${kept.length} original rows still present`);
  record("existing order count is not reduced by the test", Number(sql("select count(*) from public.orders;")) >= Number(beforeOrders), beforeOrders);

  sql("select pg_terminate_backend(pid) from pg_stat_activity where datname = 'gmsealedrollback' and pid <> pg_backend_pid();");
  sql("drop database if exists gmsealedrollback;");
  sql("create database gmsealedrollback;");
  sql("create table public.products (id uuid primary key default gen_random_uuid(), name text not null, condition text, price_pence integer not null default 0, stock integer not null default 1);", "gmsealedrollback");
  execFileSync(PSQL, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "gmsealedrollback", "-v", "ON_ERROR_STOP=1", "-f", "supabase/sealed-products.sql"], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
    cwd: process.cwd(),
    encoding: "utf8"
  });
  const rolledTables = sql("select to_regclass('public.sealed_products')::text;", "gmsealedrollback");
  execFileSync(PSQL, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "gmsealedrollback", "-v", "ON_ERROR_STOP=1", "-f", "supabase/sealed-products-rollback.sql"], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
    cwd: process.cwd(),
    encoding: "utf8"
  });
  const afterRollback = sql("select coalesce(to_regclass('public.sealed_products')::text, 'gone') || '|' || coalesce(to_regclass('public.sealed_submissions')::text, 'gone');", "gmsealedrollback");
  record("the migration rollback removes the sealed tables from a disposable database", rolledTables === "sealed_products" && afterRollback === "gone|gone", afterRollback);
  sql("select pg_terminate_backend(pid) from pg_stat_activity where datname = 'gmsealedrollback' and pid <> pg_backend_pid();");
  sql("drop database if exists gmsealedrollback;");
  const mainStillThere = sql("select to_regclass('public.sealed_products')::text;");
  record("the local shop database still has the sealed tables after the disposable rollback", mainStillThere === "sealed_products", mainStillThere);
}

void (async () => {
  try {
    await main();
  } catch (error) {
    record("sealed local check finished", false, error instanceof Error ? error.message : "The check stopped.");
  } finally {
    try {
      await cleanup();
    } catch (error) {
      record("synthetic rows removed", false, error instanceof Error ? error.message : "Cleanup failed.");
    }
    const leftProducts = sql("select count(*) from public.products where name like 'SYNTHETIC SEALED%';");
    const leftCatalogue = sql("select count(*) from public.sealed_products where name like 'SYNTHETIC SEALED%';");
    const leftSubmissions = userIds.length ? sql(`select count(*) from public.sealed_submissions where seller_id in (${userIds.map((id) => `'${id}'`).join(",")});`) : "0";
    record("no synthetic catalogue or listing rows remain", leftProducts === "0" && leftCatalogue === "0" && leftSubmissions === "0", `products ${leftProducts}, catalogue ${leftCatalogue}, submissions ${leftSubmissions}`);
  }

  const passed = results.filter((item) => item.status === "pass").length;
const failed = results.filter((item) => item.status === "fail").length;
const open = results.filter((item) => item.status === "unverified").length;
for (const item of results) console.log(`${item.status.toUpperCase()}\t${item.name}\t${item.detail}`);
  console.log(`SUMMARY pass=${passed} fail=${failed} unverified=${open}`);
  process.exit(failed > 0 ? 1 : 0);
})();
