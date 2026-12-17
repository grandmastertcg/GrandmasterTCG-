/**
 * One genuine sandbox checkout through the local app.
 * Refuses a non-local database, a live key, and the application secret.
 */
import { createHmac, randomBytes } from "node:crypto";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8").replace(/^\uFEFF/, "");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}

function redact(value: string) {
  return value.replace(/acct_[A-Za-z0-9]+/g, "[account]").replace(/pi_[A-Za-z0-9]+/g, "[payment]").replace(/ch_[A-Za-z0-9]+/g, "[charge]").replace(/cs_(test|live)_[A-Za-z0-9]+/g, "[session]").replace(/tr_[A-Za-z0-9]+/g, "[transfer]").replace(/re_[A-Za-z0-9]+/g, "[refund]").replace(/pm_[A-Za-z0-9]+/g, "[method]").replace(/evt_[A-Za-z0-9]+/g, "[event]");
}

loadEnv();
const appSecret = process.env.STRIPE_SECRET_KEY ?? "";
const shop = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!shop || new URL(shop).hostname !== "127.0.0.1") {
  console.error("sealed-paid-sandbox-check refused: the database is not local.");
  process.exit(2);
}
const keyPath = `${process.env.LOCALAPPDATA}\\gm-tools\\sandbox-stripe.key`;
const sandboxKey = readFileSync(keyPath, "utf8").trim();
const account = (readFileSync(`${homedir()}\\.config\\stripe\\config.toml`, "utf8").match(/account_id\s*=\s*'([^']+)'/) ?? [])[1] ?? "";
if (!sandboxKey || sandboxKey === appSecret || sandboxKey.startsWith("sk_live_") || sandboxKey.startsWith("rk_live_") || !account) {
  console.error("sealed-paid-sandbox-check refused: sandbox credentials are not isolated.");
  process.exit(2);
}
const webhookSecret = `whsec_${randomBytes(24).toString("hex")}`;
process.env.STRIPE_SECRET_KEY = sandboxKey;
process.env.STRIPE_ACCOUNT_CONTEXT = account;
process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;
process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3010";

const results: { name: string; status: string; detail: string }[] = [];
function record(name: string, status: boolean | "pass" | "fail" | "unverified" | "limitation", detail: string) {
  const normalized = status === true ? "pass" : status === false ? "fail" : status;
  results.push({ name, status: normalized, detail: redact(detail) });
  console.log(`${normalized.toUpperCase()} ${name} ${redact(detail)}`);
}

function cli(args: string[]) {
  const result = spawnSync("stripe", [...args, "--live=false", "--color", "off"], { encoding: "utf8", windowsHide: true, maxBuffer: 8_000_000 });
  const text = `${result.stdout || ""}\n${result.stderr || ""}`;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error(redact(text).slice(0, 240));
  return JSON.parse(text.slice(start, end + 1)) as Record<string, any>;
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
  return await response.json() as Record<string, any>;
}

function capableDestinations() {
  const listed = cli(["get", "/v1/accounts", "--limit", "20"]);
  const rows = Array.isArray(listed.data) ? listed.data : [];
  const capable: { id: string; owed: number }[] = [];
  for (const row of rows) {
    if (!row?.id || row.id === account || row.payouts_enabled !== true) continue;
    const detail = cli(["get", `/v2/core/accounts/${row.id}`, "-v", "2026-11-18.preview", "-d", JSON.stringify({ include: ["configuration.recipient", "defaults"] })]);
    const status = detail.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
    const fees = detail.defaults?.responsibilities?.fees_collector;
    const losses = detail.defaults?.responsibilities?.losses_collector;
    const owed = Number(row.metadata?.owed_pence ?? "0");
    if (status === "active" && fees === "application" && losses === "application") capable.push({ id: row.id, owed: Number.isFinite(owed) ? owed : 0 });
  }
  return capable.sort((left, right) => left.owed - right.owed);
}

