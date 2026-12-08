import { randomUUID } from "crypto";
import { catalogueSlug, identityKey } from "@/lib/catalogue";
import { catalogueBytesForPrintings, catalogueHasRoom, cataloguePrintingCeiling } from "@/lib/catalogue-capacity";
import { canRetireMissingCards, importLockIsStale, importStillHoldsLock } from "@/lib/catalogue-sync";
import { supabaseAdmin } from "@/lib/supabase";
import { catalogueCardFields, isPocketSet, releaseDay, sourceCardId, tcgdexJson, type TcgdexCard, type TcgdexSet, type TcgdexSetBrief } from "@/lib/tcgdex";
import { TCGDEX_LANGUAGES, tcgdexLanguage, type TcgdexCode } from "@/lib/tcgdex-languages";

type SetRow = {
  id: string;
  language: string;
  name: string;
  card_count: number;
  next_index: number;
  skipped: boolean;
  selected: boolean;
  synced_at: string | null;
};

type LanguageRow = {
  code: string;
  paused: boolean;
  selected: boolean;
  available_sets: number;
  available_cards: number;
  last_success: string | null;
  last_error: string | null;
};

export type TcgdexBatch = {
  ready: boolean;
  done: boolean;
  imported: number;
  saved: number;
  setsDone: number;
  setsTotal: number;
  language?: string;
  error?: string;
};

function missingTable(message: string) {
  return /catalogue_sets|catalogue_sync|catalogue_import_languages|source_id|relation|column|language/.test(message);
}

function isCode(value: string): value is TcgdexCode {
  return TCGDEX_LANGUAGES.some((item) => item.code === value);
}

async function remember(code: string | null, error: string | null) {
  const db = supabaseAdmin();
  await db.from("catalogue_sync").upsert({ id: 1, last_run: new Date().toISOString(), last_error: error });
  if (!code) return;
  const patch: { last_error: string | null; last_success?: string } = { last_error: error };
  if (!error) patch.last_success = new Date().toISOString();
  await db.from("catalogue_import_languages").update(patch).eq("code", code);
}

async function acquireLock() {
  const db = supabaseAdmin();
  const token = randomUUID();
  const current = await db.from("catalogue_sync").select("lock_token,locked_at,paused").eq("id", 1).maybeSingle();
  if (current.error) throw new Error(current.error.message);
  if (!current.data) {
    const created = await db.from("catalogue_sync").insert({ id: 1 });
    if (created.error && !/duplicate/.test(created.error.message)) throw new Error(created.error.message);
  }
  if (current.data?.paused) return { token: "", paused: true, busy: false };
  const held = Boolean(current.data?.lock_token) && !importLockIsStale(current.data?.locked_at);
  if (held) return { token: "", paused: false, busy: true };
  let claim = db.from("catalogue_sync").update({ lock_token: token, locked_at: new Date().toISOString() }).eq("id", 1);
  claim = current.data?.lock_token
    ? claim.eq("lock_token", current.data.lock_token)
    : claim.is("lock_token", null);
  const saved = await claim.select("lock_token").maybeSingle();
  if (saved.error) throw new Error(saved.error.message);
  if (saved.data?.lock_token !== token) return { token: "", paused: false, busy: true };
  return { token, paused: false, busy: false };
}

async function releaseLock(token: string) {
  if (!token) return;
  await supabaseAdmin().from("catalogue_sync").update({ lock_token: null, locked_at: null }).eq("id", 1).eq("lock_token", token);
}

/** Renews the lock only when this worker still owns it. A stolen token writes nothing. */
async function holdLock(token: string) {
  const saved = await supabaseAdmin().from("catalogue_sync").update({ locked_at: new Date().toISOString() }).eq("id", 1).eq("lock_token", token).select("lock_token").maybeSingle();
  if (saved.error) throw new Error(saved.error.message);
  if (!importStillHoldsLock(saved.data?.lock_token, token)) {
    throw new Error("This import lost the lock, so it stopped without changing cards.");
  }
}

async function databaseBytes() {
  const read = await supabaseAdmin().rpc("catalogue_database_bytes");
  if (read.error) throw new Error("Catalogue import stopped because the database size could not be read.");
  const bytes = Number(read.data);
  if (!Number.isFinite(bytes) || bytes < 0) throw new Error("Catalogue import stopped because the database size could not be read.");
  return bytes;
}

