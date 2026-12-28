import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { enforceRateLimit } from "@/lib/rate-limit";
import { applyInventoryFilter } from "@/lib/seller-inventory";
import { commissionAtRate } from "@/lib/commission";
import { sellerCommissionRate } from "@/lib/commission-store";
import { listingLimitMessage, readRiskControls } from "@/lib/risk-store";
import { sellingBlockedResult } from "@/lib/seller-controls";
import { SEALED_TRADING_CLOSED_MESSAGE } from "@/lib/sealed";
import { sealedPurchaseBlockedIds } from "@/lib/sealed-store";
import { BULK_LIMIT, parseInventoryFilter, proposedPrice, proposedStock, type PriceChange, type StockChange } from "@/lib/seller-tools";
import { loadSellerClassification } from "@/lib/seller-classification-store";
import { recordLowStockAlert } from "@/lib/low-stock";

type Owned = { id: string; name: string; price_pence: number; stock: number; active: boolean; paused: boolean; grader: string | null };

async function ownedIds(sellerId: string, body: { ids?: unknown; allMatching?: unknown; filter?: unknown }) {
  const db = supabaseAdmin();
  if (body.allMatching === true) {
    const params = new URLSearchParams();
    const filter = body.filter && typeof body.filter === "object" ? body.filter as Record<string, unknown> : {};
    for (const [key, value] of Object.entries(filter)) {
      if (typeof value === "string" && value) params.set(key, value);
    }
    const matched = await applyInventoryFilter(
      db.from("products").select("id"),
      sellerId,
      parseInventoryFilter(params)
    ).limit(BULK_LIMIT + 1);
    if (matched.error) return { error: matched.error.message, rows: [] as { id: string }[] };
    return { error: "", rows: matched.data ?? [] };
  }
  const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) : [];
  return { error: "", rows: ids.slice(0, BULK_LIMIT).map((id) => ({ id })) };
}

function priceChange(body: Record<string, unknown>): PriceChange | null {
  const price = body.price;
  if (!price || typeof price !== "object") return null;
  const value = price as Record<string, unknown>;
  const mode = value.mode === "percent" || value.mode === "amount" || value.mode === "set" ? value.mode : null;
  if (!mode) return null;
  return {
    mode,
    direction: value.direction === "increase" || value.direction === "decrease" ? value.direction : undefined,
    basisPoints: Number.isInteger(value.basisPoints) ? Number(value.basisPoints) : undefined,
    amountPence: Number.isInteger(value.amountPence) ? Number(value.amountPence) : undefined,
    setPence: Number.isInteger(value.setPence) ? Number(value.setPence) : undefined,
    minimumPence: Number.isInteger(value.minimumPence) ? Number(value.minimumPence) : undefined
  };
}

