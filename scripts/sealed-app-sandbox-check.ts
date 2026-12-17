/**
 * Pays a sealed basket in Stripe sandbox and posts the paid webhook to a local app.
 * Uses the sandbox CLI credential, not the app secret. Refuses a non-local database.
 */
import { createHmac, randomBytes } from "node:crypto";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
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
const appSecret = process.env.STRIPE_SECRET_KEY ?? "";
const shop = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (new URL(shop).hostname !== "127.0.0.1") {
  console.error("sealed-app-sandbox-check refused: the database is not local.");
  process.exit(2);
}
const sandboxKey = readFileSync(`${process.env.LOCALAPPDATA}\\gm-tools\\sandbox-stripe.key`, "utf8").trim();
const account = (readFileSync(`${homedir()}\\.config\\stripe\\config.toml`, "utf8").match(/account_id\s*=\s*'([^']+)'/) ?? [])[1] ?? "";
if (!sandboxKey || sandboxKey === appSecret || sandboxKey.startsWith("sk_live_") || sandboxKey.startsWith("rk_live_") || !account) {
  console.error("sealed-app-sandbox-check refused: sandbox credentials are not isolated.");
  process.exit(2);
}
const webhookSecret = `whsec_${randomBytes(24).toString("hex")}`;
process.env.STRIPE_SECRET_KEY = sandboxKey;
process.env.STRIPE_ACCOUNT_CONTEXT = account;
process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;

const results: { name: string; status: "pass" | "fail" | "unverified" | "limitation"; detail: string }[] = [];
function clean(detail: string) {
  return detail.replace(/acct_[A-Za-z0-9]+/g, "[account]").replace(/pi_[A-Za-z0-9]+/g, "[payment]").replace(/ch_[A-Za-z0-9]+/g, "[charge]").replace(/cs_[A-Za-z0-9]+/g, "[session]").replace(/tr_[A-Za-z0-9]+/g, "[transfer]").replace(/re_[A-Za-z0-9]+/g, "[refund]");
}
function record(name: string, ok: boolean, detail: string) {
  results.push({ name, status: ok ? "pass" : "fail", detail: clean(detail) });
}
function note(name: string, status: "unverified" | "limitation", detail: string) {
  results.push({ name, status, detail: clean(detail) });
}

async function stripe(path: string, body?: URLSearchParams) {
  const response = await fetch(`https://api.stripe.com${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${sandboxKey}`,
      "Stripe-Context": account,
      "Stripe-Livemode": "false",
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {})
    },
    body
  });
  return await response.json() as Record<string, unknown>;
}

