import { COLLECTION_ROW_CAP } from "@/lib/collection";
import {
  BULK_BATCH,
  BULK_PAGE,
  buildBulkCard,
  duplicateKey,
  matchCatalogue,
  type BulkCard,
  type BulkDestination,
  type BulkMapping,
  type CataloguePrinting
} from "@/lib/bulk-upload";
import { supabaseAdmin } from "@/lib/supabase";

export function bulkNotReady(message: string) {
  return /bulk_import_jobs|bulk_import_rows|listing_drafts|relation|schema cache/.test(message);
}

function asCard(value: unknown): BulkCard | null {
  if (!value || typeof value !== "object") return null;
  return value as BulkCard;
}

export async function saveJobRows(jobId: string, ownerId: string, rows: string[][]) {
  const db = supabaseAdmin();
  for (let index = 0; index < rows.length; index += BULK_BATCH) {
    const chunk = rows.slice(index, index + BULK_BATCH).map((raw, offset) => ({
      job_id: jobId,
      owner_id: ownerId,
      line: index + offset + 2,
      raw,
      status: "ready",
      message: "",
      decision: "add"
    }));
    const saved = await db.from("bulk_import_rows").insert(chunk);
    if (saved.error) return saved.error.message;
  }
  return "";
}

export async function loadJob(jobId: string, ownerId: string) {
  const loaded = await supabaseAdmin().from("bulk_import_jobs").select("id,owner_id,destination,status,filename,headers,mapping,row_count,confirm_key,result,created_at").eq("id", jobId).eq("owner_id", ownerId).maybeSingle();
  return loaded;
}

export async function loadJobRows(jobId: string, ownerId: string, page = 1) {
  const from = (Math.max(1, page) - 1) * BULK_PAGE;
  const loaded = await supabaseAdmin().from("bulk_import_rows").select("id,line,card,status,message,catalogue_id,existing_kind,existing_id,decision", { count: "exact" }).eq("job_id", jobId).eq("owner_id", ownerId).order("line").range(from, from + BULK_PAGE - 1);
  return loaded;
}

export async function loadAllJobRows(jobId: string, ownerId: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < 10_000; from += 500) {
    const loaded = await supabaseAdmin().from("bulk_import_rows").select("id,line,raw,card,status,message,catalogue_id,existing_kind,existing_id,decision").eq("job_id", jobId).eq("owner_id", ownerId).order("line").range(from, from + 499);
    if (loaded.error) return { rows, error: loaded.error.message };
    rows.push(...(loaded.data ?? []));
    if ((loaded.data ?? []).length < 500) break;
  }
  return { rows, error: "" };
}

async function loadCatalogue(cards: BulkCard[]) {
  const numbers = [...new Set(cards.map((card) => card.cardNumber).filter(Boolean))];
  const found: CataloguePrinting[] = [];
  const db = supabaseAdmin();
  for (let index = 0; index < numbers.length; index += 40) {
    const chunk = numbers.slice(index, index + 40);
    const loaded = await db.from("catalogue_cards").select("id,game,name,set_name,card_number,language,edition,finish,rarity").is("retired_at", null).in("card_number", chunk).limit(1000);
    if (loaded.error) {
      if (/catalogue_cards|relation|retired_at/.test(loaded.error.message)) return found;
      throw new Error(loaded.error.message);
    }
    for (const row of loaded.data ?? []) {
      found.push({
        id: String(row.id),
        game: String(row.game ?? ""),
        name: String(row.name ?? ""),
        setName: String(row.set_name ?? ""),
        cardNumber: String(row.card_number ?? ""),
        language: String(row.language ?? ""),
        edition: String(row.edition ?? ""),
        finish: String(row.finish ?? ""),
        rarity: String(row.rarity ?? "")
      });
    }
  }
  return found;
}

