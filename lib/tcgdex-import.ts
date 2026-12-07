import { catalogueSlug, identityKey } from "@/lib/catalogue";
import { supabaseAdmin } from "@/lib/supabase";
import { cardPrintings, isPocketSet, tcgdexImage, tcgdexJson, type TcgdexCard, type TcgdexSet, type TcgdexSetBrief } from "@/lib/tcgdex";

type SetRow = {
  id: string;
  name: string;
  card_count: number;
  next_index: number;
  skipped: boolean;
  synced_at: string | null;
};

export type TcgdexBatch = {
  ready: boolean;
  done: boolean;
  imported: number;
  saved: number;
  setsDone: number;
  setsTotal: number;
  error?: string;
};

function releaseDate(value: string | undefined) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function missingTable(message: string) {
  return /catalogue_sets|catalogue_sync|source_id|relation|column/.test(message);
}

async function remember(error: string | null) {
  await supabaseAdmin().from("catalogue_sync").upsert({
    id: 1,
    last_run: new Date().toISOString(),
    last_error: error
  });
}

async function refreshSetList(known: Map<string, SetRow>) {
  const listed = await tcgdexJson<TcgdexSetBrief[]>("/sets");
  const db = supabaseAdmin();
  const fresh: { id: string; name: string; card_count: number }[] = [];
  for (const set of listed) {
    const count = set.cardCount?.total ?? 0;
    const row = known.get(set.id);
    if (!row) {
      fresh.push({ id: set.id, name: set.name, card_count: count });
      continue;
    }
    if (!row.skipped && row.synced_at && count !== row.card_count) {
      await db.from("catalogue_sets").update({ synced_at: null, next_index: 0, card_count: count, name: set.name }).eq("id", set.id);
      row.synced_at = null;
      row.next_index = 0;
      row.card_count = count;
    }
  }
  for (let index = 0; index < fresh.length; index += 100) {
    const slice = fresh.slice(index, index + 100);
    const inserted = await db.from("catalogue_sets").insert(slice);
    if (inserted.error) throw new Error(inserted.error.message);
  }
}

async function saveCards(set: TcgdexSet, cards: TcgdexCard[], release: string | null) {
  const db = supabaseAdmin();
  let saved = 0;
  for (const card of cards) {
    const number = String(card.localId ?? "").trim();
    const name = card.name?.trim();
    if (!number || !name) continue;
    for (const printing of cardPrintings(card)) {
      const fields = {
        game: "Pokémon",
        name,
        set_name: set.name,
        set_code: set.id,
        card_number: number,
        rarity: card.rarity?.trim() || null,
        finish: printing.finish,
        edition: printing.edition,
        product_type: "single" as const,
        language: "English",
        image_url: tcgdexImage(card.image, "low"),
        release_date: release,
        source: "tcgdex",
        source_id: printing.sourceId,
        retired_at: null
      };
      const key = identityKey(fields);
      const existing = await db.from("catalogue_cards").select("id,slug,edited_at,merged_into").eq("source_id", printing.sourceId).maybeSingle();
      const existingRow = existing.error && /edited_at|merged_into/.test(existing.error.message)
        ? await db.from("catalogue_cards").select("id,slug").eq("source_id", printing.sourceId).maybeSingle()
        : existing;
      if (existingRow.error) throw new Error(existingRow.error.message);
      if (existingRow.data && "merged_into" in existingRow.data && existingRow.data.merged_into) continue;
      if (existingRow.data && "edited_at" in existingRow.data && existingRow.data.edited_at) continue;
      if (existingRow.data) {
        const updated = await db.from("catalogue_cards").update({ ...fields, identity_key: key }).eq("id", existingRow.data.id);
        if (updated.error) throw new Error(updated.error.message);
        saved += 1;
        continue;
      }
      const clash = await db.from("catalogue_cards").select("id").eq("identity_key", key).maybeSingle();
      if (clash.error) throw new Error(clash.error.message);
      if (clash.data) continue;
      let slug = catalogueSlug(fields);
      const taken = await db.from("catalogue_cards").select("id").eq("slug", slug).maybeSingle();
      if (taken.data) slug = `${slug}-${printing.variant}`.slice(0, 160);
      const inserted = await db.from("catalogue_cards").insert({ ...fields, slug, identity_key: key });
      if (inserted.error) throw new Error(inserted.error.message);
      saved += 1;
    }
  }
  return saved;
}