function stockChange(body: Record<string, unknown>): StockChange | null {
  const stock = body.stock;
  if (!stock || typeof stock !== "object") return null;
  const value = stock as Record<string, unknown>;
  const mode = value.mode === "set" || value.mode === "increase" || value.mode === "decrease" ? value.mode : null;
  if (!mode || !Number.isInteger(value.quantity)) return null;
  return { mode, quantity: Number(value.quantity) };
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "inventory-bulk", user.id);
  if (limited) return limited;
  const body = await request.json() as Record<string, unknown>;
  const kind = body.kind === "price" || body.kind === "stock" || body.kind === "pause" || body.kind === "resume" ? body.kind : null;
  const action = body.action === "apply" ? "apply" : "preview";
  if (!kind) return NextResponse.json({ error: "Choose a bulk action." }, { status: 400 });
  const selected = await ownedIds(user.id, body);
  if (selected.error && /paused/.test(selected.error)) {
    return NextResponse.json({ error: "Apply the seller tools migration before using inventory tools." }, { status: 503 });
  }
  if (selected.error) return NextResponse.json({ error: "The selected listings could not be loaded." }, { status: 500 });
  if (selected.rows.length > BULK_LIMIT) {
    return NextResponse.json({ error: `Narrow the selection to ${BULK_LIMIT} listings or fewer.` }, { status: 400 });
  }
  if (selected.rows.length === 0) return NextResponse.json({ error: "Select at least one listing." }, { status: 400 });

  const db = supabaseAdmin();
  const loaded = await db.from("products").select("id,name,price_pence,stock,active,paused,grader").in("id", selected.rows.map((row) => row.id)).eq("seller_id", user.id);
  if (loaded.error && /paused/.test(loaded.error.message)) {
    return NextResponse.json({ error: "Apply the seller tools migration before using inventory tools." }, { status: 503 });
  }
  if (loaded.error) return NextResponse.json({ error: "The selected listings could not be loaded." }, { status: 500 });
  const mine = new Map((loaded.data ?? []).map((row) => [row.id, row as Owned]));
  const classification = await loadSellerClassification(user.id);
  const charged = await sellerCommissionRate(user.id, classification.business);
  const change = kind === "price" ? priceChange(body) : null;
  const quantity = kind === "stock" ? stockChange(body) : null;
  if (kind === "resume") {
    const sellingGate = await sellingBlockedResult(user.id);
    if (sellingGate.error) return NextResponse.json({ error: "This listing could not be checked, so it was not resumed." }, { status: 503 });
    if (sellingGate.blocked) return NextResponse.json({ error: sellingGate.blocked }, { status: 403 });
  }
  if (kind === "price" && !change) return NextResponse.json({ error: "Enter the price change." }, { status: 400 });
  if (kind === "stock" && !quantity) return NextResponse.json({ error: "Enter the quantity change." }, { status: 400 });

  const sealedGate = await sealedPurchaseBlockedIds(selected.rows.map((row) => row.id));
  if (sealedGate.error && kind !== "pause") return NextResponse.json({ error: sealedGate.error }, { status: 503 });
  const results = [];
  const risk = kind === "price" ? await readRiskControls() : null;
  for (const chosen of selected.rows) {
    const row = mine.get(chosen.id);
    if (!row) {
      results.push({ id: chosen.id, name: "Listing", ok: false, error: "That listing is not yours." });
      continue;
    }
    if (kind !== "pause" && sealedGate.blocked.has(row.id)) {
      results.push({ id: row.id, name: row.name, ok: false, error: SEALED_TRADING_CLOSED_MESSAGE });
      continue;
    }
    if (kind === "price" && change) {
      const next = proposedPrice(row.price_pence, change, charged.rateBps);
      if (!next.pence) {
        results.push({ id: row.id, name: row.name, ok: false, pricePence: row.price_pence, nextPricePence: null, feePence: commissionAtRate(row.price_pence, charged.rateBps), nextFeePence: null, error: next.error });
        continue;
      }
      const sellerLimit = risk?.enabled ? await listingLimitMessage(user.id, next.pence) : null;
      if (sellerLimit) {
        results.push({ id: row.id, name: row.name, ok: false, pricePence: row.price_pence, nextPricePence: next.pence, feePence: commissionAtRate(row.price_pence, charged.rateBps), nextFeePence: commissionAtRate(next.pence, charged.rateBps), error: sellerLimit });
        continue;
      }
      if (action === "preview") {
        results.push({ id: row.id, name: row.name, ok: true, pricePence: row.price_pence, nextPricePence: next.pence, feePence: commissionAtRate(row.price_pence, charged.rateBps), nextFeePence: next.feePence, error: "" });
        continue;
      }
      const saved = await db.from("products").update({ price_pence: next.pence }).eq("id", row.id).eq("seller_id", user.id).eq("price_pence", row.price_pence).eq("active", row.active).select("id").maybeSingle();
      results.push(saved.data
        ? { id: row.id, name: row.name, ok: true, pricePence: row.price_pence, nextPricePence: next.pence, feePence: commissionAtRate(row.price_pence, charged.rateBps), nextFeePence: next.feePence, error: "" }
        : { id: row.id, name: row.name, ok: false, pricePence: row.price_pence, nextPricePence: next.pence, error: "The price changed before this edit was saved." });
      continue;
    }
    if (kind === "stock" && quantity) {
      const next = proposedStock(row.stock, quantity, Boolean(row.grader));
      if (next.stock == null) {
        results.push({ id: row.id, name: row.name, ok: false, stock: row.stock, nextStock: null, error: next.error });
        continue;
      }
      if (!row.active) {
        results.push({ id: row.id, name: row.name, ok: false, stock: row.stock, nextStock: null, error: "A removed listing cannot change stock." });
        continue;
      }
      if (action === "preview") {
        results.push({ id: row.id, name: row.name, ok: true, stock: row.stock, nextStock: next.stock, error: "" });
        continue;
      }
      const saved = await adjustStock(user.id, row, quantity);
      if (saved.ok && typeof saved.stock === "number") {
        await recordLowStockAlert(user.id, { id: row.id, name: row.name, stock: saved.stock, active: true });
      }
      results.push({ id: row.id, name: row.name, ok: saved.ok, stock: row.stock, nextStock: saved.stock, error: saved.error });
      continue;
    }
    if (kind === "pause") {
      if (!row.active) {
        results.push({ id: row.id, name: row.name, ok: false, error: "A removed listing stays removed." });
        continue;
      }
      if (action === "preview") {
        results.push({ id: row.id, name: row.name, ok: true, pricePence: row.price_pence, stock: row.stock, error: row.paused ? "Already paused." : "" });
        continue;
      }
      const saved = await db.from("products").update({ paused: true }).eq("id", row.id).eq("seller_id", user.id).eq("active", true).eq("price_pence", row.price_pence).eq("stock", row.stock).select("id,price_pence,stock").maybeSingle();
      results.push(saved.data && saved.data.price_pence === row.price_pence && saved.data.stock === row.stock
        ? { id: row.id, name: row.name, ok: true, error: "" }
        : { id: row.id, name: row.name, ok: false, error: "The listing changed before it could be paused." });
      continue;
    }
    if (!row.active) {
      results.push({ id: row.id, name: row.name, ok: false, error: "A removed listing is not put back on sale." });
      continue;
    }
    if (action === "preview") {
      results.push({ id: row.id, name: row.name, ok: true, stock: row.stock, error: row.paused ? "" : "Already available." });
      continue;
    }
    const saved = await db.from("products").update({ paused: false }).eq("id", row.id).eq("seller_id", user.id).eq("active", true).eq("paused", true).eq("stock", row.stock).select("id,stock").maybeSingle();
    if (!row.paused) results.push({ id: row.id, name: row.name, ok: true, error: "Already available." });
    else results.push(saved.data
      ? { id: row.id, name: row.name, ok: true, stock: saved.data.stock, error: "" }
      : { id: row.id, name: row.name, ok: false, error: "The listing changed before it could resume." });
  }
  const updated = results.filter((row) => row.ok && !row.error).length;
  const failed = results.filter((row) => !row.ok).length;
  return NextResponse.json({ action, kind, updated, failed, results });
}

