import { catalogueSlug, explicitLanguage, listingIdentity, listingProductType, sameCatalogueText, type ProductType } from "@/lib/catalogue";
import { languageReviewReason } from "@/lib/catalogue-language";
import { supabaseAdmin } from "@/lib/supabase";

type Listed = {
  id: string;
  name: string;
  game: string;
  set_name: string | null;
  card_number: string | null;
  rarity: string | null;
  image_url: string | null;
  language?: string | null;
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
    language: explicitLanguage(sample.game, sample.language),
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
  const language = explicitLanguage(row.game, row.language);
  const setName = row.set_name?.trim() ?? "";
  const number = row.card_number?.trim() ?? "";
  if (!language || !setName || !number) return null;
  const db = supabaseAdmin();
  const loaded = await db.from("catalogue_cards").select("id,set_name,card_number,retired_at,language").eq("game", "Pokémon").eq("source", "tcgdex").eq("language", language).ilike("set_name", setName).limit(40);
  if (loaded.error) {
    if (missingColumn(loaded.error.message)) return null;
    throw new Error(loaded.error.message);
  }
  const local = number.split("/")[0]?.trim() ?? "";
  const hits = (loaded.data ?? []).filter((card) => {
    if (card.retired_at) return false;
    if (explicitLanguage("Pokémon", card.language) !== language) return false;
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

async function reviewLinkedLanguages(apply: boolean) {
  const db = supabaseAdmin();
  const loaded = await db.from("products").select("id,language,catalogue_id,catalogue_cards(language)").not("catalogue_id", "is", null).limit(5000);
  if (loaded.error) {
    if (missingColumn(loaded.error.message)) return 0;
    throw new Error(loaded.error.message);
  }
  let review = 0;
  for (const row of loaded.data ?? []) {
    const linked = Array.isArray(row.catalogue_cards) ? row.catalogue_cards[0] : row.catalogue_cards;
    const reason = languageReviewReason(linked && "language" in linked ? linked.language : null, row.language);
    if (!reason) continue;
    review += 1;
    if (apply) await rememberReview(row.id, reason, row.catalogue_id);
  }
  return review;
}

export async function matchCatalogue(apply: boolean) {
  const db = supabaseAdmin();
  const languageColumn = await db.from("catalogue_cards").select("language").limit(1);
  if (languageColumn.error) {
    if (/language/.test(languageColumn.error.message)) {
      return { ready: false, exact: 0, review: 0, linked: 0, sample: [], message: "Apply the catalogue language migration before linking cards." };
    }
    if (missingColumn(languageColumn.error.message)) return { ready: false, exact: 0, review: 0, linked: 0, sample: [] };
    throw new Error(languageColumn.error.message);
  }
  const loaded = await db.from("products").select("id,name,game,set_name,card_number,rarity,image_url,language,bundle_size,description,catalogue_id").limit(5000);
  if (loaded.error) {
    if (missingColumn(loaded.error.message)) return { ready: false, exact: 0, review: 0, linked: 0 };
    throw new Error(loaded.error.message);
  }

  const groups = new Map<string, Group>();
  const loose: Listed[] = [];
  for (const row of (loaded.data ?? []) as Listed[]) {
    if (row.catalogue_id) continue;
    const key = listingIdentity(row);
    if (!key || !explicitLanguage(row.game, row.language)) {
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
    if (sample.length < 12) sample.push({ name: row.name, set: row.set_name, number: row.card_number, action: explicitLanguage(row.game, row.language) ? "Review: missing set or number" : "Review: language was not recorded" });
    const reason = !explicitLanguage(row.game, row.language)
      ? "This listing has no recorded language, so it was not matched or treated as English."
      : "This listing has no set or collector number, so it was not matched to a catalogue card.";
    if (apply) await rememberReview(row.id, reason);
  }

  review += await reviewLinkedLanguages(apply);
  return { ready: true, exact, review, linked, sample };
}