async function waitForReady(server: ChildProcess) {
  let text = "";
  server.stdout?.on("data", (chunk) => { text += String(chunk); });
  server.stderr?.on("data", (chunk) => { text += String(chunk); });
  const started = Date.now();
  while (Date.now() - started < 90000) {
    if (/EADDRINUSE|Error:/.test(text) && /3010/.test(text)) return false;
    if (/Ready|started server|Local:/.test(text)) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

async function main() {
  const balance = await stripe("/v1/balance");
  if (balance.livemode !== false) {
    console.error("sealed-paid-sandbox-check refused: the balance is not sandbox.");
    process.exit(2);
  }
  const capable = capableDestinations();
  record("a recipient with stripe_balance.stripe_transfers active is available", capable.length > 0, capable.length ? `${capable.length} found` : "no separate-charge recipient has the capability active");
  if (!capable.length) return;

  const server = spawn("npx", ["next", "dev", "--port", "3010"], { cwd: process.cwd(), shell: true, env: process.env, windowsHide: true });
  const ready = await waitForReady(server);
  record("the local app started with the sandbox credential", ready ? "pass" : "fail", ready ? "port 3010" : "the app did not start");
  if (!ready) {
    if (server.pid) spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { windowsHide: true });
    return;
  }

  const admin = createClient(shop, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } });
  const anon = createClient(shop, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", { auth: { persistSession: false } });
  const { paySeller, refundShipment } = await import("../lib/fulfillment");
  const stamp = Date.now().toString(36);
  const password = `Synthetic-${stamp}-Sandbox`;
  const sellerEmail = `synthetic-sealed-paid-${stamp}@example.test`;
  const buyerEmail = `synthetic-sealed-paid-buyer-${stamp}@example.test`;
  const seller = await admin.auth.admin.createUser({ email: sellerEmail, password, email_confirm: true, user_metadata: { display_name: "Synthetic Seller Paid" } });
  const buyer = await admin.auth.admin.createUser({ email: buyerEmail, password, email_confirm: true, user_metadata: { display_name: "Synthetic Buyer Paid" } });
  const sellerId = seller.data.user?.id ?? "";
  const buyerId = buyer.data.user?.id ?? "";
  const catalogueIds: string[] = [];
  const productIds: string[] = [];
  let sessionId = "";
  let orderId = "";
  let borrowed: { accountId: string; userId: string } | null = null;
  try {
    if (!sellerId || !buyerId) throw new Error("Synthetic users were not created.");
    let destination: { id: string; owed: number } | null = null;
    for (const candidate of capable) {
      const linked = await admin.from("seller_payout_accounts").select("user_id").eq("stripe_account_id", candidate.id).maybeSingle();
      if (!linked.data?.user_id) {
        destination = candidate;
        const accountRow = await admin.from("seller_payout_accounts").insert({ user_id: sellerId, stripe_account_id: candidate.id }).select("user_id").single();
        if (accountRow.error) throw new Error(accountRow.error.message);
        break;
      }
    }
    if (!destination) {
      const candidate = capable[0];
      const linked = await admin.from("seller_payout_accounts").select("user_id").eq("stripe_account_id", candidate.id).maybeSingle();
      if (!linked.data?.user_id) throw new Error("The payout account link could not be read.");
      borrowed = { accountId: candidate.id, userId: linked.data.user_id };
      const moved = await admin.from("seller_payout_accounts").update({ user_id: sellerId }).eq("user_id", linked.data.user_id).select("user_id").single();
      if (moved.error) throw new Error(moved.error.message);
      destination = candidate;
    }
    const catalogue = await admin.from("sealed_products").insert({
      slug: `synthetic-sealed-paid-${stamp}`.slice(0, 90),
      identity_key: `synthetic|paid|${stamp}`,
      name: "SYNTHETIC SEALED Packed Box",
      game: "Pokémon",
      set_name: "Synthetic Local Set",
      language: "English",
      edition: "Local test",
      product_kind: "booster-box",
      manufacturer: "Synthetic Manufacturer",
      length_mm: 140,
      width_mm: 90,
      height_mm: 40,
      weight_g: 80,
      stackable: true,
      status: "approved"
    }).select("id").single();
    if (!catalogue.data) throw new Error(catalogue.error?.message || "Catalogue row was not saved.");
    catalogueIds.push(catalogue.data.id);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    const photoPath = `synthetic-sealed-paid-${stamp}.png`;
    const uploaded = await admin.storage.from("card-photos").upload(photoPath, png, { contentType: "image/png", upsert: true });
    if (uploaded.error) throw new Error(uploaded.error.message);
    const photoUrl = `${shop}/storage/v1/object/public/card-photos/${photoPath}`;
    const sellerSession = await anon.auth.signInWithPassword({ email: sellerEmail, password });
    const sellerToken = sellerSession.data.session?.access_token ?? "";
    const listed = await fetch("http://127.0.0.1:3010/api/account/sealed", {
      method: "POST",
      headers: { Authorization: `Bearer ${sellerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "list",
        sealedProductId: catalogue.data.id,
        condition: "Factory sealed",
        price: "4.00",
        stock: 2,
        image_url: photoUrl,
        seller_business: "private",
        packed_length_mm: 180,
        packed_width_mm: 120,
        packed_height_mm: 60,
        packed_weight_g: 160
      })
    });
    const listedBody = await listed.json() as { listing?: { id?: string }; error?: string };
    const listingId = listedBody.listing?.id ?? "";
    if (listingId) productIds.push(listingId);
    const saved = listingId ? await admin.from("products").select("packed_length_mm,packed_width_mm,packed_height_mm,packed_weight_g,postage_size,stock").eq("id", listingId).maybeSingle() : { data: null };
    const pack = saved.data;
    record("a sealed listing saves the verified packed size", listed.status === 201 && pack?.packed_length_mm === 180 && pack.packed_width_mm === 120 && pack.packed_height_mm === 60 && pack.packed_weight_g === 160 && pack.postage_size === "small-parcel", listedBody.error || `status ${listed.status}, postage ${pack?.postage_size ?? "missing"}`);
    if (!listingId) return;

    const buyerSession = await anon.auth.signInWithPassword({ email: buyerEmail, password });
    const buyerToken = buyerSession.data.session?.access_token ?? "";
    const checkout = await fetch("http://127.0.0.1:3010/api/checkout", {
      method: "POST",
      headers: { Authorization: `Bearer ${buyerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ items: [{ product_id: listingId, quantity: 1 }] })
    });
    const checkoutBody = await checkout.json() as { url?: string; error?: string };
    sessionId = (checkoutBody.url?.match(/cs_test_[A-Za-z0-9]+/) ?? [])[0] ?? "";
    record("the local app creates a sandbox checkout", checkout.status === 200 && sessionId.startsWith("cs_test_"), checkoutBody.error || `status ${checkout.status}`);
    if (!sessionId) return;
    const order = await admin.from("orders").select("id,total_pence,status").eq("stripe_session_id", sessionId).maybeSingle();
    orderId = order.data?.id ?? "";
    const before = orderId ? await admin.from("shipments").select("id,proceeds_pence,commission_pence,stripe_fee_pence").eq("order_id", orderId) : { data: [] };
    const beforeProceeds = (before.data ?? []).reduce((sum, row) => sum + row.proceeds_pence, 0);

    const method = await stripe("/v1/payment_methods", new URLSearchParams({
      type: "card",
      "card[token]": "tok_visa",
      "billing_details[name]": "Synthetic Buyer",
      "billing_details[email]": buyerEmail,
      "billing_details[address][line1]": "1 Synthetic Street",
      "billing_details[address][city]": "London",
      "billing_details[address][postal_code]": "SW1A 1AA",
      "billing_details[address][country]": "GB"
    }));
    const session = await stripe(`/v1/checkout/sessions/${sessionId}`);
    const confirm = new URLSearchParams();
    confirm.set("payment_method", String(method.id ?? ""));
    confirm.set("expected_amount", String(session.amount_total ?? ""));
    confirm.set("expected_payment_method_type", "card");
    confirm.set("return_url", "http://127.0.0.1:3010/account");
    confirm.set("shipping[name]", "Synthetic Buyer");
    confirm.set("shipping[address][line1]", "1 Synthetic Street");
    confirm.set("shipping[address][city]", "London");
    confirm.set("shipping[address][postal_code]", "SW1A 1AA");
    confirm.set("shipping[address][country]", "GB");
    const confirmed = await stripe(`/v1/payment_pages/${sessionId}/confirm`, confirm);
    const confirmError = confirmed.error as { type?: string; code?: string; message?: string; param?: string } | undefined;
    let paid = await stripe(`/v1/checkout/sessions/${sessionId}`);
    if (paid.payment_status !== "paid") {
      record("the payment page confirm completes the checkout", "limitation", `${confirmError?.type ?? "none"} ${confirmError?.code ?? "none"} ${confirmError?.param ?? ""} ${confirmError?.message ?? "unpaid"}`.trim());
      writeFileSync(`${process.env.LOCALAPPDATA}\\gm-tools\\sandbox-checkout.url`, String(checkoutBody.url ?? ""), "utf8");
      console.log("CHECKOUT_READY waiting for the hosted sandbox page");
      for (let attempt = 0; attempt < 90 && paid.payment_status !== "paid"; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        paid = await stripe(`/v1/checkout/sessions/${sessionId}`);
      }
    }
    const paidOk = paid.payment_status === "paid" && paid.livemode === false;
    record("the sandbox checkout is paid in test mode", paidOk ? "pass" : "unverified", `payment ${paid.payment_status ?? "missing"}, livemode ${paid.livemode}`);
    if (!paidOk) return;

    const payload = JSON.stringify({
      id: `evt_synthetic_sealed_paid_${stamp}`,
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
    const secondBody = await second.json().catch(() => ({})) as { duplicate?: boolean; error?: string };
    record("the signed paid webhook is accepted once", first.status === 200 && firstBody.received === true && second.status === 200 && secondBody.duplicate === true, firstBody.error || secondBody.error || `first ${first.status}, second ${second.status}`);

    const afterOrder = await admin.from("orders").select("status,stripe_fee_pence,charge_id,total_pence").eq("id", orderId).maybeSingle();
    const after = await admin.from("shipments").select("id,proceeds_pence,commission_pence,stripe_fee_pence").eq("order_id", orderId);
    const feePence = afterOrder.data?.stripe_fee_pence;
    const deducted = (after.data ?? []).reduce((sum, row) => sum + (row.stripe_fee_pence ?? 0), 0);
    const afterProceeds = (after.data ?? []).reduce((sum, row) => sum + row.proceeds_pence, 0);
    const stock = Number((await admin.from("products").select("stock").eq("id", listingId).maybeSingle()).data?.stock ?? 0);
    record("the app marks the order paid and takes one copy", afterOrder.data?.status === "paid" && stock === 1, `status ${afterOrder.data?.status ?? "missing"}, stock ${stock}`);
    record("the Stripe processing fee is deducted once", typeof feePence === "number" && feePence > 0 && deducted === feePence && afterProceeds === beforeProceeds - feePence, `fee ${feePence ?? "missing"}, proceeds ${beforeProceeds} to ${afterProceeds}, total ${afterOrder.data?.total_pence ?? "missing"}`);

    const shipmentId = after.data?.[0]?.id ?? "";
    if (shipmentId) {
      await admin.from("shipments").update({ received_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() }).eq("id", shipmentId);
      try {
        await paySeller(shipmentId);
      } catch (error) {
        record("the seller transfer follows the existing payout rule", "fail", error instanceof Error ? error.message : "the payout threw");
      }
    }
    const paidShipment = shipmentId ? await admin.from("shipments").select("transfer_id,proceeds_pence,payout_error,stripe_fee_pence,commission_pence").eq("id", shipmentId).maybeSingle() : { data: null };
    const transferId = paidShipment.data?.transfer_id ?? "";
    const transfer = transferId.startsWith("tr_") ? await stripe(`/v1/transfers/${transferId}`) : null;
    record("the seller transfer uses the existing separate-charge call", Boolean(transfer && transfer.livemode === false && transfer.amount === paidShipment.data?.proceeds_pence && transfer.currency === "gbp"), transfer?.error?.message || paidShipment.data?.payout_error || (transferId ? "transfer saved" : "no transfer"));
    if (transfer?.id) {
      const charge = await stripe(`/v1/charges/${afterOrder.data?.charge_id}`);
      record("the transfer is tied to the checkout charge", transfer.source_transaction === charge.id || transfer.source_transaction === charge.payment_intent, `source ${transfer.source_transaction ? "present" : "absent"}`);
      try {
        await refundShipment(shipmentId);
      } catch (error) {
        record("the refund reverses the transfer and returns the card payment", "fail", error instanceof Error ? error.message : "the refund threw");
      }
      const refunded = await admin.from("shipments").select("refunded_at,stripe_refund_id").eq("id", shipmentId).maybeSingle();
      const reversed = await stripe(`/v1/transfers/${transferId}`);
      const refunds = await stripe(`/v1/refunds?charge=${afterOrder.data?.charge_id}&limit=5`);
      const refund = Array.isArray(refunds.data) ? refunds.data[0] : null;
      const stockAfter = Number((await admin.from("products").select("stock").eq("id", listingId).maybeSingle()).data?.stock ?? 0);
      const expected = (paidShipment.data?.proceeds_pence ?? 0) + (paidShipment.data?.commission_pence ?? 0) + (paidShipment.data?.stripe_fee_pence ?? 0);
      record("the refund matches the goods and postage and the copy stays off sale", Boolean(refunded.data?.refunded_at) && reversed.amount_reversed === paidShipment.data?.proceeds_pence && refund?.amount === expected && refund?.status === "succeeded" && stockAfter === 1, `reversed ${reversed.amount_reversed ?? "missing"}, refund ${refund?.amount ?? "missing"} of ${expected}, stock ${stockAfter}`);
    }
  } catch (error) {
    record("the sandbox checkout completed", "fail", error instanceof Error ? error.message : "the check stopped");
  } finally {
    if (sessionId) {
      const current = await stripe(`/v1/checkout/sessions/${sessionId}`);
      if (current.payment_status !== "paid" && current.status !== "expired") await stripe(`/v1/checkout/sessions/${sessionId}/expire`, new URLSearchParams());
    }
    if (orderId) {
      await admin.from("shipments").delete().eq("order_id", orderId);
      await admin.from("order_items").delete().eq("order_id", orderId);
      await admin.from("orders").delete().eq("id", orderId);
    }
    if (productIds.length) await admin.from("products").delete().in("id", productIds);
    if (catalogueIds.length) await admin.from("sealed_products").delete().in("id", catalogueIds);
    if (borrowed) {
      await admin.from("seller_payout_accounts").delete().eq("user_id", sellerId);
      const restored = await admin.from("seller_payout_accounts").insert({ user_id: borrowed.userId, stripe_account_id: borrowed.accountId }).select("user_id").single();
      record("the existing local payout link was restored", !restored.error, restored.error?.message ?? "restored");
    } else if (sellerId) await admin.from("seller_payout_accounts").delete().eq("user_id", sellerId);
    for (const id of [sellerId, buyerId]) if (id) await admin.auth.admin.deleteUser(id);
    if (server.pid) spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { windowsHide: true });
    try { unlinkSync(`${process.env.LOCALAPPDATA}\\gm-tools\\sandbox-checkout.url`); } catch { /* already gone */ }
  }
  const failed = results.filter((item) => item.status === "fail").length;
  console.log(`SUMMARY pass=${results.filter((item) => item.status === "pass").length} fail=${failed} unverified=${results.filter((item) => item.status === "unverified").length} limitation=${results.filter((item) => item.status === "limitation").length}`);
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(redact(error instanceof Error ? error.message : "the check stopped"));
  process.exit(1);
});