async function adjustStock(sellerId: string, row: Owned, change: StockChange) {
  const db = supabaseAdmin();
  if (change.mode === "set") {
    const saved = await db.from("products").update({ stock: change.quantity }).eq("id", row.id).eq("seller_id", sellerId).eq("active", true).eq("stock", row.stock).select("stock").maybeSingle();
    return saved.data
      ? { ok: true, stock: saved.data.stock, error: "" }
      : { ok: false, stock: null, error: "The stock changed before this edit was saved." };
  }
  let seen = row.stock;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const next = proposedStock(seen, change, Boolean(row.grader));
    if (next.stock == null) return { ok: false, stock: null, error: next.error };
    const saved = await db.from("products").update({ stock: next.stock }).eq("id", row.id).eq("seller_id", sellerId).eq("active", true).eq("stock", seen).select("stock").maybeSingle();
    if (saved.data) return { ok: true, stock: saved.data.stock, error: "" };
    const current = await db.from("products").select("stock,active").eq("id", row.id).eq("seller_id", sellerId).maybeSingle();
    if (!current.data?.active) return { ok: false, stock: null, error: "A removed listing cannot change stock." };
    if (!current.data) return { ok: false, stock: null, error: "That listing is not yours." };
    seen = current.data.stock;
  }
  return { ok: false, stock: null, error: "The stock was changing too quickly. Try again." };
}