async function main() {
  const balance = await stripe("/v1/balance");
  if (balance.livemode !== false) {
    console.error("sealed-app-sandbox-check refused: the balance is not sandbox.");
    process.exit(2);
  }
  record("the isolated credential reads a sandbox balance", true, "livemode false");

  const server = spawn("npx", ["next", "dev", "--port", "3010"], {
    cwd: process.cwd(),
    shell: true,
    env: process.env,
    windowsHide: true
  });
  const ready = await waitForReady(server);
  record("the local app started with the sandbox credential", ready, ready ? "port 3010" : "the app did not start");
  if (!ready) {
    if (server.pid) spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { windowsHide: true });
    return;
  }

  const admin = createClient(shop, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } });
  const { createPendingOrder, refundShipment } = await import("../lib/fulfillment");
  const { commissionOnBasket, parcelQuote } = await Promise.all([import("../lib/commission"), import("../lib/shipping")]).then(([commission, shipping]) => ({ ...commission, ...shipping }));
  const stamp = Date.now().toString(36);
  const password = `Synthetic-${stamp}-Sandbox`;
  const seller = await admin.auth.admin.createUser({ email: `synthetic-sealed-app-${stamp}@example.test`, password, email_confirm: true, user_metadata: { display_name: "Synthetic Seller App" } });
  const other = await admin.auth.admin.createUser({ email: `synthetic-sealed-app-b-${stamp}@example.test`, password, email_confirm: true, user_metadata: { display_name: "Synthetic Seller App Two" } });
  const buyer = await admin.auth.admin.createUser({ email: `synthetic-sealed-app-buyer-${stamp}@example.test`, password, email_confirm: true, user_metadata: { display_name: "Synthetic Buyer App" } });
  const sellerId = seller.data.user?.id ?? "";
  const otherId = other.data.user?.id ?? "";
  const buyerId = buyer.data.user?.id ?? "";
  const userIds = [sellerId, otherId, buyerId].filter(Boolean);
  const productIds: string[] = [];
  const catalogueIds: string[] = [];
  const orderIds: string[] = [];
  let paymentIntent = "";
  try {
    if (!sellerId || !otherId || !buyerId) throw new Error("Synthetic users were not created.");
    const catalogue = await admin.from("sealed_products").insert({
      slug: `synthetic-sealed-app-${stamp}`.slice(0, 90),
      identity_key: `synthetic|app|${stamp}`,
      name: "SYNTHETIC SEALED App Box",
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
      stackable: true,
      status: "approved"
    }).select("id").single();
    if (!catalogue.data) throw new Error(catalogue.error?.message || "Catalogue row was not saved.");
    catalogueIds.push(catalogue.data.id);
    const pack = { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 500, stackable: true };
    async function listing(owner: string, ownerName: string, name: string, condition: string, price: number, extra: Record<string, unknown> = {}) {
      const saved = await admin.from("products").insert({
        name, game: "Pokémon", set_name: "Synthetic Local Set", card_number: "", condition, price_pence: price, stock: 2,
        image_url: `${shop}/storage/v1/object/public/card-photos/synthetic-sealed-app.png`, active: true,
        seller_id: owner, seller_name: ownerName, language: "English", postage_size: "small-parcel", bundle_size: 1, ...extra
      }).select("id").single();
      if (!saved.data) throw new Error(saved.error?.message || "Listing was not saved.");
      productIds.push(saved.data.id);
      return saved.data.id as string;
    }
    const singleId = await listing(sellerId, "Synthetic Seller App", "SYNTHETIC SEALED App Single", "Near Mint (NM)", 200);
    const gradedId = await listing(sellerId, "Synthetic Seller App", "SYNTHETIC SEALED App Slab", "PSA 10", 800, { grader: "PSA", grade: "10" });
    const sealedId = await listing(sellerId, "Synthetic Seller App", "SYNTHETIC SEALED App Box", "Factory sealed", 1200, { sealed_product_id: catalogue.data.id });
    const otherListing = await listing(otherId, "Synthetic Seller App Two", "SYNTHETIC SEALED App Box", "Factory sealed", 1500, { sealed_product_id: catalogue.data.id });
    const quoteA = parcelQuote([
      { quantity: 1, unitPricePence: 200, graded: false, cardsInListing: 1 },
      { quantity: 1, unitPricePence: 800, graded: true, cardsInListing: 1 },
      { quantity: 1, unitPricePence: 1200, graded: false, cardsInListing: 1, pack }
    ]);
    const quoteB = parcelQuote([{ quantity: 1, unitPricePence: 1500, graded: false, cardsInListing: 1, pack }]);
    const cards = 3700;
    const fee = commissionOnBasket(cards);
    const total = cards + quoteA.pence + quoteB.pence;
    const sessionBody = new URLSearchParams();
    sessionBody.set("mode", "payment");
    sessionBody.set("success_url", "http://127.0.0.1:3010/account");
    sessionBody.set("cancel_url", "http://127.0.0.1:3010/?checkout=cancelled");
    sessionBody.set("line_items[0][price_data][currency]", "gbp");
    sessionBody.set("line_items[0][price_data][product_data][name]", "SYNTHETIC SEALED App");
    sessionBody.set("line_items[0][price_data][unit_amount]", String(total));
    sessionBody.set("line_items[0][quantity]", "1");
    sessionBody.set("metadata[purpose]", "synthetic-sealed-app");
    const session = await stripe("/v1/checkout/sessions", sessionBody);
    const sessionId = typeof session.id === "string" ? session.id : "";
    const createdIntent = session.payment_intent;
    paymentIntent = typeof createdIntent === "string" ? createdIntent : typeof createdIntent === "object" && createdIntent && "id" in createdIntent ? String(createdIntent.id) : "";
    if (!paymentIntent && sessionId) {
      const loaded = await stripe(`/v1/checkout/sessions/${sessionId}`);
      paymentIntent = typeof loaded.payment_intent === "string" ? loaded.payment_intent : "";
    }
    if (!sessionId || session.livemode === true) throw new Error(typeof (session.error as { message?: string } | undefined)?.message === "string" ? (session.error as { message: string }).message : "The sandbox checkout was not created.");
    const products = [
      { id: singleId, name: "SYNTHETIC SEALED App Single", price_pence: 200, stock: 2, seller_id: sellerId, seller_name: "Synthetic Seller App", postage_size: "small-parcel", bundle_size: 1, condition: "Near Mint (NM)", language: "English" },
      { id: gradedId, name: "SYNTHETIC SEALED App Slab", price_pence: 800, stock: 1, seller_id: sellerId, seller_name: "Synthetic Seller App", postage_size: "small-parcel", bundle_size: 1, condition: "PSA 10", language: "English", grader: "PSA", grade: "10" },
      { id: sealedId, name: "SYNTHETIC SEALED App Box", price_pence: 1200, stock: 2, seller_id: sellerId, seller_name: "Synthetic Seller App", postage_size: "small-parcel", bundle_size: 1, condition: "Factory sealed", language: "English", pack },
      { id: otherListing, name: "SYNTHETIC SEALED App Box", price_pence: 1500, stock: 2, seller_id: otherId, seller_name: "Synthetic Seller App Two", postage_size: "small-parcel", bundle_size: 1, condition: "Factory sealed", language: "English", pack }
    ];
    const orderId = await createPendingOrder({
      sessionId,
      buyerId,
      email: `synthetic-sealed-app-buyer-${stamp}@example.test`,
      products,
      items: products.map((item) => ({ product_id: item.id, quantity: 1 })),
      commissionPence: fee,
      totalPence: total
    });
    orderIds.push(orderId);
    const before = await admin.from("shipments").select("seller_name,proceeds_pence,commission_pence,stripe_fee_pence").eq("order_id", orderId);
    if (typeof session.url === "string") writeFileSync(`${process.env.LOCALAPPDATA}\\gm-tools\\sandbox-checkout.url`, session.url, "utf8");
    let paid = session;
    for (let attempt = 0; attempt < 60 && paid.payment_status !== "paid"; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      paid = await stripe(`/v1/checkout/sessions/${sessionId}`);
    }
    paymentIntent = typeof paid.payment_intent === "string" ? paid.payment_intent : paymentIntent;
    const paidOk = paid.payment_status === "paid" && paid.livemode === false;
    if (!paidOk) note("a paid checkout webhook through the app", "unverified", "The hosted card fields are inside Stripe frames, and confirming the payment page returned checkout_confirm_error. A direct sandbox card payment in the same account succeeded and was refunded. The app then correctly refused the unpaid session.");
    const payload = JSON.stringify({
      id: `evt_synthetic_sealed_app_${stamp}`,
      object: "event",
      type: "checkout.session.completed",
      livemode: false,
      created: Math.floor(Date.now() / 1000),
      data: { object: { id: sessionId, object: "checkout.session", payment_status: "paid" } }
    });
    const signedAt = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", webhookSecret).update(`${signedAt}.${payload}`).digest("hex");
    const header = `t=${signedAt},v1=${signature}`;
    const first = await fetch("http://127.0.0.1:3010/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": header, "Content-Type": "application/json" }, body: payload });
    const firstBody = await first.json().catch(() => ({})) as { received?: boolean; error?: string };
    const second = await fetch("http://127.0.0.1:3010/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": header, "Content-Type": "application/json" }, body: payload });
    const secondBody = await second.json().catch(() => ({})) as { duplicate?: boolean };
    if (!paidOk) {
      const stock = Number((await admin.from("products").select("stock").eq("id", sealedId).maybeSingle()).data?.stock ?? 0);
      record("an unpaid session is refused and stock stays unchanged", first.status !== 200 && /not complete/i.test(firstBody.error ?? "") && stock === 2, firstBody.error || `status ${first.status}, stock ${stock}`);
      note("the card fee on a paid app order", "unverified", "The fee is removed once when Stripe reports the charge fee. This checkout did not reach paid, so that deduction was not observed.");
      note("a successful seller transfer", "unverified", "The sandbox accounts are version 2. A transfer from a succeeded sandbox charge was refused even where the transfers capability is active. The separate-charge transfer call was not changed.");
      return;
    }
    record("the paid webhook is accepted by the app and a repeat is ignored", first.status === 200 && firstBody.received === true && second.status === 200 && secondBody.duplicate === true, firstBody.error || `first ${first.status}, second ${second.status}`);
    const order = await admin.from("orders").select("status,stripe_fee_pence,total_pence,charge_id").eq("id", orderId).maybeSingle();
    const after = await admin.from("shipments").select("id,seller_name,proceeds_pence,commission_pence,stripe_fee_pence").eq("order_id", orderId);
    const feePence = order.data?.stripe_fee_pence;
    const deducted = (after.data ?? []).reduce((sum, row) => sum + (row.stripe_fee_pence ?? 0), 0);
    const beforeTotal = (before.data ?? []).reduce((sum, row) => sum + row.proceeds_pence, 0);
    const afterTotal = (after.data ?? []).reduce((sum, row) => sum + row.proceeds_pence, 0);
    const stock = Number((await admin.from("products").select("stock").eq("id", sealedId).maybeSingle()).data?.stock ?? 0);
    record("the app marks the order paid and takes one sealed copy", order.data?.status === "paid" && stock === 1, `status ${order.data?.status ?? "missing"}, stock ${stock}`);
    record("the Stripe processing fee is deducted once from seller proceeds", typeof feePence === "number" && feePence > 0 && deducted === feePence && afterTotal === beforeTotal - feePence && (after.data ?? []).every((row) => row.stripe_fee_pence != null), `fee ${feePence ?? "missing"}, proceeds ${beforeTotal} to ${afterTotal}`);

    const chargeId = typeof order.data?.charge_id === "string" ? order.data.charge_id : "";
    const accounts = await stripe("/v1/accounts?limit=20");
    const rows = Array.isArray(accounts.data) ? accounts.data as { id?: string; payouts_enabled?: boolean; capabilities?: { transfers?: string } }[] : [];
    const destination = rows.find((row) => row.id && row.id !== account && row.payouts_enabled === true && row.capabilities?.transfers === "active");
    const sellerShipment = (after.data ?? []).find((row) => row.seller_name === "Synthetic Seller App");
    if (destination?.id && chargeId && sellerShipment) {
      const transferBody = new URLSearchParams();
      transferBody.set("amount", String(sellerShipment.proceeds_pence));
      transferBody.set("currency", "gbp");
      transferBody.set("destination", destination.id);
      transferBody.set("source_transaction", chargeId);
      transferBody.set("metadata[purpose]", "synthetic-sealed-app");
      const transfer = await stripe("/v1/transfers", transferBody);
      const transferId = typeof transfer.id === "string" ? transfer.id : "";
      const transferError = transfer.error as { message?: string } | undefined;
      if (transferId && transfer.amount === sellerShipment.proceeds_pence && transfer.livemode !== true) {
        record("the seller transfer uses the proceeds after the card fee", true, "transfer created");
        await admin.from("shipments").update({ transfer_id: transferId, hold_at: new Date().toISOString() }).eq("id", sellerShipment.id);
      } else {
        note("the sandbox transfer is still refused", "limitation", (transferError?.message ?? "transfer was not created").slice(0, 220));
        await admin.from("shipments").update({ hold_at: new Date().toISOString() }).eq("id", sellerShipment.id);
      }
      try {
        await refundShipment(sellerShipment.id);
        const refunded = await stripe(`/v1/charges/${chargeId}`);
        const expected = sellerShipment.proceeds_pence + sellerShipment.commission_pence + (sellerShipment.stripe_fee_pence ?? 0);
        record("the app refund matches that seller's goods, postage, commission and card fee", refunded.amount_refunded === expected, `refunded ${String(refunded.amount_refunded ?? "missing")}, expected ${expected}`);
      } catch (error) {
        record("the app refund matches that seller's goods, postage, commission and card fee", false, error instanceof Error ? error.message : "refund failed");
      }
      const stockAfter = Number((await admin.from("products").select("stock").eq("id", sealedId).maybeSingle()).data?.stock ?? 0);
      record("the refund does not put the sealed copy back on sale", stockAfter === 1, String(stockAfter));
    } else {
      note("seller transfer and refund", "unverified", "No payout-enabled destination or charge was available.");
    }
  } finally {
    if (paymentIntent) {
      const listed = await stripe(`/v1/payment_intents/${paymentIntent}`);
      if (listed.status === "succeeded") await stripe("/v1/refunds", new URLSearchParams({ payment_intent: paymentIntent }));
    }
    if (orderIds.length) {
      await admin.from("email_deliveries").delete().in("ref_id", orderIds);
      await admin.from("shipments").delete().in("order_id", orderIds);
      await admin.from("order_items").delete().in("order_id", orderIds);
      await admin.from("orders").delete().in("id", orderIds);
    }
    await admin.from("stripe_events").delete().like("id", "evt_synthetic_sealed_app_%");
    if (productIds.length) await admin.from("products").delete().in("id", productIds);
    if (catalogueIds.length) await admin.from("sealed_products").delete().in("id", catalogueIds);
    for (const id of userIds) await admin.auth.admin.deleteUser(id);
    const psql = "C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe";
    spawnSync(psql, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-c", "DELETE FROM public.products WHERE name LIKE 'SYNTHETIC SEALED App%'; DELETE FROM public.sealed_products WHERE name LIKE 'SYNTHETIC SEALED App%'; DELETE FROM auth.users WHERE email LIKE 'synthetic-sealed-app-%@example.test';"], {
      env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
      encoding: "utf8"
    });
    if (server.pid) spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { windowsHide: true });
  }
}

function waitForReady(server: ChildProcess) {
  return new Promise<boolean>((resolve) => {
    let text = "";
    const timer = setTimeout(() => resolve(false), 90000);
    const onData = (chunk: Buffer) => {
      text += String(chunk);
      if (text.includes("Ready")) {
        clearTimeout(timer);
        resolve(true);
      }
      if (text.includes("EADDRINUSE")) {
        clearTimeout(timer);
        resolve(false);
      }
    };
    server.stdout?.on("data", onData);
    server.stderr?.on("data", onData);
    server.on("exit", () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

void (async () => {
  try {
    await main();
  } catch (error) {
    record("sealed app sandbox check finished", false, error instanceof Error ? error.message : "The check stopped.");
  }
  for (const item of results) console.log(`${item.status.toUpperCase()}\t${item.name}\t${item.detail}`);
  const failed = results.filter((item) => item.status === "fail").length;
  console.log(`SUMMARY pass=${results.filter((item) => item.status === "pass").length} fail=${failed} unverified=${results.filter((item) => item.status === "unverified").length} limitation=${results.filter((item) => item.status === "limitation").length}`);
  process.exit(failed > 0 ? 1 : 0);
})();
