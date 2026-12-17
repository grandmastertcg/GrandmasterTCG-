import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { previewSealedCsv } from "@/lib/sealed-import";
import { readSealedDraft, sealedIdentityKey, sealedSlug } from "@/lib/sealed";
import { sealedStorageMissing } from "@/lib/sealed-store";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return null;
  const { data } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return data ? user : null;
}

async function spareSlug(slug: string) {
  const db = supabaseAdmin();
  let next = slug;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const taken = await db.from("sealed_products").select("id").eq("slug", next).maybeSingle();
    if (!taken.data) return next;
    next = `${slug}-${attempt + 2}`.slice(0, 90);
  }
  return "";
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const limited = await enforceRateLimit(request, "catalogue-admin", admin.id);
  if (limited) return limited;
  const db = supabaseAdmin();
  const pending = await db.from("sealed_submissions").select("id,seller_id,identity_key,payload,status,created_at").eq("status", "pending").order("created_at", { ascending: true }).limit(100);
  if (pending.error) {
    if (sealedStorageMissing(pending.error.message)) return NextResponse.json({ ready: false, pending: [], products: [] });
    return NextResponse.json({ error: "Sealed proposals could not be loaded." }, { status: 500 });
  }
  const products = await db.from("sealed_products").select("id,slug,name,game,set_name,language,edition,product_kind,release_date,barcode,manufacturer,length_mm,width_mm,height_mm,weight_g,status,merged_into").eq("status", "approved").order("name", { ascending: true }).limit(200);
  return NextResponse.json({ ready: true, pending: pending.data ?? [], products: products.error ? [] : products.data ?? [] });
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const limited = await enforceRateLimit(request, "catalogue-admin", admin.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "The change could not be read." }, { status: 400 });
  const action = String((body as { action?: unknown }).action ?? "");
  if (action === "approve") return approve(String((body as { id?: unknown }).id ?? ""));
  if (action === "reject") return reject(String((body as { id?: unknown }).id ?? ""), String((body as { note?: unknown }).note ?? ""));
  if (action === "merge") return merge(String((body as { duplicateId?: unknown }).duplicateId ?? ""), String((body as { keeperId?: unknown }).keeperId ?? ""));
  if (action === "correct") return correct(String((body as { id?: unknown }).id ?? ""), body as Record<string, unknown>);
  if (action === "preview" || action === "import") return importCsv(action, String((body as { csv?: unknown }).csv ?? ""));
  return NextResponse.json({ error: "Choose approve, reject, merge, correct, preview or import." }, { status: 400 });
}

async function approve(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown proposal." }, { status: 400 });
  const db = supabaseAdmin();
  const loaded = await db.from("sealed_submissions").select("id,payload,status").eq("id", id).maybeSingle();
  if (loaded.error || !loaded.data || loaded.data.status !== "pending") return NextResponse.json({ error: "That proposal is not waiting." }, { status: 400 });
  const payload = loaded.data.payload;
  if (!payload || typeof payload !== "object") return NextResponse.json({ error: "That proposal is incomplete." }, { status: 400 });
  const read = readSealedDraft(payload as Record<string, unknown>);
  if ("error" in read) return NextResponse.json({ error: read.error }, { status: 400 });
  const draft = read.draft;
  const identity = sealedIdentityKey(draft);
  const duplicate = await db.from("sealed_products").select("id,slug").eq("identity_key", identity).eq("status", "approved").maybeSingle();
  if (duplicate.data) {
    await db.from("sealed_submissions").update({ status: "merged", sealed_product_id: duplicate.data.id, review_note: "Already in the catalogue." }).eq("id", id);
    return NextResponse.json({ merged: true, productId: duplicate.data.id, slug: duplicate.data.slug });
  }
  if (draft.barcode) {
    const barcode = await db.from("sealed_products").select("id,name").eq("barcode", draft.barcode).eq("status", "approved").maybeSingle();
    if (barcode.data) return NextResponse.json({ error: `That barcode is already used by ${barcode.data.name}.` }, { status: 409 });
  }
  const slug = await spareSlug(sealedSlug(draft));
  if (!slug) return NextResponse.json({ error: "A page address could not be reserved." }, { status: 409 });
  const row = {
    slug,
    identity_key: identity,
    name: draft.name,
    game: draft.game,
    set_name: draft.setName,
    language: draft.language,
    edition: draft.edition,
    product_kind: draft.kind,
    release_date: draft.releaseDate,
    barcode: draft.barcode,
    manufacturer: draft.manufacturer,
    length_mm: draft.pack.lengthMm,
    width_mm: draft.pack.widthMm,
    height_mm: draft.pack.heightMm,
    weight_g: draft.pack.grams,
    status: "approved" as const
  };
  let created = await db.from("sealed_products").insert({ ...row, stackable: draft.stackable }).select("id,slug").single();
  if (created.error && /stackable/.test(created.error.message)) created = await db.from("sealed_products").insert(row).select("id,slug").single();
  if (created.error || !created.data) {
    if (created.error && /duplicate key|identity|barcode/i.test(created.error.message)) {
      return NextResponse.json({ error: "That product is already in the catalogue." }, { status: 409 });
    }
    return NextResponse.json({ error: "The sealed product could not be approved." }, { status: 500 });
  }
  await db.from("sealed_submissions").update({ status: "approved", sealed_product_id: created.data.id }).eq("id", id);
  return NextResponse.json({ product: created.data });
}

