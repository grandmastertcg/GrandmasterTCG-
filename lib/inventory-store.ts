import { listingLimitMessage, readRiskControls } from "@/lib/risk-store";
import { sellingBlockedResult } from "@/lib/seller-controls";
import { SEALED_TRADING_CLOSED_MESSAGE } from "@/lib/sealed";
import { sealedPurchaseBlockedIds } from "@/lib/sealed-store";
import { applyInventoryFilter } from "@/lib/seller-inventory";
import { parseInventoryFilter } from "@/lib/seller-tools";
import { supabaseAdmin } from "@/lib/supabase";
import {
  INVENTORY_MANAGE_CAP,
  previewInventoryRows,
  type InventoryPreviewRow,
  type InventoryProposal,
  type InventorySnapshot
} from "@/lib/inventory-manage";

const LISTING_COLUMNS = "id,name,game,set_name,card_number,rarity,language,condition,grader,grade,price_pence,stock,sku,active,paused,image_url,back_image_url,catalogue_id,catalogue_cards(finish,edition)";

export function inventoryManageNotReady(message: string) {
  return /inventory_update_jobs|inventory_update_rows|relation|schema cache/.test(message);
}

type ProductRow = {
  id: string;
  name: string;
  game: string;
  set_name: string | null;
  card_number: string | null;
  rarity: string | null;
  language: string | null;
  condition: string;
  grader: string | null;
  grade: string | null;
  price_pence: number;
  stock: number;
  sku: string | null;
  active: boolean;
  paused: boolean | null;
  image_url: string | null;
  back_image_url: string | null;
  catalogue_id: string | null;
  catalogue_cards?: { finish?: string | null; edition?: string | null } | { finish?: string | null; edition?: string | null }[] | null;
};

function asSnapshot(row: ProductRow, reserved: number): InventorySnapshot {
  const card = Array.isArray(row.catalogue_cards) ? row.catalogue_cards[0] : row.catalogue_cards;
  return {
    id: row.id,
    name: row.name,
    game: row.game,
    setName: row.set_name ?? "",
    cardNumber: row.card_number ?? "",
    language: row.language ?? "",
    condition: row.condition,
    edition: card?.edition ?? "",
    finish: card?.finish ?? "",
    rarity: row.rarity ?? "",
    grader: row.grader ?? "",
    grade: row.grade ?? "",
    pricePence: row.price_pence,
    stock: row.stock,
    sku: row.sku ?? "",
    reserved,
    paused: Boolean(row.paused),
    active: row.active,
    imageUrl: row.image_url ?? "",
    backImageUrl: row.back_image_url ?? "",
    catalogueId: row.catalogue_id ?? "",
    exportedStock: row.stock
  };
}

export async function reservedCounts() {
  const held = new Map<string, number>();
  const holds = await supabaseAdmin().rpc("market_hold_counts");
  if (holds.error || !Array.isArray(holds.data)) return held;
  for (const row of holds.data as { listing_id?: string; holds?: number }[]) {
    if (row.listing_id && Number.isInteger(row.holds)) held.set(row.listing_id, row.holds ?? 0);
  }
  return held;
}

export async function loadSellerSnapshots(ownerId: string, options: { ids?: string[]; filter?: URLSearchParams } = {}) {
  const db = supabaseAdmin();
  const reserved = await reservedCounts();
  const rows: InventorySnapshot[] = [];
  if (options.ids?.length) {
    const ids = options.ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, INVENTORY_MANAGE_CAP);
    for (let index = 0; index < ids.length; index += 200) {
      const chunk = ids.slice(index, index + 200);
      const loaded = await db.from("products").select(LISTING_COLUMNS).in("id", chunk).eq("seller_id", ownerId);
      if (loaded.error) return { rows, error: loaded.error.message };
      for (const row of (loaded.data ?? []) as ProductRow[]) rows.push(asSnapshot(row, reserved.get(row.id) ?? 0));
    }
    return { rows, error: "" };
  }
  const filter = parseInventoryFilter(options.filter ?? new URLSearchParams());
  let after: string | null = null;
  for (let page = 0; page < 10; page += 1) {
    let query = applyInventoryFilter(db.from("products").select(LISTING_COLUMNS), ownerId, filter).order("id", { ascending: true }).limit(1000);
    if (after) query = query.gt("id", after);
    const loaded = await query;
    if (loaded.error) return { rows, error: loaded.error.message };
    const chunk = (loaded.data ?? []) as ProductRow[];
    for (const row of chunk) rows.push(asSnapshot(row, reserved.get(row.id) ?? 0));
    if (chunk.length < 1000) break;
    after = chunk[chunk.length - 1]?.id ?? null;
    if (!after) break;
  }
  return { rows, error: "" };
}

