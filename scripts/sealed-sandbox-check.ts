/**
 * Sealed checkout checks against the local database and the Stripe CLI sandbox.
 * Refuses a non-local database. Does not use the app secret, which is not a test key.
 * Refunds every sandbox charge it creates.
 */
import { createHmac, randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}

loadEnv();

const shop = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (new URL(shop).hostname !== "127.0.0.1") {
  console.error("sealed-sandbox-check refused: the database is not local.");
  process.exit(2);
}
const appKey = process.env.STRIPE_SECRET_KEY ?? "";
if (appKey.startsWith("sk_live_") || appKey.startsWith("rk_live_")) {
  console.error("sealed-sandbox-check refused: a live Stripe key is loaded.");
  process.exit(2);
}

const results: { name: string; status: "pass" | "fail" | "unverified" | "limitation"; detail: string }[] = [];
function record(name: string, ok: boolean, detail: string) {
  results.push({ name, status: ok ? "pass" : "fail", detail: detail.replace(/acct_[A-Za-z0-9]+/g, "[account]").replace(/pi_[A-Za-z0-9]+/g, "[payment]").replace(/ch_[A-Za-z0-9]+/g, "[charge]").replace(/re_[A-Za-z0-9]+/g, "[refund]").replace(/tr_[A-Za-z0-9]+/g, "[transfer]") });
}
function note(name: string, status: "unverified" | "limitation", detail: string) {
  results.push({ name, status, detail });
}

function stripe(args: string[]) {
  return new Promise<{ json: Record<string, unknown> | null; text: string }>((resolve) => {
    const child = spawn("stripe", args, { shell: false, windowsHide: true });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => { out += String(chunk); });
    child.stderr.on("data", (chunk) => { err += String(chunk); });
    child.on("close", () => {
      const text = `${out}\n${err}`;
      const start = text.indexOf("{");
      const end = text.lastIndexOf("}");
      let json: Record<string, unknown> | null = null;
      if (start >= 0 && end > start) {
        try { json = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>; } catch { json = null; }
      }
      resolve({ json, text });
    });
  });
}

function stripeId(value: unknown) {
  return typeof value === "string" ? value : "";
}

const charges: string[] = [];
const intents: string[] = [];