async function reject(id: string, note: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown proposal." }, { status: 400 });
  const saved = await supabaseAdmin().from("sealed_submissions").update({ status: "rejected", review_note: note.trim().slice(0, 240) || "Not approved." }).eq("id", id).eq("status", "pending").select("id").maybeSingle();
  if (saved.error || !saved.data) return NextResponse.json({ error: "That proposal is not waiting." }, { status: 400 });
  return NextResponse.json({ ok: true });
}

async function merge(duplicateId: string, keeperId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(duplicateId) || !/^[0-9a-f-]{36}$/i.test(keeperId) || duplicateId === keeperId) {
    return NextResponse.json({ error: "Choose two different catalogue products." }, { status: 400 });
  }
  const db = supabaseAdmin();
  const rows = await db.from("sealed_products").select("id,status").in("id", [duplicateId, keeperId]);
  const found = new Map((rows.data ?? []).map((row) => [row.id, row.status]));
  if (found.get(duplicateId) !== "approved" || found.get(keeperId) !== "approved") {
    return NextResponse.json({ error: "Both products must be approved before they can be merged." }, { status: 400 });
  }
  const moved = await db.from("products").update({ sealed_product_id: keeperId }).eq("sealed_product_id", duplicateId);
  if (moved.error) return NextResponse.json({ error: "The listings could not be moved." }, { status: 500 });
  const retired = await db.from("sealed_products").update({ status: "retired", merged_into: keeperId, updated_at: new Date().toISOString() }).eq("id", duplicateId).eq("status", "approved").select("id").maybeSingle();
  if (retired.error || !retired.data) return NextResponse.json({ error: "The duplicate could not be retired." }, { status: 500 });
  await db.from("sealed_submissions").update({ status: "merged", sealed_product_id: keeperId }).eq("sealed_product_id", duplicateId);
  return NextResponse.json({ ok: true });
}

async function correct(id: string, body: Record<string, unknown>) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown catalogue product." }, { status: 400 });
  const read = readSealedDraft(body);
  if ("error" in read) return NextResponse.json({ error: read.error }, { status: 400 });
  const draft = read.draft;
  const identity = sealedIdentityKey(draft);
  const db = supabaseAdmin();
  const clash = await db.from("sealed_products").select("id").eq("identity_key", identity).eq("status", "approved").neq("id", id).maybeSingle();
  if (clash.data) return NextResponse.json({ error: "Another catalogue product already uses that name, game, set, type, language and edition." }, { status: 409 });
  if (draft.barcode) {
    const barcode = await db.from("sealed_products").select("id,name").eq("barcode", draft.barcode).eq("status", "approved").neq("id", id).maybeSingle();
    if (barcode.data) return NextResponse.json({ error: `That barcode is already used by ${barcode.data.name}.` }, { status: 409 });
  }
  const saved = await db.from("sealed_products").update({
    identity_key: identity,
    name: draft.name,
    game: draft.game,
    set_name: draft.setName,
    language: draft.language,
    edition: draft.edition,
    product_kind: draft.kind,
    release_date: draft.releaseDate,
    barcode: draft.barcode,
    manufacturer: draft.manufacturer,
    length_mm: draft.pack.lengthMm,
    width_mm: draft.pack.widthMm,
    height_mm: draft.pack.heightMm,
    weight_g: draft.pack.grams,
    stackable: draft.stackable,
    updated_at: new Date().toISOString()
  }).eq("id", id).eq("status", "approved").select("id,slug").maybeSingle();
  if (saved.error && /stackable/.test(saved.error.message)) {
    const retry = await db.from("sealed_products").update({
      identity_key: identity,
      name: draft.name,
      game: draft.game,
      set_name: draft.setName,
      language: draft.language,
      edition: draft.edition,
      product_kind: draft.kind,
      release_date: draft.releaseDate,
      barcode: draft.barcode,
      manufacturer: draft.manufacturer,
      length_mm: draft.pack.lengthMm,
      width_mm: draft.pack.widthMm,
      height_mm: draft.pack.heightMm,
      weight_g: draft.pack.grams,
      updated_at: new Date().toISOString()
    }).eq("id", id).eq("status", "approved").select("id,slug").maybeSingle();
    if (retry.error || !retry.data) return NextResponse.json({ error: "The catalogue product could not be corrected." }, { status: 500 });
    await db.from("products").update({ name: draft.name, game: draft.game, set_name: draft.setName, language: draft.language }).eq("sealed_product_id", id);
    return NextResponse.json({ product: retry.data });
  }
  if (saved.error || !saved.data) return NextResponse.json({ error: "The catalogue product could not be corrected." }, { status: 500 });
  await db.from("products").update({ name: draft.name, game: draft.game, set_name: draft.setName, language: draft.language }).eq("sealed_product_id", id);
  return NextResponse.json({ product: saved.data });
}

