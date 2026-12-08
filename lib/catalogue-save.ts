import { catalogueSlug, identityKey } from "@/lib/catalogue";
import { supabaseAdmin } from "@/lib/supabase";
import { tcgdexCode, type TcgdexCode } from "@/lib/tcgdex-languages";
import { catalogueCardFields, isPocketSet, releaseDay, tcgdexJson, type TcgdexCard, type TcgdexSet } from "@/lib/tcgdex";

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

type FullCard = TcgdexCard & { set?: { id?: string; name?: string; releaseDate?: string; serie?: { id?: string } } };

const inflight = new Map<string, Promise<SavedCard[]>>();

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

export async function importTcgdexCard(cardId: string, language?: string | null) {
  const key = cardId.trim();
  const code = tcgdexCode(language, true);
  if (!code) throw new Error("That language is not in the catalogue.");
  if (!/^[A-Za-z0-9][A-Za-z0-9.!-]{0,40}$/.test(key)) throw new Error("That card could not be imported.");
  const flight = `${code}:${key}`;
  const running = inflight.get(flight);
  if (running) return running;
  const job = writeCard(key, code).finally(() => inflight.delete(flight));
  inflight.set(flight, job);
  return job;
}

async function writeCard(cardId: string, code: TcgdexCode): Promise<SavedCard[]> {
  const languageColumn = await supabaseAdmin().from("catalogue_cards").select("language").limit(1);
  if (languageColumn.error && /language/.test(languageColumn.error.message)) {
    throw new Error("Apply the catalogue language migration before importing cards.");
  }
  const card = await tcgdexJson<FullCard>(`/cards/${encodeURIComponent(cardId)}`, code);
  if (card.id !== cardId) throw new Error("That card could not be imported.");
  const setCode = card.set?.id || "";
  if (!setCode || isPocketSet({ id: setCode, serie: card.set?.serie })) throw new Error("Pokémon TCG Pocket cards are not part of this catalogue.");
  let release = releaseDay(card.set?.releaseDate);
  let setName = card.set?.name || setCode;
  if (!release) {
    const detail = await tcgdexJson<TcgdexSet>(`/sets/${encodeURIComponent(setCode)}`, code).catch(() => null);
    if (detail) {
      release = releaseDay(detail.releaseDate);
      setName = detail.name || setName;
      if (isPocketSet(detail)) throw new Error("Pokémon TCG Pocket cards are not part of this catalogue.");
    }
  }
  const saved: SavedCard[] = [];
  for (const printing of catalogueCardFields(card, { id: setCode, name: setName, releaseDate: release }, code)) {
    const current = await rowFor(printing.source_id);
    if (current) {
      const followed = await followMerge(current);
      if (!current.merged_into && !current.edited_at && current.retired_at) {
        await supabaseAdmin().from("catalogue_cards").update({ retired_at: null }).eq("id", current.id);
      }
      saved.push(followed);
      continue;
    }
    const fields = {
      game: printing.game,
      name: printing.name,
      set_name: printing.set_name,
      set_code: printing.set_code,
      card_number: printing.card_number,
      rarity: printing.rarity,
      finish: printing.finish,
      edition: printing.edition,
      product_type: printing.product_type,
      language: printing.language,
      image_url: printing.image_url,
      release_date: printing.release_date,
      source: printing.source,
      source_id: printing.source_id,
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
        const again = await rowFor(printing.source_id);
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