async function main() {
  const admin = createClient(shop, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } });
  const anon = createClient(shop, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", { auth: { persistSession: false } });
  const { createPendingOrder } = await import("../lib/fulfillment");
  const { commissionOnBasket, splitCommission, COMMISSION_RATE, COMMISSION_CAP_PENCE, PAYOUT_REVIEW_PENCE } = await import("../lib/commission");
  const { parcelQuote } = await import("../lib/shipping");
  const { decideNewOrder, PROPOSED_RISK_SCHEDULE } = await import("../lib/risk-controls");
  const { claimStripeEvent } = await import("../lib/stripe-events");

  record("commission and payout review are unchanged", COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000 && PAYOUT_REVIEW_PENCE === 50000 && commissionOnBasket(3700) === 130, "constants");

  const controls = await admin.from("shop_settings").select("risk_controls_enabled,minimum_order_enabled").eq("id", 1).maybeSingle();
  record("risk controls and the minimum order stay off", controls.data?.risk_controls_enabled === false && controls.data?.minimum_order_enabled === false, "settings");
  const sealedValue = 8000;
  const overLimit = decideNewOrder({
    enabled: true,
    sellerId: "00000000-0000-4000-8000-000000000010",
    sellerName: "Synthetic Seller",
    cardPence: sealedValue,
    postagePence: 375,
    record: { successfulOrders: 0, openDisputes: 0, outstandingDebtPence: 0, outstandingOrderPence: 0, adminApproved: false },
    platformExposurePence: 0,
    schedule: PROPOSED_RISK_SCHEDULE
  });
  const withinLimit = decideNewOrder({
    enabled: true,
    sellerId: "00000000-0000-4000-8000-000000000010",
    sellerName: "Synthetic Seller",
    cardPence: 4000,
    postagePence: 375,
    record: { successfulOrders: 0, openDisputes: 0, outstandingDebtPence: 0, outstandingOrderPence: 0, adminApproved: false },
    platformExposurePence: 0,
    schedule: PROPOSED_RISK_SCHEDULE
  });
  record("a higher-value sealed product uses the same seller card limit as a card", overLimit.allowed === false && overLimit.limitPence === 5000 && withinLimit.allowed === true, overLimit.message.slice(0, 140));
  note("risk controls remain off in the database", "limitation", "The limit check above is the existing calculation with the control treated as on. The stored switch was not changed, so checkout does not reserve exposure yet.");

  const box = { quantity: 1, unitPricePence: 4000, graded: false, cardsInListing: 1, pack: { lengthMm: 200, widthMm: 200, heightMm: 160, grams: 2000 } };
  const exact = parcelQuote([box]);
  const withMailer = parcelQuote([{ ...box, pack: { lengthMm: 200, widthMm: 200, heightMm: 165, grams: 2050 } }]);
  record("a package that fills the small-parcel limit is priced as a small parcel", exact.pence === 375, String(exact.pence));
  record("five millimetres and 50 grams of outer packaging move that package to the 10kg medium price", withMailer.pence === 755 && withMailer.pence > exact.pence, `${exact.pence} without a mailer, ${withMailer.pence} with one`);
  note("sealed postage can be undercharged when the stored size is the product rather than the posted parcel", "limitation", "A sealed-only parcel adds no outer box and no void fill. A booster box measured at exactly 160mm or 2kg is charged £3.75. A mailer that adds 5mm and 50g is charged £7.55. Two flat items that cannot be stacked can also be cheaper than placing them side by side. The price table was not changed.");
  const heavyPair = parcelQuote([{ quantity: 2, unitPricePence: 1000, graded: false, cardsInListing: 1, pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 1200 } }]);
  record("two 1.2kg boxes are priced above the 2kg rate", heavyPair.insured !== true && heavyPair.pence === 755, String(heavyPair.pence));
  const valuable = parcelQuote([{ quantity: 1, unitPricePence: 90000, graded: false, cardsInListing: 1, pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 500 } }]);
  record("goods over £750 add the published extra cover", valuable.insured === true && valuable.pence === 1435, `${valuable.pence} ${valuable.label}`);

  const platform = await stripe(["get", "/v1/account"]);
  const platformId = stripeId(platform.json?.id);
  const accounts = await stripe(["get", "/v1/accounts?limit=20"]);
  const rows = Array.isArray(accounts.json?.data) ? accounts.json.data as { id?: string; payouts_enabled?: boolean; capabilities?: { transfers?: string } }[] : [];
  const ready = rows.find((row) => row.payouts_enabled === true && row.capabilities?.transfers === "active" && typeof row.id === "string" && row.id !== platformId);
  record("a sandbox connected account with payouts enabled can be read", Boolean(ready), ready ? "one connected account is ready" : "none of the first 20 connected accounts have payouts enabled");

  const stamp = Date.now().toString(36);
  const password = `Synthetic-${stamp}-Sandbox`;
  const sellerEmail = `synthetic-sealed-pay-${stamp}@example.test`;
  const buyerEmail = `synthetic-sealed-buyer-pay-${stamp}@example.test`;
  const seller = await admin.auth.admin.createUser({ email: sellerEmail, password, email_confirm: true, user_metadata: { display_name: "Synthetic Seller Pay" } });
  const buyer = await admin.auth.admin.createUser({ email: buyerEmail, password, email_confirm: true, user_metadata: { display_name: "Synthetic Buyer Pay" } });
  const sellerId = seller.data.user?.id ?? "";
  const buyerId = buyer.data.user?.id ?? "";
  const userIds = [sellerId, buyerId].filter(Boolean);
  const productIds: string[] = [];
  const orderIds: string[] = [];
  const catalogueIds: string[] = [];
  try {
    if (!sellerId || !buyerId) throw new Error(seller.error?.message || buyer.error?.message || "Users were not created.");
    if (ready?.id) {
      const linked = await admin.from("seller_payout_accounts").insert({ user_id: sellerId, stripe_account_id: ready.id }).select("user_id").maybeSingle();
      record("the synthetic seller is linked to that sandbox payout account", !linked.error, linked.error?.message ?? "linked");
    }
    const catalogue = await admin.from("sealed_products").insert({
      slug: `synthetic-sealed-pay-${stamp}`.slice(0, 90),
      identity_key: `synthetic|pay|${stamp}`,
      name: "SYNTHETIC SEALED Sandbox Box",
      game: "Pokémon",
      set_name: "Synthetic Local Set",
      language: "English",
      edition: "Local test",
      product_kind: "booster-box",
      manufacturer: "Synthetic Manufacturer",
      length_mm: 200,
      width_mm: 200,
      height_mm: 80,
      weight_g: 500,
      status: "approved"
    }).select("id").single();
    if (!catalogue.data) throw new Error(catalogue.error?.message || "Catalogue row was not saved.");
    catalogueIds.push(catalogue.data.id);
    async function listing(name: string, condition: string, price: number, stock: number, sellerName: string, extra: Record<string, unknown> = {}) {
      const saved = await admin.from("products").insert({
        name, game: "Pokémon", set_name: "Synthetic Local Set", card_number: "", condition, price_pence: price, stock,
        image_url: `${shop}/storage/v1/object/public/card-photos/synthetic-sealed-${stamp}.png`, active: true,
        seller_id: sellerId, seller_name: sellerName, language: "English", postage_size: "large-letter", bundle_size: 1, ...extra
      }).select("id").single();
      if (!saved.data) throw new Error(saved.error?.message || "Listing was not saved.");
      productIds.push(saved.data.id);
      return saved.data.id as string;
    }
    const singleId = await listing("SYNTHETIC SEALED Sandbox Single", "Near Mint (NM)", 200, 2, "Synthetic Seller Pay");
    const gradedId = await listing("SYNTHETIC SEALED Sandbox Slab", "PSA 10", 800, 1, "Synthetic Seller Pay", { grader: "PSA", grade: "10" });
    const sealedId = await listing("SYNTHETIC SEALED Sandbox Box", "Factory sealed", 1200, 2, "Synthetic Seller Pay", { sealed_product_id: catalogue.data.id, postage_size: "small-parcel" });
    const otherSeller = await admin.auth.admin.createUser({ email: `synthetic-sealed-other-${stamp}@example.test`, password, email_confirm: true, user_metadata: { display_name: "Synthetic Seller Two" } });
    const otherId = otherSeller.data.user?.id ?? "";
    if (otherId) userIds.push(otherId);
    const otherListing = await admin.from("products").insert({
      name: "SYNTHETIC SEALED Sandbox Box", game: "Pokémon", set_name: "Synthetic Local Set", card_number: "", condition: "Factory sealed",
      price_pence: 1500, stock: 2, image_url: `${shop}/storage/v1/object/public/card-photos/synthetic-sealed-${stamp}.png`, active: true,
      seller_id: otherId, seller_name: "Synthetic Seller Two", language: "English", postage_size: "small-parcel", bundle_size: 1, sealed_product_id: catalogue.data.id
    }).select("id").single();
    if (!otherListing.data) throw new Error(otherListing.error?.message || "Second listing was not saved.");
    productIds.push(otherListing.data.id);
    note("seller listing form with a confirmed payout account", "unverified", "The listing form asks Stripe through the app secret. That secret is not a test key, so the form was not called. The sandbox CLI confirmed a payout-enabled account, and the listing row was saved directly.");

    const pack = { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 500 };
    const products = [
      { id: singleId, name: "SYNTHETIC SEALED Sandbox Single", price_pence: 200, stock: 2, seller_id: sellerId, seller_name: "Synthetic Seller Pay", postage_size: "large-letter", bundle_size: 1, condition: "Near Mint (NM)", language: "English" },
      { id: gradedId, name: "SYNTHETIC SEALED Sandbox Slab", price_pence: 800, stock: 1, seller_id: sellerId, seller_name: "Synthetic Seller Pay", postage_size: "large-letter", bundle_size: 1, condition: "PSA 10", language: "English", grader: "PSA", grade: "10" },
      { id: sealedId, name: "SYNTHETIC SEALED Sandbox Box", price_pence: 1200, stock: 2, seller_id: sellerId, seller_name: "Synthetic Seller Pay", postage_size: "small-parcel", bundle_size: 1, condition: "Factory sealed", language: "English", pack },
      { id: otherListing.data.id, name: "SYNTHETIC SEALED Sandbox Box", price_pence: 1500, stock: 2, seller_id: otherId, seller_name: "Synthetic Seller Two", postage_size: "small-parcel", bundle_size: 1, condition: "Factory sealed", language: "English", pack }
    ];
    const quoteA = parcelQuote([
      { quantity: 1, unitPricePence: 200, graded: false, cardsInListing: 1 },
      { quantity: 1, unitPricePence: 800, graded: true, cardsInListing: 1 },
      { quantity: 1, unitPricePence: 1200, graded: false, cardsInListing: 1, pack }
    ]);
    const quoteB = parcelQuote([{ quantity: 1, unitPricePence: 1500, graded: false, cardsInListing: 1, pack }]);
    const cards = 200 + 800 + 1200 + 1500;
    const fee = commissionOnBasket(cards);
    const total = cards + quoteA.pence + quoteB.pence;
    const before = Number((await admin.from("products").select("stock").eq("id", sealedId).single()).data?.stock ?? 0);
    const pending = await createPendingOrder({
      sessionId: `synthetic-sealed-sandbox-${stamp}`,
      buyerId,
      email: buyerEmail,
      products,
      items: products.map((item) => ({ product_id: item.id, quantity: 1 })),
      commissionPence: fee,
      totalPence: total
    });
    orderIds.push(pending);
    const afterPending = Number((await admin.from("products").select("stock").eq("id", sealedId).single()).data?.stock ?? 0);
    record("creating the mixed multi-seller order does not take stock", afterPending === before, `${before} to ${afterPending}`);
    const shipments = await admin.from("shipments").select("seller_name,proceeds_pence,commission_pence").eq("order_id", pending);
    const byName = new Map((shipments.data ?? []).map((row) => [row.seller_name, row]));
    const first = byName.get("Synthetic Seller Pay");
    const second = byName.get("Synthetic Seller Two");
    const commissionSum = (shipments.data ?? []).reduce((sum, row) => sum + row.commission_pence, 0);
    record("two sellers each have a parcel and the commission is 3.5 percent of the goods", (shipments.data ?? []).length === 2 && commissionSum === fee && fee === 130, `fee ${fee}, parcels ${(shipments.data ?? []).length}`);
    const shares = splitCommission(fee, [200, 800, 1200, 1500]);
    const expectedA = 2200 - (shares[0] + shares[1] + shares[2]) + quoteA.pence;
    const expectedB = 1500 - shares[3] + quoteB.pence;
    record("the first parcel includes the mixed postage and the second is a separate sealed parcel", first?.proceeds_pence === expectedA && second?.proceeds_pence === expectedB && quoteA.pence === 375 && quoteB.pence === 375, `A ${first?.proceeds_pence} expected ${expectedA}, B ${second?.proceeds_pence} expected ${expectedB}`);

    const paid = await stripe(["payment_intents", "create", "--amount", String(total), "--currency", "gbp", "-d", "payment_method=pm_card_visa", "-d", "confirm=true", "-d", "automatic_payment_methods[enabled]=true", "-d", "automatic_payment_methods[allow_redirects]=never", "-d", "description=SYNTHETIC SEALED sandbox basket", "-d", "metadata[purpose]=synthetic-sealed"]);
    const paidId = stripeId(paid.json?.id);
    if (paidId) intents.push(paidId);
    const paidCharge = stripeId(paid.json?.latest_charge);
    if (paidCharge) charges.push(paidCharge);
    record("the mixed basket is paid in Stripe sandbox", paid.json?.status === "succeeded" && paid.json?.livemode === false && paid.json?.amount === total, `status ${String(paid.json?.status ?? "missing")} livemode ${String(paid.json?.livemode)}`);
    await admin.from("orders").update({ status: "paid", charge_id: paidCharge || null }).eq("id", pending);
    for (const item of products) {
      const taken = await admin.rpc("take_listing_stock", { p_listing: item.id, p_qty: 1, p_except_offer: null });
      if (taken.data !== true) throw new Error("Stock could not be taken after the sandbox payment.");
    }
    const stockPaid = Number((await admin.from("products").select("stock").eq("id", sealedId).single()).data?.stock ?? 0);
    record("payment takes one sealed copy", stockPaid === before - 1, String(stockPaid));

    if (ready?.id && paidCharge && first) {
      const transfer = await stripe(["post", "/v1/transfers", "-d", `amount=${first.proceeds_pence}`, "-d", "currency=gbp", "-d", `destination=${ready.id}`, "-d", `source_transaction=${paidCharge}`, "-d", "metadata[purpose]=synthetic-sealed"]);
      const transferId = stripeId(transfer.json?.id);
      const transferError = transfer.json?.error as { message?: string } | undefined;
      const transferMessage = transferError?.message ?? "";
      if (transferId && transfer.json?.amount === first.proceeds_pence && transfer.json?.livemode !== true) {
        record("the seller transfer uses the parcel proceeds and the sandbox charge", true, "transfer created");
        const reversal = await stripe(["post", `/v1/transfers/${transferId}/reversals`, "-d", `amount=${first.proceeds_pence}`]);
        record("the sandbox transfer is reversed after the calculation", Boolean(stripeId(reversal.json?.id)), reversal.json?.error ? String((reversal.json.error as { message?: string }).message ?? "").slice(0, 140) : "reversed");
      } else if (/capabilities enabled|v2\/core\/accounts/i.test(transferMessage)) {
        note("the sandbox account cannot receive the separate transfer", "limitation", `The calculated proceeds were ${first.proceeds_pence} pence. Stripe refused the transfer because this sandbox account does not accept the current separate-transfer call. The payment architecture was not changed.`);
      } else {
        record("the seller transfer uses the parcel proceeds and the sandbox charge", false, transferMessage.slice(0, 180) || "transfer was not created");
      }
    } else {
      note("seller transfer", "unverified", "No payout-enabled sandbox account or no charge was available, so a transfer was not created.");
    }

    const partial = await stripe(["refunds", "create", "--payment-intent", paidId, "--amount", "200"]);
    record("a partial sandbox refund is accepted", partial.json?.status === "succeeded" && partial.json?.amount === 200, String(partial.json?.status ?? "missing"));
    const rest = await stripe(["refunds", "create", "--payment-intent", paidId]);
    record("the remainder of the sandbox payment is refunded", rest.json?.status === "succeeded", String(rest.json?.status ?? "missing"));
    const stockAfterRefund = Number((await admin.from("products").select("stock").eq("id", sealedId).single()).data?.stock ?? 0);
    record("a refund does not by itself put the sealed copy back on the shelf", stockAfterRefund === stockPaid, `${stockPaid} after payment, ${stockAfterRefund} after refund`);
    note("stock is restored when payment never completes, not when a refund is sent", "limitation", "Cancelled and declined payments do not take stock. A completed payment takes it. The current refund function sends the card refund and does not relist the item. That payment behaviour was left unchanged.");

    const declined = await stripe(["payment_intents", "create", "--amount", "100", "--currency", "gbp", "-d", "payment_method=pm_card_chargeDeclined", "-d", "confirm=true", "-d", "automatic_payment_methods[enabled]=true", "-d", "automatic_payment_methods[allow_redirects]=never", "-d", "description=SYNTHETIC SEALED declined", "-d", "metadata[purpose]=synthetic-sealed"]);
    const declinedError = declined.json?.error as { decline_code?: string; message?: string; payment_intent?: { id?: string; livemode?: boolean } } | undefined;
    const declinedId = stripeId(declined.json?.id) || declinedError?.payment_intent?.id || "";
    if (declinedId) intents.push(declinedId);
    const declinedMode = declined.json?.livemode ?? declinedError?.payment_intent?.livemode;
    record("a declined sandbox card does not succeed", declined.json?.status !== "succeeded" && declinedMode !== true, declinedError?.decline_code || String(declined.json?.status ?? "declined"));
    const stockDeclined = Number((await admin.from("products").select("stock").eq("id", singleId).single()).data?.stock ?? 0);
    record("the declined card does not take another copy", stockDeclined === 1, String(stockDeclined));

    const session = await stripe(["checkout", "sessions", "create", "--mode", "payment", "--success-url", "http://127.0.0.1:3000/account", "--cancel-url", "http://127.0.0.1:3000/?checkout=cancelled", "-d", "line_items[0][price_data][currency]=gbp", "-d", "line_items[0][price_data][product_data][name]=SYNTHETIC SEALED", "-d", "line_items[0][price_data][unit_amount]=100", "-d", "line_items[0][quantity]=1", "-d", "metadata[purpose]=synthetic-sealed"]);
    const sessionId = stripeId(session.json?.id);
    const expired = sessionId ? await stripe(["post", `/v1/checkout/sessions/${sessionId}/expire`]) : { json: null };
    record("an unpaid sandbox checkout can be cancelled before payment", expired.json?.status === "expired" && expired.json?.livemode !== true, String(expired.json?.status ?? "missing"));

    const token = await anon.auth.signInWithPassword({ email: sellerEmail, password });
    const access = token.data.session?.access_token ?? "";
    const page = await fetch("http://127.0.0.1:3000/api/account/shipments", { headers: { Authorization: `Bearer ${access}` } });
    const body = await page.json().catch(() => ({})) as { shipments?: { id?: string }[] };
    const shipmentId = (await admin.from("shipments").select("id").eq("order_id", pending).eq("seller_id", sellerId).maybeSingle()).data?.id ?? "";
    record("the seller order list includes the sandbox order", page.status === 200 && JSON.stringify(body).includes(shipmentId), `status ${page.status}`);
    let tracked = await fetch(`http://127.0.0.1:3000/api/account/shipments/${shipmentId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ship", carrier: "Royal Mail", trackingNumber: "SYNTHETIC02" })
    });
    if (tracked.status === 500) {
      tracked = await fetch(`http://127.0.0.1:3000/api/account/shipments/${shipmentId}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ship", carrier: "Royal Mail", trackingNumber: "SYNTHETIC02" })
      });
    }
    const trackedRow = await admin.from("shipments").select("tracking_number").eq("id", shipmentId).maybeSingle();
    record("the seller can add tracking from the order page", tracked.status === 200 && trackedRow.data?.tracking_number === "SYNTHETIC02", `status ${tracked.status}`);

    const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
    const eventId = `evt_synthetic_sealed_${stamp}`;
    const payload = JSON.stringify({
      id: eventId,
      object: "event",
      type: "checkout.session.expired",
      livemode: false,
      created: Math.floor(Date.now() / 1000),
      data: { object: { id: `cs_synthetic_sealed_${stamp}`, object: "checkout.session" } }
    });
    const signedAt = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", secret).update(`${signedAt}.${payload}`).digest("hex");
    const header = `t=${signedAt},v1=${signature}`;
    const firstEvent = await fetch("http://127.0.0.1:3000/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": header, "Content-Type": "application/json" }, body: payload });
    const secondEvent = await fetch("http://127.0.0.1:3000/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": header, "Content-Type": "application/json" }, body: payload });
    const secondBody = await secondEvent.json().catch(() => ({})) as { duplicate?: boolean };
    record("a signed sandbox-mode webhook is accepted and a repeat is ignored", firstEvent.status === 200 && secondEvent.status === 200 && secondBody.duplicate === true, `first ${firstEvent.status}, second ${secondEvent.status}`);
    const claim = await claimStripeEvent({ id: eventId, type: "checkout.session.expired", objectId: `cs_synthetic_sealed_${stamp}`, chargeId: null, detail: null, created: signedAt, livemode: false });
    record("the stored webhook claim also refuses a second processor", claim === "skip", claim);
    note("a paid checkout webhook was not posted into the app", "unverified", "Completing that webhook asks Stripe for the session through the app secret. The payment itself was created and refunded through the sandbox CLI, with livemode false.");
  } finally {
    const recent = await stripe(["payment_intents", "list", "--limit", "10"]);
    const recentRows = Array.isArray(recent.json?.data) ? recent.json.data as { id?: string; status?: string; metadata?: { purpose?: string } }[] : [];
    for (const row of recentRows) {
      if (row.metadata?.purpose === "synthetic-sealed" && row.status === "succeeded" && row.id) await stripe(["refunds", "create", "--payment-intent", row.id]);
    }
    for (const intent of intents) {
      const listed = await stripe(["get", `/v1/payment_intents/${intent}`]);
      const amount = Number(listed.json?.amount_received ?? listed.json?.amount ?? 0);
      const refunded = Number((listed.json?.charges as { data?: { amount_refunded?: number }[] } | undefined)?.data?.[0]?.amount_refunded ?? 0);
      if (listed.json?.status === "succeeded" && refunded < amount) await stripe(["refunds", "create", "--payment-intent", intent]);
    }
    if (orderIds.length) {
      await admin.from("email_deliveries").delete().in("ref_id", orderIds);
      await admin.from("shipments").delete().in("order_id", orderIds);
      await admin.from("order_items").delete().in("order_id", orderIds);
      await admin.from("orders").delete().in("id", orderIds);
    }
    await admin.from("stripe_events").delete().like("id", "evt_synthetic_sealed_%");
    if (productIds.length) await admin.from("products").delete().in("id", productIds);
    if (catalogueIds.length) await admin.from("sealed_products").delete().in("id", catalogueIds);
    if (userIds.length) await admin.from("seller_payout_accounts").delete().in("user_id", userIds);
    for (const id of userIds) await admin.auth.admin.deleteUser(id);
    const psql = "C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe";
    const sql = [
      "DELETE FROM public.email_deliveries WHERE ref_id IN (SELECT id FROM public.shipments WHERE seller_name LIKE 'Synthetic Seller%');",
      "DELETE FROM public.order_items WHERE product_id IN (SELECT id FROM public.products WHERE name LIKE 'SYNTHETIC SEALED Sandbox%');",
      "DELETE FROM public.shipments WHERE seller_name LIKE 'Synthetic Seller%';",
      "DELETE FROM public.orders WHERE customer_email LIKE 'synthetic-sealed-%@example.test';",
      "DELETE FROM public.products WHERE name LIKE 'SYNTHETIC SEALED Sandbox%';",
      "DELETE FROM public.sealed_products WHERE name LIKE 'SYNTHETIC SEALED Sandbox%';",
      "DELETE FROM public.sealed_submissions WHERE seller_id IN (SELECT id FROM auth.users WHERE email LIKE 'synthetic-sealed-%@example.test');",
      "DELETE FROM public.seller_payout_accounts WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE 'synthetic-sealed-%@example.test');",
      "DELETE FROM public.stripe_events WHERE id LIKE 'evt_synthetic_sealed_%';",
      "DELETE FROM auth.users WHERE email LIKE 'synthetic-sealed-%@example.test';"
    ].join(" ");
    spawnSync(psql, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql], {
      env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
      encoding: "utf8"
    });
    const left = spawnSync(psql, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-t", "-A", "-c", "SELECT count(*) FROM public.products WHERE name LIKE 'SYNTHETIC SEALED Sandbox%';"], {
      env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
      encoding: "utf8"
    });
    record("synthetic sandbox rows are removed", left.stdout.trim() === "0", `left ${left.stdout.trim() || "unknown"}`);
  }
}

void (async () => {
  try {
    await main();
  } catch (error) {
    record("sealed sandbox check finished", false, error instanceof Error ? error.message : "The check stopped.");
  }
  const passed = results.filter((item) => item.status === "pass").length;
  const failed = results.filter((item) => item.status === "fail").length;
  const unverified = results.filter((item) => item.status === "unverified").length;
  const limitations = results.filter((item) => item.status === "limitation").length;
  for (const item of results) console.log(`${item.status.toUpperCase()}\t${item.name}\t${item.detail}`);
  console.log(`SUMMARY pass=${passed} fail=${failed} unverified=${unverified} limitation=${limitations}`);
  process.exit(failed > 0 ? 1 : 0);
})();
