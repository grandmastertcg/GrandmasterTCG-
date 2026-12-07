import { catalogueSlug, listingIdentity, listingProductType, sameCatalogueText, type ProductType } from "@/lib/catalogue";
import { supabaseAdmin } from "@/lib/supabase";

type Listed = {
  id: string;
  name: string;
  game: string;
  set_name: string | null;
  card_number: string | null;
  rarity: string | null;
  image_url: string | null;
  bundle_size?: number | null;
  description?: string | null;
  catalogue_id?: string | null;
};

type Group = { key: string; rows: Listed[]; type: ProductType };

function missingColumn(message: string) {
  return /catalogue_id|catalogue_cards|catalogue_reviews|relation|column/.test(message);
}

async function ensureCard(group: Group) {
  const db = supabaseAdmin();
  const sample = group.rows[0];
  const existing = await db.from("catalogue_cards").select("id,slug").eq("identity_key", group.key).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return existing.data;

  const card = {
    game: sample.game,
    name: sample.name.trim(),
    set_name: sample.set_name?.trim() || "",
    set_code: "",
    card_number: sample.card_number?.trim() || "",
    rarity: group.rows.map((row) => row.rarity?.trim()).find(Boolean) || null,
    finish: "",
    edition: "",
    product_type: group.type,
    image_url: group.rows.find((row) => row.image_url)?.image_url ?? null,
    identity_key: group.key
  };
  let slug = catalogueSlug(card);
  const taken = await db.from("catalogue_cards").select("slug").eq("slug", slug).maybeSingle();
  if (taken.data) slug = `${slug}-${group.key.length}`.slice(0, 160);
  const inserted = await db.from("catalogue_cards").insert({ ...card, slug }).select("id,slug").single();
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message || "The catalogue card could not be saved.");
  return inserted.data;
}

async function findTcgdexCard(row: Listed) {
  if (row.game !== "Pokémon") return null;
  const setName = row.set_name?.trim() ?? "";
  const number = row.card_number?.trim() ?? "";
  if (!setName || !number) return null;
  const db = supabaseAdmin();
  const loaded = await db.from("catalogue_cards").select("id,set_name,card_number,retired_at").eq("game", "Pokémon").eq("source", "tcgdex").ilike("set_name", setName).limit(40);
  if (loaded.error) {
    if (missingColumn(loaded.error.message)) return null;
    throw new Error(loaded.error.message);
  }
  const local = number.split("/")[0]?.trim() ?? "";
  const hits = (loaded.data ?? []).filter((card) => {
    if (card.retired_at) return false;
    if (!sameCatalogueText(card.set_name, setName)) return false;
    return sameCatalogueText(card.card_number, number) || (local !== number && sameCatalogueText(card.card_number, local));
  });
  if (hits.length > 1) return "many" as const;
  return hits[0] ?? null;
}

async function rememberReview(productId: string, reason: string, catalogueId?: string | null) {
  const db = supabaseAdmin();
  const pending = await db.from("catalogue_reviews").select("id").eq("product_id", productId).eq("status", "pending").maybeSingle();
  if (pending.error) {
    if (missingColumn(pending.error.message)) return;
    throw new Error(pending.error.message);
  }
  if (pending.data) return;
  const saved = await db.from("catalogue_reviews").insert({
    product_id: productId,
    catalogue_id: catalogueId ?? null,
    reason
  });
  if (saved.error && !missingColumn(saved.error.message)) throw new Error(saved.error.message);
}

export async function matchCatalogue(apply: boolean) {
  const db = supabaseAdmin();
  const loaded = await db.from("products").select("id,name,game,set_name,card_number,rarity,image_url,bundle_size,description,catalogue_id").limit(5000);
  if (loaded.error) {
    if (missingColumn(loaded.error.message)) return { ready: false, exact: 0, review: 0, linked: 0 };
    throw new Error(loaded.error.message);
  }

  const groups = new Map<string, Group>();
  const loose: Listed[] = [];
  for (const row of (loaded.data ?? []) as Listed[]) {
    if (row.catalogue_id) continue;
    const key = listingIdentity(row);
    if (!key) {
      loose.push(row);
      continue;
    }
    const current = groups.get(key) ?? { key, rows: [], type: listingProductType(row) };
    current.rows.push(row);
    groups.set(key, current);
  }

  let exact = 0;
  let review = 0;
  let linked = 0;
  const sample: { name: string; set: string | null; number: string | null; action: string }[] = [];

  for (const group of groups.values()) {
    const rarities = new Set(group.rows.map((row) => (row.rarity ?? "").trim()).filter(Boolean));
    const sampleRow = group.rows[0];
    if (rarities.size > 1) {
      review += group.rows.length;
      if (sample.length < 12) sample.push({ name: sampleRow.name, set: sampleRow.set_name, number: sampleRow.card_number, action: "Review: more than one rarity" });
      if (apply) {
        for (const row of group.rows) await rememberReview(row.id, "The same set and collector number is listed with more than one rarity, so it was not linked.");
      }
      continue;
    }
    const tcgdex = await findTcgdexCard(sampleRow);
    if (tcgdex === "many") {
      review += group.rows.length;
      if (sample.length < 12) sample.push({ name: sampleRow.name, set: sampleRow.set_name, number: sampleRow.card_number, action: "Review: choose the printing" });
      if (apply) {
        for (const row of group.rows) await rememberReview(row.id, "This listing matches more than one Pokémon printing. Choose the printing in the catalogue search.");
      }
      continue;
    }
    if (tcgdex) {
      exact += group.rows.length;
      if (sample.length < 12) sample.push({ name: sampleRow.name, set: sampleRow.set_name, number: sampleRow.card_number, action: apply ? "Link" : "Would link" });
      if (!apply) continue;
      const saved = await db.from("products").update({ catalogue_id: tcgdex.id }).in("id", group.rows.map((row) => row.id)).is("catalogue_id", null);
      if (saved.error) throw new Error(saved.error.message);
      linked += group.rows.length;
      continue;
    }
    exact += group.rows.length;
    if (sample.length < 12) sample.push({ name: sampleRow.name, set: sampleRow.set_name, number: sampleRow.card_number, action: apply ? "Link" : "Would link" });
    if (!apply) continue;
    const card = await ensureCard(group);
    const ids = group.rows.map((row) => row.id);
    const saved = await db.from("products").update({ catalogue_id: card.id }).in("id", ids).is("catalogue_id", null);
    if (saved.error) throw new Error(saved.error.message);
    linked += ids.length;
  }

  for (const row of loose) {
    review += 1;
    if (sample.length < 12) sample.push({ name: row.name, set: row.set_name, number: row.card_number, action: "Review: missing set or number" });
    if (apply) await rememberReview(row.id, "This listing has no set or collector number, so it was not matched to a catalogue card.");
  }

  return { ready: true, exact, review, linked, sample };
}