async function importCsv(action: "preview" | "import", csv: string) {
  if (csv.length < 20 || csv.length > 200000) return NextResponse.json({ error: "Paste the catalogue file, up to 200,000 characters." }, { status: 400 });
  const db = supabaseAdmin();
  const existing = await db.from("sealed_products").select("identity_key,barcode").eq("status", "approved").limit(5000);
  if (existing.error) {
    if (sealedStorageMissing(existing.error.message)) return NextResponse.json({ error: "The sealed catalogue is not installed on this database yet." }, { status: 503 });
    return NextResponse.json({ error: "The sealed catalogue could not be checked." }, { status: 500 });
  }
  const rows = previewSealedCsv(csv, (existing.data ?? []).map((row) => ({ identity: row.identity_key, barcode: row.barcode })));
  if (action === "preview") {
    return NextResponse.json({
      rows: rows.map(({ draft: _draft, ...row }) => row),
      ready: rows.filter((row) => row.status === "ready").length,
      duplicates: rows.filter((row) => row.status === "duplicate").length,
      invalid: rows.filter((row) => row.status === "invalid").length
    });
  }
  const added: { line: number; slug: string }[] = [];
  for (const row of rows) {
    if (row.status !== "ready" || !row.draft) continue;
    const identity = row.identity;
    const clash = await db.from("sealed_products").select("id").eq("identity_key", identity).eq("status", "approved").maybeSingle();
    if (clash.data) continue;
    const slug = await spareSlug(sealedSlug(row.draft));
    if (!slug) continue;
    const inserted = await db.from("sealed_products").insert({
      slug,
      identity_key: identity,
      name: row.draft.name,
      game: row.draft.game,
      set_name: row.draft.setName,
      language: row.draft.language,
      edition: row.draft.edition,
      product_kind: row.draft.kind,
      release_date: row.draft.releaseDate,
      barcode: row.draft.barcode,
      manufacturer: row.draft.manufacturer,
      length_mm: row.draft.pack.lengthMm,
      width_mm: row.draft.pack.widthMm,
      height_mm: row.draft.pack.heightMm,
      weight_g: row.draft.pack.grams,
      stackable: row.draft.stackable,
      status: "approved"
    }).select("id,slug").single();
    let saved = inserted;
    if (saved.error && /stackable/.test(saved.error.message)) {
      saved = await db.from("sealed_products").insert({
        slug,
        identity_key: identity,
        name: row.draft.name,
        game: row.draft.game,
        set_name: row.draft.setName,
        language: row.draft.language,
        edition: row.draft.edition,
        product_kind: row.draft.kind,
        release_date: row.draft.releaseDate,
        barcode: row.draft.barcode,
        manufacturer: row.draft.manufacturer,
        length_mm: row.draft.pack.lengthMm,
        width_mm: row.draft.pack.widthMm,
        height_mm: row.draft.pack.heightMm,
        weight_g: row.draft.pack.grams,
        status: "approved"
      }).select("id,slug").single();
    }
    if (saved.data) added.push({ line: row.line, slug: saved.data.slug });
  }
  return NextResponse.json({ added, skipped: rows.length - added.length });
}