async function retireMissing(set: TcgdexSet) {
  const db = supabaseAdmin();
  const live = new Set((set.cards ?? []).map((card) => card.id));
  const stored = await db.from("catalogue_cards").select("id,source_id").eq("source", "tcgdex").eq("set_code", set.id).is("retired_at", null);
  if (stored.error) throw new Error(stored.error.message);
  for (const row of stored.data ?? []) {
    const body = String(row.source_id ?? "").slice("tcgdex:en:".length);
    const cardId = body.slice(0, body.lastIndexOf(":"));
    if (!cardId || live.has(cardId)) continue;
    const retired = await db.from("catalogue_cards").update({ retired_at: new Date().toISOString() }).eq("id", row.id);
    if (retired.error) throw new Error(retired.error.message);
  }
}

async function counts() {
  const db = supabaseAdmin();
  const total = await db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("skipped", false);
  const done = await db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("skipped", false).not("synced_at", "is", null);
  return { setsTotal: total.count ?? 0, setsDone: done.count ?? 0 };
}

export async function importTcgdexBatch(budgetMs = 25000): Promise<TcgdexBatch> {
  const started = Date.now();
  const db = supabaseAdmin();
  const languageColumn = await db.from("catalogue_cards").select("language").limit(1);
  if (languageColumn.error && /language/.test(languageColumn.error.message)) {
    return { ready: false, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: "Apply the catalogue language migration before importing cards." };
  }
  const loaded = await db.from("catalogue_sets").select("id,name,card_count,next_index,skipped,synced_at");
  if (loaded.error) {
    if (missingTable(loaded.error.message)) return { ready: false, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0 };
    throw new Error(loaded.error.message);
  }

  let imported = 0;
  let saved = 0;
  try {
    const known = new Map((loaded.data as SetRow[]).map((row) => [row.id, row]));
    await refreshSetList(known);

    while (Date.now() - started < budgetMs) {
      const next = await db.from("catalogue_sets").select("id,name,card_count,next_index,skipped,synced_at").eq("skipped", false).is("synced_at", null).order("id").limit(1).maybeSingle();
      if (next.error) throw new Error(next.error.message);
      if (!next.data) break;

      const detail = await tcgdexJson<TcgdexSet>(`/sets/${encodeURIComponent(next.data.id)}`);
      const released = releaseDate(detail.releaseDate);
      if (isPocketSet(detail)) {
        await db.from("catalogue_sets").update({ skipped: true, serie: detail.serie?.id ?? "", name: detail.name, synced_at: new Date().toISOString() }).eq("id", detail.id);
        continue;
      }

      const cards = detail.cards ?? [];
      let index = next.data.next_index ?? 0;
      if (index > cards.length) index = 0;
      while (index < cards.length && Date.now() - started < budgetMs) {
        const slice = cards.slice(index, index + 8);
        const settled = await Promise.allSettled(slice.map((card) => tcgdexJson<TcgdexCard>(`/cards/${encodeURIComponent(card.id)}`)));
        const failed = settled.findIndex((item) => item.status === "rejected");
        const ready = (failed === -1 ? settled : settled.slice(0, failed)).flatMap((item) => item.status === "fulfilled" ? [item.value] : []);
        if (ready.length) saved += await saveCards(detail, ready, released);
        index += ready.length;
        imported += ready.length;
        const progress = await db.from("catalogue_sets").update({
          next_index: index,
          name: detail.name,
          serie: detail.serie?.id ?? "",
          release_date: released
        }).eq("id", detail.id);
        if (progress.error) throw new Error(progress.error.message);
        if (failed !== -1) {
          const reason = settled[failed].status === "rejected" ? settled[failed].reason : "TCGdex could not be reached.";
          const message = reason instanceof Error ? reason.message : "TCGdex could not be reached.";
          await remember(message);
          const tally = await counts();
          return { ready: true, done: false, imported, saved, ...tally, error: message };
        }
      }

      if (index >= cards.length) {
        await retireMissing(detail);
        const finished = await db.from("catalogue_sets").update({
          next_index: cards.length,
          card_count: cards.length,
          name: detail.name,
          serie: detail.serie?.id ?? "",
          release_date: released,
          synced_at: new Date().toISOString()
        }).eq("id", detail.id);
        if (finished.error) throw new Error(finished.error.message);
      }
    }

    await remember(null);
    const tally = await counts();
    const remaining = await db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("skipped", false).is("synced_at", null);
    return { ready: true, done: (remaining.count ?? 0) === 0, imported, saved, ...tally };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The Pokémon catalogue could not be imported.";
    if (!missingTable(message)) await remember(message);
    const tally = await counts().catch(() => ({ setsDone: 0, setsTotal: 0 }));
    return { ready: !missingTable(message), done: false, imported, saved, ...tally, error: message };
  }
}