async function existingCopies(ownerId: string, destination: BulkDestination) {
  const db = supabaseAdmin();
  const copies = new Map<string, { kind: "collection" | "inventory" | "draft"; id: string; quantity: number }>();
  if (destination === "collection") {
    for (let from = 0; from < 20_000; from += 500) {
      const loaded = await db.from("collection_items").select("id,game,name,set_name,card_number,language,edition,finish,condition,quantity").eq("owner_id", ownerId).range(from, from + 499);
      if (loaded.error) throw new Error(loaded.error.message);
      for (const row of loaded.data ?? []) {
        copies.set(duplicateKey({
          game: String(row.game ?? ""),
          name: String(row.name ?? ""),
          setName: String(row.set_name ?? ""),
          cardNumber: String(row.card_number ?? ""),
          language: String(row.language ?? ""),
          edition: String(row.edition ?? ""),
          finish: String(row.finish ?? ""),
          condition: String(row.condition ?? "")
        }), { kind: "collection", id: String(row.id), quantity: Number(row.quantity) });
      }
      if ((loaded.data ?? []).length < 500) break;
    }
    return copies;
  }
  for (let from = 0; from < 20_000; from += 500) {
    const loaded = await db.from("products").select("id,game,name,set_name,card_number,language,condition,stock").eq("seller_id", ownerId).eq("active", true).range(from, from + 499);
    if (loaded.error) throw new Error(loaded.error.message);
    for (const row of loaded.data ?? []) {
      copies.set(duplicateKey({
        game: String(row.game ?? ""),
        name: String(row.name ?? ""),
        setName: String(row.set_name ?? ""),
        cardNumber: String(row.card_number ?? ""),
        language: String(row.language ?? ""),
        edition: "",
        finish: "",
        condition: String(row.condition ?? "")
      }), { kind: "inventory", id: String(row.id), quantity: Number(row.stock) });
    }
    if ((loaded.data ?? []).length < 500) break;
  }
  for (let from = 0; from < 20_000; from += 500) {
    const loaded = await db.from("listing_drafts").select("id,game,name,set_name,card_number,language,edition,finish,condition,quantity").eq("owner_id", ownerId).range(from, from + 499);
    if (loaded.error) throw new Error(loaded.error.message);
    for (const row of loaded.data ?? []) {
      const key = duplicateKey({
        game: String(row.game ?? ""),
        name: String(row.name ?? ""),
        setName: String(row.set_name ?? ""),
        cardNumber: String(row.card_number ?? ""),
        language: String(row.language ?? ""),
        edition: String(row.edition ?? ""),
        finish: String(row.finish ?? ""),
        condition: String(row.condition ?? "")
      });
      if (!copies.has(key)) copies.set(key, { kind: "draft", id: String(row.id), quantity: Number(row.quantity) });
    }
    if ((loaded.data ?? []).length < 500) break;
  }
  return copies;
}

export async function applyMapping(jobId: string, ownerId: string, mapping: BulkMapping, destination: BulkDestination) {
  const loaded = await loadAllJobRows(jobId, ownerId);
  if (loaded.error) return loaded.error;
  const seen = new Set<string>();
  const updates: Record<string, unknown>[] = [];
  for (const row of loaded.rows) {
    const raw = Array.isArray(row.raw) ? row.raw.map((value) => String(value ?? "")) : [];
    const built = buildBulkCard(raw, mapping, destination, ownerId);
    let status: string = built.status;
    let message = built.message;
    let decision = "add";
    if (built.card) {
      const key = duplicateKey(built.card);
      if (seen.has(key)) {
        status = "duplicate";
        message = "This printing and condition appears more than once in the file. Skip it, or merge the quantity.";
        decision = "skip";
      } else seen.add(key);
    }
    updates.push({
      id: row.id,
      job_id: jobId,
      owner_id: ownerId,
      line: row.line,
      raw,
      card: built.card,
      status,
      message,
      decision,
      catalogue_id: null,
      existing_kind: null,
      existing_id: null
    });
  }
  for (let index = 0; index < updates.length; index += BULK_BATCH) {
    const saved = await supabaseAdmin().from("bulk_import_rows").upsert(updates.slice(index, index + BULK_BATCH), { onConflict: "id" });
    if (saved.error) return saved.error.message;
  }
  return "";
}

export async function matchJob(jobId: string, ownerId: string, destination: BulkDestination) {
  const loaded = await loadAllJobRows(jobId, ownerId);
  if (loaded.error) return loaded.error;
  const cards = loaded.rows.flatMap((row) => {
    const card = asCard(row.card);
    return card ? [card] : [];
  });
  const catalogue = await loadCatalogue(cards);
  const copies = await existingCopies(ownerId, destination);
  const updates: Record<string, unknown>[] = [];
  for (const row of loaded.rows) {
    const card = asCard(row.card);
    if (!card || row.status === "invalid") continue;
    const matched = matchCatalogue(card, catalogue);
    const existing = copies.get(duplicateKey(card)) ?? (destination === "collection" ? undefined : copies.get(duplicateKey({ ...card, edition: "", finish: "" })));
    let status = row.status === "warning" ? "warning" : matched.status;
    let message = [row.status === "warning" ? String(row.message ?? "") : "", matched.message].filter(Boolean).join(" ");
    let decision = String(row.decision ?? "add");
    if (existing) {
      status = "duplicate";
      message = `${message} This printing and condition is already in your ${existing.kind === "collection" ? "collection" : existing.kind === "inventory" ? "inventory" : "listing drafts"}. Skip it, merge the quantity, or update the existing record.`.trim();
      decision = "skip";
    } else if (row.status === "duplicate") {
      decision = "skip";
    }
    updates.push({
      id: row.id,
      job_id: jobId,
      owner_id: ownerId,
      line: row.line,
      raw: row.raw,
      card,
      status,
      message,
      catalogue_id: matched.catalogueId,
      existing_kind: existing?.kind ?? null,
      existing_id: existing?.id ?? null,
      decision
    });
  }
  for (let index = 0; index < updates.length; index += BULK_BATCH) {
    const saved = await supabaseAdmin().from("bulk_import_rows").upsert(updates.slice(index, index + BULK_BATCH), { onConflict: "id" });
    if (saved.error) return saved.error.message;
  }
  return "";
}