async function refreshLanguage(code: TcgdexCode) {
  const listed = await tcgdexJson<TcgdexSetBrief[]>("/sets", code);
  const db = supabaseAdmin();
  const known = await db.from("catalogue_sets").select("id,language,name,card_count,next_index,skipped,selected,synced_at").eq("language", code);
  if (known.error) throw new Error(known.error.message);
  const rows = new Map((known.data as SetRow[] | null ?? []).map((row) => [row.id, row]));
  const fresh: { id: string; language: string; name: string; card_count: number; selected: boolean }[] = [];
  let availableCards = 0;
  for (const set of listed) {
    const count = set.cardCount?.total ?? set.cardCount?.official ?? 0;
    availableCards += count;
    const row = rows.get(set.id);
    if (!row) {
      fresh.push({ id: set.id, language: code, name: set.name, card_count: count, selected: false });
      continue;
    }
    if (!row.skipped && row.synced_at && count !== row.card_count) {
      await db.from("catalogue_sets").update({ synced_at: null, next_index: 0, card_count: count, name: set.name }).eq("language", code).eq("id", set.id);
    } else if (count !== row.card_count || row.name !== set.name) {
      await db.from("catalogue_sets").update({ card_count: count, name: set.name }).eq("language", code).eq("id", set.id);
    }
  }
  for (let index = 0; index < fresh.length; index += 100) {
    const inserted = await db.from("catalogue_sets").insert(fresh.slice(index, index + 100));
    if (inserted.error) throw new Error(inserted.error.message);
  }
  const saved = await db.from("catalogue_import_languages").update({
    available_sets: listed.length,
    available_cards: availableCards
  }).eq("code", code);
  if (saved.error) throw new Error(saved.error.message);
  return { sets: listed.length, cards: availableCards };
}

async function saveCards(set: TcgdexSet, cards: TcgdexCard[], release: string | null, code: TcgdexCode, token: string) {
  const db = supabaseAdmin();
  const fields = cards.flatMap((card) => catalogueCardFields(card, { id: set.id, name: set.name, releaseDate: release }, code));
  await holdLock(token);
  const used = await db.from("catalogue_cards").select("id", { count: "exact", head: true }).eq("source", "tcgdex").is("retired_at", null);
  if (used.error) throw new Error(used.error.message);
  const size = await databaseBytes();
  if (!catalogueHasRoom(used.count ?? 0, fields.length, size)) {
    throw new Error(`Catalogue import stopped. ${cataloguePrintingCeiling().toLocaleString("en-GB")} printings is the ceiling that leaves room for listings, orders and security records.`);
  }
  let saved = 0;
  for (const printing of fields) {
    const key = identityKey(printing);
    const existing = await db.from("catalogue_cards").select("id,slug,edited_at,merged_into").eq("source_id", printing.source_id).maybeSingle();
    const existingRow = existing.error && /edited_at|merged_into/.test(existing.error.message)
      ? await db.from("catalogue_cards").select("id,slug").eq("source_id", printing.source_id).maybeSingle()
      : existing;
    if (existingRow.error) throw new Error(existingRow.error.message);
    if (existingRow.data && "merged_into" in existingRow.data && existingRow.data.merged_into) continue;
    if (existingRow.data && "edited_at" in existingRow.data && existingRow.data.edited_at) continue;
    if (existingRow.data) {
      await holdLock(token);
      const updated = await db.from("catalogue_cards").update({
        name: printing.name,
        set_name: printing.set_name,
        rarity: printing.rarity,
        finish: printing.finish,
        edition: printing.edition,
        language: printing.language,
        image_url: printing.image_url,
        release_date: printing.release_date,
        identity_key: key,
        retired_at: null
      }).eq("id", existingRow.data.id);
      if (updated.error) throw new Error(updated.error.message);
      saved += 1;
      continue;
    }
    const clash = await db.from("catalogue_cards").select("id").eq("identity_key", key).maybeSingle();
    if (clash.error) throw new Error(clash.error.message);
    if (clash.data) continue;
    await holdLock(token);
    const room = await db.from("catalogue_cards").select("id", { count: "exact", head: true }).eq("source", "tcgdex").is("retired_at", null);
    if (room.error) throw new Error(room.error.message);
    if (!catalogueHasRoom(room.count ?? 0, 1, await databaseBytes())) {
      throw new Error(`Catalogue import stopped. ${cataloguePrintingCeiling().toLocaleString("en-GB")} printings is the ceiling that leaves room for listings, orders and security records.`);
    }
    let slug = catalogueSlug(printing);
    const taken = await db.from("catalogue_cards").select("id").eq("slug", slug).maybeSingle();
    if (taken.data) slug = `${slug}-${printing.variant}`.slice(0, 160);
    const inserted = await db.from("catalogue_cards").insert({ ...printing, slug, identity_key: key, retired_at: null });
    if (inserted.error) {
      if (/source_id|identity_key|duplicate/.test(inserted.error.message)) continue;
      throw new Error(inserted.error.message);
    }
    saved += 1;
  }
  return saved;
}