async function savePreviewRows(jobId: string, ownerId: string, rows: InventoryPreviewRow[]) {
  const db = supabaseAdmin();
  for (let index = 0; index < rows.length; index += 200) {
    const chunk = rows.slice(index, index + 200).map((row) => ({
      job_id: jobId,
      owner_id: ownerId,
      line: row.line,
      listing_id: row.listingId && /^[0-9a-f-]{36}$/i.test(row.listingId) ? row.listingId : null,
      previous: row.previous ?? {},
      proposed: row.proposed ?? {},
      status: row.status,
      message: row.message
    }));
    const saved = await db.from("inventory_update_rows").insert(chunk);
    if (saved.error) return saved.error.message;
  }
  return "";
}

export async function createSpreadsheetPreview(ownerId: string, filename: string, text: string) {
  const listings = await loadSellerSnapshots(ownerId);
  if (listings.error) return { error: listings.error, jobId: "", rows: [] as InventoryPreviewRow[] };
  const map = new Map(listings.rows.map((row) => [row.id, row]));
  const preview = previewInventoryRows(text, map, ownerId);
  if (preview.error) return { error: preview.error, jobId: "", rows: [] as InventoryPreviewRow[] };
  const gated = await applyListingGates(ownerId, preview.rows);
  const created = await supabaseAdmin().from("inventory_update_jobs").insert({
    owner_id: ownerId,
    kind: "spreadsheet",
    status: "previewed",
    filename: filename.slice(0, 180),
    exported_at: new Date().toISOString()
  }).select("id").single();
  if (created.error || !created.data) return { error: created.error?.message ?? "missing", jobId: "", rows: [] as InventoryPreviewRow[] };
  const saved = await savePreviewRows(created.data.id, ownerId, gated);
  if (saved) {
    await supabaseAdmin().from("inventory_update_jobs").delete().eq("id", created.data.id).eq("owner_id", ownerId);
    return { error: saved, jobId: "", rows: [] as InventoryPreviewRow[] };
  }
  return { error: "", jobId: created.data.id, rows: gated };
}

export async function createBulkPreview(ownerId: string, rows: InventoryPreviewRow[]) {
  const created = await supabaseAdmin().from("inventory_update_jobs").insert({
    owner_id: ownerId,
    kind: "bulk",
    status: "previewed",
    filename: "bulk-edit"
  }).select("id").single();
  if (created.error || !created.data) return { error: created.error?.message ?? "missing", jobId: "" };
  const saved = await savePreviewRows(created.data.id, ownerId, rows);
  if (saved) {
    await supabaseAdmin().from("inventory_update_jobs").delete().eq("id", created.data.id).eq("owner_id", ownerId);
    return { error: saved, jobId: "" };
  }
  return { error: "", jobId: created.data.id };
}

async function applyListingGates(ownerId: string, rows: InventoryPreviewRow[]) {
  const ids = rows.flatMap((row) => row.listingId ? [row.listingId] : []);
  const blocked = new Set<string>();
  let sealedError = "";
  for (let index = 0; index < ids.length; index += 200) {
    const sealedGate = await sealedPurchaseBlockedIds(ids.slice(index, index + 200));
    if (sealedGate.error) sealedError = sealedGate.error;
    for (const id of sealedGate.blocked) blocked.add(id);
  }
  const sealedGate = { blocked, error: sealedError };
  const sellingGate = await sellingBlockedResult(ownerId);
  const risk = await readRiskControls();
  return Promise.all(rows.map(async (row) => {
    if (!row.proposed || !row.previous) return row;
    if (sealedGate.error && !row.proposed.paused) {
      return { ...row, status: "invalid" as const, proposed: null, message: sealedGate.error };
    }
    if (sealedGate.blocked.has(row.listingId) && (!row.proposed.paused || row.proposed.pricePence !== row.previous.pricePence || row.proposed.stock !== row.previous.stock || row.proposed.condition !== row.previous.condition)) {
      return { ...row, status: "invalid" as const, proposed: null, message: SEALED_TRADING_CLOSED_MESSAGE };
    }
    if (!row.proposed.paused && row.previous.paused) {
      if (sellingGate.error) return { ...row, status: "invalid" as const, proposed: null, message: "This listing could not be checked, so it was not resumed." };
      if (sellingGate.blocked) return { ...row, status: "invalid" as const, proposed: null, message: sellingGate.blocked };
    }
    if (risk.enabled && row.proposed.pricePence !== row.previous.pricePence) {
      const limit = await listingLimitMessage(ownerId, row.proposed.pricePence);
      if (limit) return { ...row, status: "invalid" as const, proposed: null, message: limit };
    }
    if (row.proposed.catalogueId && row.proposed.catalogueId !== row.previous.catalogueId) {
      const found = await supabaseAdmin().from("catalogue_cards").select("id").eq("id", row.proposed.catalogueId).is("retired_at", null).maybeSingle();
      if (!found.data) return { ...row, status: "invalid" as const, proposed: null, message: "That catalogue link was not found, so the existing link was kept." };
    }
    return row;
  }));
}

