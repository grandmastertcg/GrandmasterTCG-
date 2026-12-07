import { catalogueSlug, identityKey } from "@/lib/catalogue";
import { supabaseAdmin } from "@/lib/supabase";
import { cardPrintings, isPocketSet, tcgdexImage, tcgdexJson, type TcgdexCard } from "@/lib/tcgdex";

type SavedCard = {
  id: string;
  game: string;
  name: string;
  set_name: string;
  set_code: string;
  card_number: string;
  rarity: string | null;
  finish: string;
  edition: string;
  language: string | null;
  image_url: string | null;
  source_id: string | null;
};

type FullCard = TcgdexCard & { set?: { id?: string; name?: string } };

const inflight = new Map<string, Promise<SavedCard[]>>();

function cardIdOf(sourceId: string) {
  const body = sourceId.slice("tcgdex:en:".length);
  const split = body.lastIndexOf(":");
  return split >= 0 ? body.slice(0, split) : body;
}

async function rowFor(sourceId: string) {
  const db = supabaseAdmin();
  const withEdit = await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,image_url,source_id,edited_at,merged_into,retired_at").eq("source_id", sourceId).maybeSingle();
  if (withEdit.error && /edited_at|merged_into|retired_at/.test(withEdit.error.message)) {
    const plain = await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,image_url,source_id").eq("source_id", sourceId).maybeSingle();
    if (plain.error) throw new Error(plain.error.message);
    return plain.data ? { ...plain.data, edited_at: null, merged_into: null, retired_at: null } : null;
  }
  if (withEdit.error) throw new Error(withEdit.error.message);
  return withEdit.data;
}

async function followMerge(row: NonNullable<Awaited<ReturnType<typeof rowFor>>>) {
  if (!row.merged_into) return row;
  const target = await supabaseAdmin().from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,image_url,source_id").eq("id", row.merged_into).maybeSingle();
  if (target.error || !target.data) return row;
  return { ...target.data, edited_at: null, merged_into: null, retired_at: null };
}

export async function importTcgdexCard(cardId: string) {
  const key = cardId.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9.-]{0,40}$/.test(key)) throw new Error("That card could not be imported.");
  const running = inflight.get(key);
  if (running) return running;
  const job = writeCard(key).finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

async function writeCard(cardId: string): Promise<SavedCard[]> {
  const languageColumn = await supabaseAdmin().from("catalogue_cards").select("language").limit(1);
  if (languageColumn.error && /language/.test(languageColumn.error.message)) {
    throw new Error("Apply the catalogue language migration before importing cards.");
  }
  const card = await tcgdexJson<FullCard>(`/cards/${encodeURIComponent(cardId)}`);
  if (card.id !== cardId) throw new Error("That card could not be imported.");
  const setCode = card.set?.id || cardIdOf(`tcgdex:en:${card.id}:base`);
  const setName = card.set?.name || setCode;
  if (isPocketSet({ id: setCode })) throw new Error("Pokémon TCG Pocket cards are not part of this catalogue.");
  const saved: SavedCard[] = [];
  for (const printing of cardPrintings(card)) {
    const current = await rowFor(printing.sourceId);
    if (current) {
      const followed = await followMerge(current);
      if (!current.merged_into && !current.edited_at && current.retired_at) {
        await supabaseAdmin().from("catalogue_cards").update({ retired_at: null }).eq("id", current.id);
      }
      saved.push(followed);
      continue;
    }
    const fields = {
      game: "Pokémon",
      name: card.name.trim(),
      set_name: setName,
      set_code: setCode,
      card_number: String(card.localId ?? "").trim(),
      rarity: card.rarity?.trim() || null,
      finish: printing.finish,
      edition: printing.edition,
      product_type: "single" as const,
      language: "English",
      image_url: tcgdexImage(card.image, "low"),
      source: "tcgdex",
      source_id: printing.sourceId,
      retired_at: null
    };
    if (!fields.name || !fields.card_number) continue;
    const identity = identityKey(fields);
    const clash = await supabaseAdmin().from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,image_url,source_id").eq("identity_key", identity).maybeSingle();
    if (clash.data) {
      saved.push(clash.data);
      continue;
    }
    let slug = catalogueSlug(fields);
    const taken = await supabaseAdmin().from("catalogue_cards").select("id").eq("slug", slug).maybeSingle();
    if (taken.data) slug = `${slug}-${printing.variant}`.slice(0, 160);
    const inserted = await supabaseAdmin().from("catalogue_cards").insert({ ...fields, slug, identity_key: identity }).select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,image_url,source_id").single();
    if (inserted.error) {
      if (/source_id|identity_key|duplicate/.test(inserted.error.message)) {
        const again = await rowFor(printing.sourceId);
        if (again) {
          saved.push(await followMerge(again));
          continue;
        }
      }
      throw new Error(inserted.error.message);
    }
    if (inserted.data) saved.push(inserted.data);
  }
  if (!saved.length) throw new Error("That card could not be imported.");
  return saved;
}