async function retireMissing(set: TcgdexSet, code: TcgdexCode, fetchesFailed: boolean, token: string) {
  if (!canRetireMissingCards(set, fetchesFailed)) return;
  await holdLock(token);
  const db = supabaseAdmin();
  const live = new Set((set.cards ?? []).map((card) => card.id));
  const stored = await db.from("catalogue_cards").select("id,source_id").eq("source", "tcgdex").eq("set_code", set.id).eq("language", tcgdexLanguage(code)).is("retired_at", null);
  if (stored.error) throw new Error(stored.error.message);
  for (const row of stored.data ?? []) {
    const sourceId = String(row.source_id ?? "");
    if (!sourceId.startsWith(`tcgdex:${code}:`)) continue;
    const cardId = sourceCardId(sourceId);
    if (!cardId || live.has(cardId)) continue;
    await holdLock(token);
    const retired = await db.from("catalogue_cards").update({ retired_at: new Date().toISOString() }).eq("id", row.id);
    if (retired.error) throw new Error(retired.error.message);
  }
}

async function counts(code?: string) {
  const db = supabaseAdmin();
  let total = db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("skipped", false).eq("selected", true);
  let done = db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("skipped", false).eq("selected", true).not("synced_at", "is", null);
  if (code) {
    total = total.eq("language", code);
    done = done.eq("language", code);
  }
  const [all, finished] = await Promise.all([total, done]);
  return { setsTotal: all.count ?? 0, setsDone: finished.count ?? 0 };
}

export async function refreshCatalogueLanguages(codes: TcgdexCode[]) {
  const results = [];
  for (const code of codes) results.push({ code, ...(await refreshLanguage(code)) });
  return results;
}

export async function setCatalogueSelection(input: { languages: TcgdexCode[]; sets?: { code: TcgdexCode; ids: string[] } | null; paused?: boolean }) {
  const db = supabaseAdmin();
  const chosen = new Set(input.languages);
  for (const item of TCGDEX_LANGUAGES) {
    const selected = chosen.has(item.code);
    const saved = await db.from("catalogue_import_languages").update({
      selected,
      paused: input.paused === true ? true : selected ? false : true
    }).eq("code", item.code);
    if (saved.error) throw new Error(saved.error.message);
  }
  if (input.sets) {
    const ids = new Set(input.sets.ids);
    const rows = await db.from("catalogue_sets").select("id").eq("language", input.sets.code);
    if (rows.error) throw new Error(rows.error.message);
    for (const row of rows.data ?? []) {
      const saved = await db.from("catalogue_sets").update({ selected: ids.has(row.id) }).eq("language", input.sets.code).eq("id", row.id);
      if (saved.error) throw new Error(saved.error.message);
    }
  }
}

export async function pauseCatalogue(code?: TcgdexCode) {
  const db = supabaseAdmin();
  if (!code) {
    const saved = await db.from("catalogue_sync").update({ paused: true }).eq("id", 1);
    if (saved.error) throw new Error(saved.error.message);
    return;
  }
  const saved = await db.from("catalogue_import_languages").update({ paused: true }).eq("code", code);
  if (saved.error) throw new Error(saved.error.message);
}

export async function resumeCatalogue(code: TcgdexCode) {
  const db = supabaseAdmin();
  await db.from("catalogue_sync").update({ paused: false }).eq("id", 1);
  const saved = await db.from("catalogue_import_languages").update({ paused: false, selected: true }).eq("code", code);
  if (saved.error) throw new Error(saved.error.message);
}

