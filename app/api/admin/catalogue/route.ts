import { NextRequest, NextResponse } from "next/server";
import { catalogueSlug, identityKey, PRODUCT_TYPES, type ProductType } from "@/lib/catalogue";
import { SALE_GAMES } from "@/lib/catalog";
import { matchCatalogue } from "@/lib/catalogue-match";
import { importTcgdexBatch } from "@/lib/tcgdex-import";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

export const maxDuration = 60;

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return null;
  const { data } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return data ? user : null;
}

async function uniqueSlug(card: Parameters<typeof catalogueSlug>[0], key: string) {
  const db = supabaseAdmin();
  let slug = catalogueSlug(card);
  const taken = await db.from("catalogue_cards").select("id,identity_key").eq("slug", slug).maybeSingle();
  if (!taken.data || taken.data.identity_key === key) return slug;
  slug = `${slug}-${key.length}`.slice(0, 160);
  return slug;
}

export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const db = supabaseAdmin();
  const requests = await db.from("catalogue_requests").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,note,status,created_at").eq("status", "pending").order("created_at", { ascending: true }).limit(100);
  const reviews = await db.from("catalogue_reviews").select("id,product_id,reason,status,created_at,products(name,game,set_name,card_number)").eq("status", "pending").order("created_at", { ascending: true }).limit(100);
  if (requests.error || reviews.error) {
    const message = requests.error?.message || reviews.error?.message || "";
    if (/catalogue_requests|catalogue_reviews|relation/.test(message)) return NextResponse.json({ ready: false, requests: [], reviews: [] });
    return NextResponse.json({ error: "The catalogue queue could not be loaded." }, { status: 500 });
  }
  const sync = await db.from("catalogue_sync").select("last_run,last_error").eq("id", 1).maybeSingle();
  const sets = sync.error ? null : await db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("skipped", false);
  const done = sync.error ? null : await db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("skipped", false).not("synced_at", "is", null);
  const cards = sync.error ? null : await db.from("catalogue_cards").select("id", { count: "exact", head: true }).eq("source", "tcgdex").is("retired_at", null);
  return NextResponse.json({
    ready: true,
    requests: requests.data ?? [],
    reviews: reviews.data ?? [],
    tcgdex: sync.error ? { ready: false } : {
      ready: true,
      lastRun: sync.data?.last_run ?? null,
      lastError: sync.data?.last_error ?? null,
      setsDone: done?.count ?? 0,
      setsTotal: sets?.count ?? 0,
      cards: cards?.count ?? 0
    }
  });
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const action = body && typeof body === "object" ? String(body.action ?? "") : "";
  const db = supabaseAdmin();

  if (action === "tcgdex") {
    try {
      return NextResponse.json(await importTcgdexBatch());
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "The Pokémon catalogue could not be imported." }, { status: 500 });
    }
  }

  if (action === "preview" || action === "apply") {
    try {
      const result = await matchCatalogue(action === "apply");
      return NextResponse.json(result);
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "The catalogue match could not be run." }, { status: 500 });
    }
  }

  if (action === "approve") {
    const row = await db.from("catalogue_requests").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,release_date,status").eq("id", String(body.id ?? "")).maybeSingle();
    if (row.error || !row.data || row.data.status !== "pending") return NextResponse.json({ error: "That request is not waiting." }, { status: 400 });
    const card = row.data;
    if (!SALE_GAMES.includes(card.game as (typeof SALE_GAMES)[number]) || !PRODUCT_TYPES.includes(card.product_type as ProductType)) {
      return NextResponse.json({ error: "That request does not match a supported game or product type." }, { status: 400 });
    }
    const key = identityKey({ ...card, product_type: card.product_type as ProductType });
    const existing = await db.from("catalogue_cards").select("id").eq("identity_key", key).maybeSingle();
    let catalogueId = existing.data?.id ?? "";
    if (!catalogueId) {
      const slug = await uniqueSlug(card, key);
      const inserted = await db.from("catalogue_cards").insert({
        game: card.game,
        name: card.name,
        set_name: card.set_name,
        set_code: card.set_code || "",
        card_number: card.card_number || "",
        rarity: card.rarity,
        finish: card.finish || "",
        edition: card.edition || "",
        product_type: card.product_type,
        image_url: card.image_url,
        release_date: card.release_date,
        slug,
        identity_key: key
      }).select("id").single();
      if (inserted.error || !inserted.data) return NextResponse.json({ error: "The catalogue card could not be saved." }, { status: 500 });
      catalogueId = inserted.data.id;
    }
    await db.from("catalogue_requests").update({ status: "approved", catalogue_id: catalogueId }).eq("id", card.id);
    return NextResponse.json({ catalogueId });
  }

  if (action === "reject") {
    const saved = await db.from("catalogue_requests").update({ status: "rejected" }).eq("id", String(body.id ?? "")).eq("status", "pending").select("id").maybeSingle();
    if (!saved.data) return NextResponse.json({ error: "That request is not waiting." }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (action === "dismiss") {
    const saved = await db.from("catalogue_reviews").update({ status: "dismissed" }).eq("id", String(body.id ?? "")).eq("status", "pending").select("id").maybeSingle();
    if (!saved.data) return NextResponse.json({ error: "That review is not waiting." }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Choose a catalogue action." }, { status: 400 });
}