export async function editJobRows(jobId: string, ownerId: string, destination: BulkDestination, lines: number[], patch: { quantity?: number; condition?: string; askingPence?: number | null; purchasePence?: number | null; decision?: string }) {
  const loaded = await loadAllJobRows(jobId, ownerId);
  if (loaded.error) return loaded.error;
  const wanted = new Set(lines);
  for (const row of loaded.rows) {
    if (!wanted.has(Number(row.line))) continue;
    const card = asCard(row.card);
    if (!card) continue;
    const next = { ...card };
    if (patch.quantity != null) {
      const max = destination === "collection" ? 9999 : 99;
      if (!Number.isInteger(patch.quantity) || patch.quantity < 1 || patch.quantity > max) return `Quantity must be a whole number from 1 to ${max}.`;
      next.quantity = patch.quantity;
    }
    if (patch.condition) next.condition = patch.condition;
    if (patch.askingPence !== undefined) next.askingPence = patch.askingPence;
    if (patch.purchasePence !== undefined) next.purchasePence = patch.purchasePence;
    const decision = patch.decision && ["add", "skip", "merge", "update"].includes(patch.decision) ? patch.decision : String(row.decision ?? "add");
    const saved = await supabaseAdmin().from("bulk_import_rows").update({ card: next, decision }).eq("id", row.id).eq("owner_id", ownerId);
    if (saved.error) return saved.error.message;
  }
  return "";
}