export async function catalogueImportStatus() {
  const db = supabaseAdmin();
  const sync = await db.from("catalogue_sync").select("last_run,last_error,paused,lock_token,locked_at").eq("id", 1).maybeSingle();
  if (sync.error) {
    if (missingTable(sync.error.message)) return { ready: false as const };
    throw new Error(sync.error.message);
  }
  const languages = await db.from("catalogue_import_languages").select("code,paused,selected,available_sets,available_cards,last_success,last_error").order("code");
  if (languages.error) {
    if (missingTable(languages.error.message)) return { ready: false as const };
    throw new Error(languages.error.message);
  }
  const imported = new Map<string, number>();
  for (const item of TCGDEX_LANGUAGES) {
    const cards = await db.from("catalogue_cards").select("id", { count: "exact", head: true }).eq("source", "tcgdex").eq("language", item.language).is("retired_at", null);
    imported.set(item.language, cards.count ?? 0);
  }
  const sets = await db.from("catalogue_sets").select("language,selected,skipped,synced_at");
  const progress = new Map<string, { total: number; done: number }>();
  for (const row of sets.data ?? []) {
    if (row.skipped || !row.selected) continue;
    const bucket = progress.get(row.language) ?? { total: 0, done: 0 };
    bucket.total += 1;
    if (row.synced_at) bucket.done += 1;
    progress.set(row.language, bucket);
  }
  return {
    ready: true as const,
    lastRun: sync.data?.last_run ?? null,
    lastError: sync.data?.last_error ?? null,
    paused: Boolean(sync.data?.paused),
    busy: Boolean(sync.data?.lock_token) && !importLockIsStale(sync.data?.locked_at),
    ceiling: cataloguePrintingCeiling(),
    languages: ((languages.data ?? []) as LanguageRow[]).map((row) => ({
      code: row.code,
      language: tcgdexLanguage(row.code) ?? row.code,
      paused: row.paused,
      selected: row.selected,
      availableSets: row.available_sets,
      availableCards: row.available_cards,
      importedCards: imported.get(tcgdexLanguage(row.code) ?? "") ?? 0,
      setsDone: progress.get(row.code)?.done ?? 0,
      setsTotal: progress.get(row.code)?.total ?? 0,
      lastSuccess: row.last_success,
      lastError: row.last_error
    }))
  };
}

export async function catalogueSets(code: TcgdexCode) {
  const rows = await supabaseAdmin().from("catalogue_sets").select("id,name,card_count,next_index,selected,skipped,synced_at").eq("language", code).order("name");
  if (rows.error) throw new Error(rows.error.message);
  return rows.data ?? [];
}