export async function loadUpdateJob(jobId: string, ownerId: string) {
  return supabaseAdmin().from("inventory_update_jobs").select("id,owner_id,kind,status,filename,confirm_key,source_job_id,exported_at,result,created_at,updated_at").eq("id", jobId).eq("owner_id", ownerId).maybeSingle();
}

export async function loadUpdateRows(jobId: string, ownerId: string, page = 1) {
  const from = (Math.max(1, page) - 1) * 40;
  return supabaseAdmin().from("inventory_update_rows").select("id,line,listing_id,previous,proposed,status,message", { count: "exact" }).eq("job_id", jobId).eq("owner_id", ownerId).order("line").range(from, from + 39);
}

export async function loadAllUpdateRows(jobId: string, ownerId: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < 10_000; from += 500) {
    const loaded = await supabaseAdmin().from("inventory_update_rows").select("id,line,listing_id,previous,proposed,status,message").eq("job_id", jobId).eq("owner_id", ownerId).order("line").range(from, from + 499);
    if (loaded.error) return { rows, error: loaded.error.message };
    rows.push(...(loaded.data ?? []));
    if ((loaded.data ?? []).length < 500) break;
  }
  return { rows, error: "" };
}

export async function excludeUpdateRows(jobId: string, ownerId: string, lines: number[]) {
  const job = await loadUpdateJob(jobId, ownerId);
  if (job.error) return { error: job.error.message };
  if (!job.data) return { error: "That inventory update is not on this account." };
  if (job.data.status !== "previewed") return { error: "Only a preview can leave a row out." };
  const chosen = lines.filter((line) => Number.isInteger(line) && line > 0).slice(0, INVENTORY_MANAGE_CAP);
  if (!chosen.length) return { error: "Choose at least one row to leave out." };
  const saved = await supabaseAdmin().from("inventory_update_rows").update({ status: "excluded", message: "Left out before saving." }).eq("job_id", jobId).eq("owner_id", ownerId).in("line", chosen).in("status", ["ready", "conflict", "unchanged"]);
  if (saved.error) return { error: saved.error.message };
  return { error: "" };
}

function asProposal(value: unknown): InventoryProposal | null {
  if (!value || typeof value !== "object") return null;
  const row = value as InventoryProposal;
  if (!Number.isInteger(row.pricePence) || !Number.isInteger(row.stock)) return null;
  return row;
}

function asPrevious(value: unknown): InventorySnapshot | null {
  if (!value || typeof value !== "object") return null;
  const row = value as InventorySnapshot;
  if (!row.id || !Number.isInteger(row.pricePence) || !Number.isInteger(row.stock)) return null;
  return row;
}