export async function confirmJob(jobId: string, ownerId: string, destination: BulkDestination) {
  const loaded = await loadAllJobRows(jobId, ownerId);
  if (loaded.error) return { error: loaded.error, added: 0, merged: 0, updated: 0, skipped: 0, drafts: 0 };
  const db = supabaseAdmin();
  let added = 0;
  let merged = 0;
  let updated = 0;
  let skipped = 0;
  let drafts = 0;
  if (destination === "collection") {
    const count = await db.from("collection_items").select("id", { count: "exact", head: true }).eq("owner_id", ownerId);
    if (count.error) return { error: count.error.message, added, merged, updated, skipped, drafts };
    const additions = loaded.rows.filter((row) => row.status !== "invalid" && row.decision === "add").length;
    if ((count.count ?? 0) + additions > COLLECTION_ROW_CAP) return { error: "A collection stops at 20,000 cards.", added, merged, updated, skipped, drafts };
  }
  const additions: Record<string, unknown>[] = [];
  const draftAdds: Record<string, unknown>[] = [];
  for (const row of loaded.rows) {
    const card = asCard(row.card);
    if (!card || row.status === "invalid" || row.decision === "skip") {
      skipped += 1;
      continue;
    }
    if (row.decision === "merge" && row.existing_id) {
      const quantity = card.quantity;
      if (row.existing_kind === "collection") {
        const current = await db.from("collection_items").select("quantity").eq("id", row.existing_id).eq("owner_id", ownerId).maybeSingle();
        if (current.error || !current.data) return { error: "An existing collection card could not be updated.", added, merged, updated, skipped, drafts };
        const next = Math.min(9999, Number(current.data.quantity) + quantity);
        const saved = await db.from("collection_items").update({ quantity: next, updated_at: new Date().toISOString() }).eq("id", row.existing_id).eq("owner_id", ownerId);
        if (saved.error) return { error: saved.error.message, added, merged, updated, skipped, drafts };
      } else if (row.existing_kind === "inventory") {
        const current = await db.from("products").select("stock").eq("id", row.existing_id).eq("seller_id", ownerId).maybeSingle();
        if (current.error || !current.data) return { error: "An existing listing could not be updated.", added, merged, updated, skipped, drafts };
        const next = Math.min(99, Number(current.data.stock) + quantity);
        const saved = await db.from("products").update({ stock: next }).eq("id", row.existing_id).eq("seller_id", ownerId);
        if (saved.error) return { error: saved.error.message, added, merged, updated, skipped, drafts };
      } else {
        const current = await db.from("listing_drafts").select("quantity").eq("id", row.existing_id).eq("owner_id", ownerId).maybeSingle();
        if (current.error || !current.data) return { error: "An existing draft could not be updated.", added, merged, updated, skipped, drafts };
        const next = Math.min(99, Number(current.data.quantity) + quantity);
        const saved = await db.from("listing_drafts").update({ quantity: next, updated_at: new Date().toISOString() }).eq("id", row.existing_id).eq("owner_id", ownerId);
        if (saved.error) return { error: saved.error.message, added, merged, updated, skipped, drafts };
      }
      merged += 1;
      continue;
    }
    if (row.decision === "update" && row.existing_id) {
      if (row.existing_kind === "collection") {
        const saved = await db.from("collection_items").update({
          quantity: card.quantity,
          condition: card.condition,
          purchase_pence: card.purchasePence,
          updated_at: new Date().toISOString()
        }).eq("id", row.existing_id).eq("owner_id", ownerId);
        if (saved.error) return { error: saved.error.message, added, merged, updated, skipped, drafts };
      } else if (row.existing_kind === "inventory") {
        const changes: Record<string, unknown> = { stock: card.quantity, condition: card.condition };
        if (card.askingPence != null) changes.price_pence = card.askingPence;
        const saved = await db.from("products").update(changes).eq("id", row.existing_id).eq("seller_id", ownerId);
        if (saved.error) return { error: saved.error.message, added, merged, updated, skipped, drafts };
      } else {
        const saved = await db.from("listing_drafts").update({
          quantity: card.quantity,
          condition: card.condition,
          purchase_pence: card.purchasePence,
          asking_pence: card.askingPence,
          updated_at: new Date().toISOString()
        }).eq("id", row.existing_id).eq("owner_id", ownerId);
        if (saved.error) return { error: saved.error.message, added, merged, updated, skipped, drafts };
      }
      updated += 1;
      continue;
    }
    if (destination === "collection") {
      additions.push({
        owner_id: ownerId,
        catalogue_id: row.catalogue_id || null,
        catalogue_verified: Boolean(row.catalogue_id),
        game: card.game,
        name: card.name,
        set_name: card.setName,
        card_number: card.cardNumber,
        language: card.language,
        edition: card.edition,
        finish: card.finish,
        rarity: card.rarity,
        condition: card.condition,
        quantity: card.quantity,
        purchase_pence: card.purchasePence,
        notes: ""
      });
      continue;
    }
    draftAdds.push({
      owner_id: ownerId,
      catalogue_id: row.catalogue_id || null,
      catalogue_verified: Boolean(row.catalogue_id),
      game: card.game,
      name: card.name,
      set_name: card.setName,
      card_number: card.cardNumber,
      language: card.language,
      edition: card.edition,
      finish: card.finish,
      rarity: card.rarity,
      condition: card.condition,
      quantity: card.quantity,
      purchase_pence: card.purchasePence,
      asking_pence: card.askingPence,
      image_url: card.frontPhoto || null,
      back_image_url: card.backPhoto || null,
      notes: ""
    });
  }
  for (let index = 0; index < additions.length; index += 50) {
    const chunk = additions.slice(index, index + 50);
    const saved = await db.from("collection_items").insert(chunk);
    if (saved.error) return { error: saved.error.message, added, merged, updated, skipped, drafts };
    added += chunk.length;
  }
  for (let index = 0; index < draftAdds.length; index += 50) {
    const chunk = draftAdds.slice(index, index + 50);
    const saved = await db.from("listing_drafts").insert(chunk);
    if (saved.error) return { error: saved.error.message, added, merged, updated, skipped, drafts };
    drafts += chunk.length;
  }
  return { error: "", added, merged, updated, skipped, drafts };
}

export async function jobSummary(jobId: string, ownerId: string) {
  const loaded = await loadAllJobRows(jobId, ownerId);
  if (loaded.error) return { error: loaded.error, counts: {} as Record<string, number> };
  const counts: Record<string, number> = { ready: 0, matched: 0, unmatched: 0, warning: 0, invalid: 0, duplicate: 0 };
  for (const row of loaded.rows) counts[String(row.status)] = (counts[String(row.status)] ?? 0) + 1;
  return { error: "", counts };
}