export async function importTcgdexBatch(budgetMs = 25000): Promise<TcgdexBatch> {
  const started = Date.now();
  const db = supabaseAdmin();
  const languageColumn = await db.from("catalogue_cards").select("language").limit(1);
  if (languageColumn.error && /language/.test(languageColumn.error.message) && !/catalogue_import_languages/.test(languageColumn.error.message)) {
    return { ready: false, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: "Apply the catalogue language migration before importing cards." };
  }
  let lock = { token: "", paused: false, busy: false };
  try {
    lock = await acquireLock();
  } catch (error) {
    const message = error instanceof Error ? error.message : "The catalogue import could not start.";
    if (missingTable(message)) return { ready: false, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: "Apply the language-aware set migration before importing cards." };
    throw error;
  }
  if (lock.paused) return { ready: true, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: "Catalogue import is paused." };
  if (lock.busy) return { ready: true, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: "Another catalogue import is already running." };

  let imported = 0;
  let saved = 0;
  let active = "";
  try {
    const languages = await db.from("catalogue_import_languages").select("code,paused,selected").eq("selected", true).eq("paused", false).order("code");
    if (languages.error) throw new Error(languages.error.message);
    const queue = ((languages.data ?? []) as { code: string }[]).map((row) => row.code).filter(isCode);
    if (!queue.length) {
      await releaseLock(lock.token);
      return { ready: true, done: true, imported: 0, saved: 0, setsDone: 0, setsTotal: 0 };
    }

    while (Date.now() - started < budgetMs) {
      let next: SetRow | null = null;
      for (const code of queue) {
        const row = await db.from("catalogue_sets").select("id,language,name,card_count,next_index,skipped,selected,synced_at").eq("language", code).eq("selected", true).eq("skipped", false).is("synced_at", null).order("id").limit(1).maybeSingle();
        if (row.error) throw new Error(row.error.message);
        if (row.data) {
          next = row.data as SetRow;
          break;
        }
      }
      if (!next || !isCode(next.language)) break;
      active = next.language;
      const detail = await tcgdexJson<TcgdexSet>(`/sets/${encodeURIComponent(next.id)}`, next.language);
      const released = releaseDay(detail.releaseDate);
      if (!Array.isArray(detail.cards)) throw new Error(`${next.language} ${next.id} did not return its card list, so no cards were retired.`);
      if (isPocketSet(detail)) {
        await holdLock(lock.token);
        await db.from("catalogue_sets").update({ skipped: true, serie: detail.serie?.id ?? "", name: detail.name, synced_at: new Date().toISOString() }).eq("language", next.language).eq("id", detail.id);
        continue;
      }
      const cards = detail.cards;
      let index = next.next_index ?? 0;
      if (index > cards.length) index = 0;
      let fetchesFailed = false;
      while (index < cards.length && Date.now() - started < budgetMs) {
        const slice = cards.slice(index, index + 8);
        const settled = await Promise.allSettled(slice.map((card) => tcgdexJson<TcgdexCard>(`/cards/${encodeURIComponent(card.id)}`, next!.language as TcgdexCode)));
        const failed = settled.findIndex((item) => item.status === "rejected");
        const ready = (failed === -1 ? settled : settled.slice(0, failed)).flatMap((item) => item.status === "fulfilled" ? [item.value] : []);
        if (ready.length) saved += await saveCards(detail, ready, released, next.language, lock.token);
        index += ready.length;
        imported += ready.length;
        await holdLock(lock.token);
        const progress = await db.from("catalogue_sets").update({
          next_index: index,
          name: detail.name,
          serie: detail.serie?.id ?? "",
          release_date: released
        }).eq("language", next.language).eq("id", detail.id);
        if (progress.error) throw new Error(progress.error.message);
        if (failed !== -1) {
          fetchesFailed = true;
          const reason = settled[failed].status === "rejected" ? settled[failed].reason : "TCGdex could not be reached.";
          const message = reason instanceof Error ? reason.message : "TCGdex could not be reached.";
          await remember(next.language, message);
          const tally = await counts(next.language);
          await releaseLock(lock.token);
          return { ready: true, done: false, imported, saved, ...tally, language: next.language, error: message };
        }
      }
      if (index >= cards.length) {
        if (!canRetireMissingCards(detail, fetchesFailed)) {
          const message = `${next.language} ${next.id} returned an incomplete card list, so existing cards were left in place.`;
          await remember(next.language, message);
          const tally = await counts(next.language);
          await releaseLock(lock.token);
          return { ready: true, done: false, imported, saved, ...tally, language: next.language, error: message };
        }
        await retireMissing(detail, next.language, fetchesFailed, lock.token);
        await holdLock(lock.token);
        const finished = await db.from("catalogue_sets").update({
          next_index: cards.length,
          card_count: cards.length,
          name: detail.name,
          serie: detail.serie?.id ?? "",
          release_date: released,
          synced_at: new Date().toISOString()
        }).eq("language", next.language).eq("id", detail.id);
        if (finished.error) throw new Error(finished.error.message);
        await remember(next.language, null);
      }
    }

    await remember(active || null, null);
    const tally = await counts();
    const remaining = await db.from("catalogue_sets").select("id", { count: "exact", head: true }).in("language", queue).eq("selected", true).eq("skipped", false).is("synced_at", null);
    await releaseLock(lock.token);
    return { ready: true, done: (remaining.count ?? 0) === 0, imported, saved, ...tally, language: active || undefined };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The Pokémon catalogue could not be imported.";
    const lost = message.includes("lost the lock");
    if (!lost && !missingTable(message)) await remember(active || null, message);
    if (!lost) await releaseLock(lock.token);
    const tally = await counts().catch(() => ({ setsDone: 0, setsTotal: 0 }));
    return { ready: !missingTable(message), done: false, imported, saved, ...tally, language: active || undefined, error: message };
  }
}

export function catalogueRoomLabel() {
  return `${cataloguePrintingCeiling().toLocaleString("en-GB")} printings, about ${Math.round(catalogueBytesForPrintings(cataloguePrintingCeiling()) / (1024 * 1024))} MB, inside the planning budget.`;
}