export async function confirmUpdateJob(jobId: string, ownerId: string, confirmKey: string) {
  const db = supabaseAdmin();
  const job = await loadUpdateJob(jobId, ownerId);
  if (job.error) return { error: job.error.message, status: 500 as const };
  if (!job.data) return { error: "That inventory update is not on this account.", status: 404 as const };
  if (job.data.status === "applied" && job.data.result) return { error: "", status: 200 as const, result: job.data.result, repeated: true };
  if (job.data.status === "applying" && job.data.confirm_key && job.data.confirm_key !== confirmKey) {
    return { error: "This update is already being saved.", status: 409 as const };
  }
  if (job.data.status !== "previewed" && !(job.data.status === "applying" && job.data.confirm_key === confirmKey)) {
    return { error: "Review the changes before saving.", status: 400 as const };
  }
  if (job.data.status === "previewed") {
    const locked = await db.from("inventory_update_jobs").update({ status: "applying", confirm_key: confirmKey, updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", ownerId).eq("status", "previewed").select("id");
    if (locked.error) return { error: locked.error.message, status: 500 as const };
    if (!locked.data?.length) return { error: "This update is already being saved.", status: 409 as const };
  }
  const loaded = await loadAllUpdateRows(jobId, ownerId);
  if (loaded.error) return { error: loaded.error, status: 500 as const };
  const reserved = await reservedCounts();
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const pending = loaded.rows.filter((raw) => {
    const status = String(raw.status ?? "");
    if (status === "applied") {
      updated += 1;
      return false;
    }
    if (status === "excluded" || status === "unchanged" || status === "invalid" || (status !== "ready" && status !== "conflict")) {
      skipped += 1;
      return false;
    }
    return true;
  });
  for (let index = 0; index < pending.length; index += 20) {
    const chunk = pending.slice(index, index + 20);
    const outcomes = await Promise.all(chunk.map(async (raw) => {
      const previous = asPrevious(raw.previous);
      const proposed = asProposal(raw.proposed);
      const listingId = String(raw.listing_id ?? "");
      if (!previous || !proposed || !listingId) {
        await db.from("inventory_update_rows").update({ status: "skipped", message: "This row had no listing to update." }).eq("id", raw.id).eq("owner_id", ownerId);
        return "skipped" as const;
      }
      const current = await db.from("products").select("id,price_pence,stock,condition,language,paused,active,image_url,back_image_url,catalogue_id").eq("id", listingId).eq("seller_id", ownerId).maybeSingle();
      if (!current.data || !current.data.active) {
        await db.from("inventory_update_rows").update({ status: "failed", message: "That listing is not yours, or it has been removed." }).eq("id", raw.id).eq("owner_id", ownerId);
        return "failed" as const;
      }
      const holds = reserved.get(listingId) ?? 0;
      let nextStock = proposed.stock;
      let message = String(raw.message ?? "");
      if (current.data.price_pence !== previous.pricePence || current.data.condition !== previous.condition || Boolean(current.data.paused) !== previous.paused) {
        await db.from("inventory_update_rows").update({ status: "failed", message: "The listing changed before this update was saved." }).eq("id", raw.id).eq("owner_id", ownerId);
        return "failed" as const;
      }
      if (current.data.stock !== previous.stock) {
        nextStock = current.data.stock;
        message = "Stock changed after this preview. The sold or reserved copies were left unchanged.";
      }
      if (nextStock < holds) {
        nextStock = current.data.stock;
        message = "Reserved copies cannot be overwritten.";
      }
      const saved = await db.from("products").update({
        price_pence: proposed.pricePence,
        stock: nextStock,
        condition: proposed.condition,
        language: proposed.language,
        paused: proposed.paused,
        image_url: proposed.imageUrl || current.data.image_url,
        back_image_url: proposed.backImageUrl || current.data.back_image_url,
        catalogue_id: proposed.catalogueId || current.data.catalogue_id
      }).eq("id", listingId).eq("seller_id", ownerId).eq("active", true).eq("price_pence", current.data.price_pence).eq("stock", current.data.stock).select("id").maybeSingle();
      if (!saved.data) {
        await db.from("inventory_update_rows").update({ status: "failed", message: "The listing changed before this update was saved." }).eq("id", raw.id).eq("owner_id", ownerId);
        return "failed" as const;
      }
      await db.from("inventory_update_rows").update({
        status: "applied",
        message,
        proposed: { ...proposed, stock: nextStock }
      }).eq("id", raw.id).eq("owner_id", ownerId);
      return "updated" as const;
    }));
    for (const outcome of outcomes) {
      if (outcome === "updated") updated += 1;
      else if (outcome === "failed") failed += 1;
      else skipped += 1;
    }
  }
  const result = { updated, skipped, failed };
  const finished = await db.from("inventory_update_jobs").update({ status: "applied", result, updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", ownerId);
  if (finished.error) return { error: finished.error.message, status: 500 as const };
  return { error: "", status: 200 as const, result, repeated: false };
}

export async function undoUpdateJob(jobId: string, ownerId: string) {
  const db = supabaseAdmin();
  const job = await loadUpdateJob(jobId, ownerId);
  if (job.error) return { error: job.error.message, status: 500 as const };
  if (!job.data) return { error: "That inventory update is not on this account.", status: 404 as const };
  if (job.data.status !== "applied") return { error: "Only a saved update can be undone.", status: 400 as const };
  const loaded = await loadAllUpdateRows(jobId, ownerId);
  if (loaded.error) return { error: loaded.error, status: 500 as const };
  const reserved = await reservedCounts();
  let restored = 0;
  let blocked = 0;
  for (const raw of loaded.rows) {
    if (String(raw.status) !== "applied") continue;
    const previous = asPrevious(raw.previous);
    const proposed = asProposal(raw.proposed);
    const listingId = String(raw.listing_id ?? "");
    if (!previous || !proposed || !listingId) {
      blocked += 1;
      continue;
    }
    const current = await db.from("products").select("id,price_pence,stock,condition,language,paused,active,image_url,back_image_url,catalogue_id").eq("id", listingId).eq("seller_id", ownerId).maybeSingle();
    if (!current.data) {
      blocked += 1;
      await db.from("inventory_update_rows").update({ status: "skipped", message: "This listing could not be undone." }).eq("id", raw.id).eq("owner_id", ownerId);
      continue;
    }
    const unchanged = current.data.price_pence === proposed.pricePence
      && current.data.stock === proposed.stock
      && current.data.condition === proposed.condition
      && (current.data.language ?? "") === proposed.language
      && Boolean(current.data.paused) === proposed.paused
      && (current.data.image_url ?? "") === proposed.imageUrl
      && (current.data.back_image_url ?? "") === proposed.backImageUrl
      && (current.data.catalogue_id ?? "") === proposed.catalogueId;
    if (!unchanged) {
      blocked += 1;
      await db.from("inventory_update_rows").update({ message: "A later sale, reservation or edit means this listing was not undone." }).eq("id", raw.id).eq("owner_id", ownerId);
      continue;
    }
    if (previous.stock < (reserved.get(listingId) ?? 0) || current.data.stock !== proposed.stock) {
      blocked += 1;
      await db.from("inventory_update_rows").update({ message: "Reserved or sold copies mean this listing was not undone." }).eq("id", raw.id).eq("owner_id", ownerId);
      continue;
    }
    const restoreStock = previous.stock > current.data.stock ? current.data.stock : previous.stock;
    const saved = await db.from("products").update({
      price_pence: previous.pricePence,
      stock: restoreStock,
      condition: previous.condition,
      language: previous.language,
      paused: previous.paused,
      image_url: previous.imageUrl,
      back_image_url: previous.backImageUrl,
      catalogue_id: previous.catalogueId || null
    }).eq("id", listingId).eq("seller_id", ownerId).eq("price_pence", proposed.pricePence).eq("stock", proposed.stock).select("id").maybeSingle();
    if (!saved.data) {
      blocked += 1;
      await db.from("inventory_update_rows").update({ message: "The listing changed before it could be undone." }).eq("id", raw.id).eq("owner_id", ownerId);
      continue;
    }
    restored += 1;
    await db.from("inventory_update_rows").update({ status: "undone", message: "The previous values were restored." }).eq("id", raw.id).eq("owner_id", ownerId);
  }
  const result = { restored, blocked };
  await db.from("inventory_update_jobs").update({ status: blocked && !restored ? "applied" : "undone", result: { ...(job.data.result as object ?? {}), undo: result }, updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", ownerId);
  return { error: "", status: 200 as const, result };
}

export async function cancelUpdateJob(jobId: string, ownerId: string) {
  const job = await loadUpdateJob(jobId, ownerId);
  if (job.error) return { error: job.error.message };
  if (!job.data) return { error: "That inventory update is not on this account." };
  if (job.data.status !== "previewed") return { error: "Only a preview that has not started saving can be cancelled." };
  const saved = await supabaseAdmin().from("inventory_update_jobs").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", jobId).eq("owner_id", ownerId).eq("status", "previewed");
  if (saved.error) return { error: saved.error.message };
  return { error: "" };
}

export async function listUpdateHistory(ownerId: string) {
  return supabaseAdmin().from("inventory_update_jobs").select("id,kind,status,filename,result,created_at,updated_at").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(50);
}
