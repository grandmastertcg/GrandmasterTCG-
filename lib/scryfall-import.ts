import { catalogueSlug, identityKey } from "@/lib/catalogue";
import { catalogueHasRoom, cataloguePrintingCeiling } from "@/lib/catalogue-capacity";
import { acquireCatalogueLock, catalogueDatabaseBytes, holdCatalogueLock, releaseCatalogueLock } from "@/lib/catalogue-lock";
import { importLockIsStale } from "@/lib/catalogue-sync";
import { supabaseAdmin } from "@/lib/supabase";
import { SCRYFALL_CATALOGUE_USE_PERMITTED, SCRYFALL_USE_REFUSED, scryfallCode, scryfallFields, scryfallLanguage, scryfallPageIsComplete, type ScryfallCard } from "@/lib/scryfall";
import { scryfallJson } from "@/lib/catalogue-providers/scryfall";

const PROVIDER = "scryfall";
const GAME = "Magic: The Gathering";

export const SCRYFALL_LANGUAGES = [
  { code: "en", language: "English" },
  { code: "ja", language: "Japanese" },
  { code: "zht", language: "Traditional Chinese" },
  { code: "zhs", language: "Simplified Chinese" },
  { code: "ko", language: "Korean" },
  { code: "fr", language: "French" },
  { code: "de", language: "German" },
  { code: "es", language: "Spanish" },
  { code: "it", language: "Italian" },
  { code: "pt", language: "Portuguese" }
] as const;

export type ScryfallCode = (typeof SCRYFALL_LANGUAGES)[number]["code"];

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

export type ScryfallBatch = {
  ready: boolean;
  done: boolean;
  imported: number;
  saved: number;
  setsDone: number;
  setsTotal: number;
  language?: string;
  error?: string;
};

type ScryfallSet = {
  code?: string;
  name?: string;
  card_count?: number;
  digital?: boolean;
  set_type?: string;
};

function isCode(value: string): value is ScryfallCode {
  return SCRYFALL_LANGUAGES.some((item) => item.code === value);
}

function missingColumn(message: string) {
  return /catalogue_sets|catalogue_sync|catalogue_import_languages|column|provider|game/.test(message);
}

function scopedSets() {
  return supabaseAdmin().from("catalogue_sets").select("id,language,name,card_count,next_index,skipped,selected,synced_at").eq("provider", PROVIDER).eq("game", GAME);
}

function scopedLanguages() {
  return supabaseAdmin().from("catalogue_import_languages").select("code,paused,selected,available_sets,available_cards,last_success,last_error").eq("provider", PROVIDER).eq("game", GAME);
}

async function remember(code: string | null, error: string | null) {
  const db = supabaseAdmin();
  await db.from("catalogue_sync").upsert({ id: 1, last_run: new Date().toISOString(), last_error: error });
  if (!code) return;
  const patch: { last_error: string | null; last_success?: string } = { last_error: error };
  if (!error) patch.last_success = new Date().toISOString();
  await db.from("catalogue_import_languages").update(patch).eq("provider", PROVIDER).eq("game", GAME).eq("code", code);
}

async function catalogueCount() {
  const used = await supabaseAdmin().from("catalogue_cards").select("id", { count: "exact", head: true }).is("retired_at", null);
  if (used.error) throw new Error(used.error.message);
  return used.count ?? 0;
}

async function savePrinting(card: ScryfallCard, token: string) {
  const fields = scryfallFields(card);
  if (!fields.length) return 0;
  const db = supabaseAdmin();
  let saved = 0;
  for (const printing of fields) {
    const key = identityKey(printing);
    const existing = await db.from("catalogue_cards").select("id,edited_at,merged_into").eq("source_id", printing.source_id).maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data?.merged_into || existing.data?.edited_at) continue;
    if (existing.data) {
      await holdCatalogueLock(token);
      const updated = await db.from("catalogue_cards").update({
        name: printing.name,
        set_name: printing.set_name,
        rarity: printing.rarity,
        finish: printing.finish,
        edition: printing.edition,
        language: printing.language,
        image_url: null,
        release_date: printing.release_date,
        identity_key: key,
        retired_at: null
      }).eq("id", existing.data.id);
      if (updated.error) throw new Error(updated.error.message);
      saved += 1;
      continue;
    }
    const clash = await db.from("catalogue_cards").select("id").eq("identity_key", key).maybeSingle();
    if (clash.error) throw new Error(clash.error.message);
    if (clash.data) continue;
    await holdCatalogueLock(token);
    if (!catalogueHasRoom(await catalogueCount(), 1, await catalogueDatabaseBytes())) {
      throw new Error(`Catalogue import stopped. ${cataloguePrintingCeiling().toLocaleString("en-GB")} printings is the shared ceiling for every game.`);
    }
    let slug = catalogueSlug(printing);
    const taken = await db.from("catalogue_cards").select("id").eq("slug", slug).maybeSingle();
    if (taken.data) slug = `${slug}-${printing.variant}`.slice(0, 160);
    const inserted = await db.from("catalogue_cards").insert({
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
      image_url: null,
      release_date: printing.release_date,
      source: printing.source,
      source_id: printing.source_id,
      slug,
      identity_key: key,
      retired_at: null
    });
    if (inserted.error) {
      if (/source_id|identity_key|duplicate/.test(inserted.error.message)) continue;
      throw new Error(inserted.error.message);
    }
    saved += 1;
  }
  return saved;
}

export async function importScryfallCard(cardId: string, language?: string | null) {
  if (!SCRYFALL_CATALOGUE_USE_PERMITTED) throw new Error(SCRYFALL_USE_REFUSED);
  const key = cardId.trim().toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)) {
    throw new Error("That card could not be imported.");
  }
  const card = await scryfallJson<ScryfallCard>(`/cards/${key}`);
  if (card.id?.toLowerCase() !== key) throw new Error("That card could not be imported.");
  const requested = scryfallCode(language, true);
  const fields = scryfallFields(card).filter((printing) => scryfallCode(printing.language) === requested);
  if (!requested || !fields.length) throw new Error("That language is not in the catalogue.");
  const db = supabaseAdmin();
  const saved = [];
  for (const printing of fields) {
    const existing = await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,image_url,source_id").eq("source_id", printing.source_id).maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data) {
      saved.push(existing.data);
      continue;
    }
    const identity = identityKey(printing);
    const clash = await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,image_url,source_id").eq("identity_key", identity).maybeSingle();
    if (clash.error) throw new Error(clash.error.message);
    if (clash.data) {
      saved.push(clash.data);
      continue;
    }
    if (!catalogueHasRoom(await catalogueCount(), 1, await catalogueDatabaseBytes())) {
      throw new Error(`Catalogue import stopped. ${cataloguePrintingCeiling().toLocaleString("en-GB")} printings is the shared ceiling for every game.`);
    }
    let slug = catalogueSlug(printing);
    const taken = await db.from("catalogue_cards").select("id").eq("slug", slug).maybeSingle();
    if (taken.data) slug = `${slug}-${printing.variant}`.slice(0, 160);
    const inserted = await db.from("catalogue_cards").insert({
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
      image_url: null,
      release_date: printing.release_date,
      source: printing.source,
      source_id: printing.source_id,
      slug,
      identity_key: identity,
      retired_at: null
    }).select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,image_url,source_id").single();
    if (inserted.error) throw new Error(inserted.error.message);
    if (inserted.data) saved.push(inserted.data);
  }
  if (!saved.length) throw new Error("That card could not be imported.");
  return saved;
}

export async function refreshScryfallLanguages(codes: ScryfallCode[]) {
  if (!SCRYFALL_CATALOGUE_USE_PERMITTED) throw new Error(SCRYFALL_USE_REFUSED);
  const listed = await scryfallJson<{ data?: ScryfallSet[] }>("/sets");
  const sets = (listed.data ?? []).filter((set) => set.code && set.name && set.digital !== true && set.set_type !== "token" && set.set_type !== "memorabilia");
  const results = [];
  for (const code of codes) {
    const db = supabaseAdmin();
    const known = await scopedSets().eq("language", code);
    if (known.error) throw new Error(known.error.message);
    const rows = new Map((known.data as SetRow[] | null ?? []).map((row) => [row.id, row]));
    const fresh: { provider: string; game: string; id: string; language: string; name: string; card_count: number; selected: boolean }[] = [];
    let availableCards = 0;
    for (const set of sets) {
      const count = set.card_count ?? 0;
      availableCards += count;
      const id = set.code ?? "";
      const row = rows.get(id);
      if (!row) {
        fresh.push({ provider: PROVIDER, game: GAME, id, language: code, name: set.name ?? id, card_count: count, selected: false });
        continue;
      }
      if (!row.skipped && row.synced_at && count !== row.card_count) {
        await db.from("catalogue_sets").update({ synced_at: null, next_index: 0, card_count: count, name: set.name }).eq("provider", PROVIDER).eq("game", GAME).eq("language", code).eq("id", id);
      } else if (count !== row.card_count || row.name !== set.name) {
        await db.from("catalogue_sets").update({ card_count: count, name: set.name }).eq("provider", PROVIDER).eq("game", GAME).eq("language", code).eq("id", id);
      }
    }
    for (let index = 0; index < fresh.length; index += 100) {
      const inserted = await db.from("catalogue_sets").insert(fresh.slice(index, index + 100));
      if (inserted.error) throw new Error(inserted.error.message);
    }
    const saved = await db.from("catalogue_import_languages").update({
      available_sets: sets.length,
      available_cards: availableCards
    }).eq("provider", PROVIDER).eq("game", GAME).eq("code", code);
    if (saved.error) throw new Error(saved.error.message);
    results.push({ code, sets: sets.length, cards: availableCards });
  }
  return results;
}

export async function setScryfallSelection(input: { languages: ScryfallCode[]; sets?: { code: ScryfallCode; ids: string[] } | null }) {
  if (!SCRYFALL_CATALOGUE_USE_PERMITTED) throw new Error(SCRYFALL_USE_REFUSED);
  const db = supabaseAdmin();
  const chosen = new Set(input.languages);
  for (const item of SCRYFALL_LANGUAGES) {
    const selected = chosen.has(item.code);
    const saved = await db.from("catalogue_import_languages").update({
      selected,
      paused: selected ? false : true
    }).eq("provider", PROVIDER).eq("game", GAME).eq("code", item.code);
    if (saved.error) throw new Error(saved.error.message);
  }
  if (input.sets) {
    const ids = new Set(input.sets.ids);
    const rows = await db.from("catalogue_sets").select("id").eq("provider", PROVIDER).eq("game", GAME).eq("language", input.sets.code);
    if (rows.error) throw new Error(rows.error.message);
    for (const row of rows.data ?? []) {
      const saved = await db.from("catalogue_sets").update({ selected: ids.has(row.id) }).eq("provider", PROVIDER).eq("game", GAME).eq("language", input.sets.code).eq("id", row.id);
      if (saved.error) throw new Error(saved.error.message);
    }
  }
}

export async function pauseScryfall(code?: ScryfallCode) {
  const db = supabaseAdmin();
  if (!code) {
    const saved = await db.from("catalogue_sync").update({ paused: true }).eq("id", 1);
    if (saved.error) throw new Error(saved.error.message);
    return;
  }
  const saved = await db.from("catalogue_import_languages").update({ paused: true }).eq("provider", PROVIDER).eq("game", GAME).eq("code", code);
  if (saved.error) throw new Error(saved.error.message);
}

export async function resumeScryfall(code: ScryfallCode) {
  if (!SCRYFALL_CATALOGUE_USE_PERMITTED) throw new Error(SCRYFALL_USE_REFUSED);
  await supabaseAdmin().from("catalogue_sync").update({ paused: false }).eq("id", 1);
  const saved = await supabaseAdmin().from("catalogue_import_languages").update({ paused: false, selected: true }).eq("provider", PROVIDER).eq("game", GAME).eq("code", code);
  if (saved.error) throw new Error(saved.error.message);
}

async function counts(code?: string) {
  const db = supabaseAdmin();
  let total = db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("provider", PROVIDER).eq("game", GAME).eq("skipped", false).eq("selected", true);
  let done = db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("provider", PROVIDER).eq("game", GAME).eq("skipped", false).eq("selected", true).not("synced_at", "is", null);
  if (code) {
    total = total.eq("language", code);
    done = done.eq("language", code);
  }
  const [all, finished] = await Promise.all([total, done]);
  return { setsTotal: all.count ?? 0, setsDone: finished.count ?? 0 };
}

export async function scryfallImportStatus() {
  const db = supabaseAdmin();
  const sync = await db.from("catalogue_sync").select("last_run,last_error,paused,lock_token,locked_at").eq("id", 1).maybeSingle();
  if (sync.error) {
    if (missingColumn(sync.error.message)) return { ready: false as const };
    throw new Error(sync.error.message);
  }
  const languages = await scopedLanguages().order("code");
  if (languages.error) {
    if (missingColumn(languages.error.message)) return { ready: false as const };
    throw new Error(languages.error.message);
  }
  const imported = new Map<string, number>();
  for (const item of SCRYFALL_LANGUAGES) {
    const cards = await db.from("catalogue_cards").select("id", { count: "exact", head: true }).eq("source", PROVIDER).eq("game", GAME).eq("language", item.language).is("retired_at", null);
    imported.set(item.language, cards.count ?? 0);
  }
  const sets = await db.from("catalogue_sets").select("language,selected,skipped,synced_at").eq("provider", PROVIDER).eq("game", GAME);
  const progress = new Map<string, { total: number; done: number }>();
  for (const row of sets.data ?? []) {
    if (row.skipped || !row.selected) continue;
    const bucket = progress.get(row.language) ?? { total: 0, done: 0 };
    bucket.total += 1;
    if (row.synced_at) bucket.done += 1;
    progress.set(row.language, bucket);
  }
  let databaseBytes: number | null = null;
  try {
    databaseBytes = await catalogueDatabaseBytes();
  } catch {
    databaseBytes = null;
  }
  return {
    ready: true as const,
    provider: PROVIDER,
    game: GAME,
    lastRun: sync.data?.last_run ?? null,
    lastError: sync.data?.last_error ?? null,
    paused: Boolean(sync.data?.paused),
    busy: Boolean(sync.data?.lock_token) && !importLockIsStale(sync.data?.locked_at),
    ceiling: cataloguePrintingCeiling(),
    databaseBytes,
    languages: ((languages.data ?? []) as LanguageRow[]).map((row) => ({
      code: row.code,
      language: scryfallLanguage(row.code) ?? row.code,
      paused: row.paused,
      selected: row.selected,
      availableSets: row.available_sets,
      availableCards: row.available_cards,
      importedCards: imported.get(scryfallLanguage(row.code) ?? "") ?? 0,
      setsDone: progress.get(row.code)?.done ?? 0,
      setsTotal: progress.get(row.code)?.total ?? 0,
      lastSuccess: row.last_success,
      lastError: row.last_error
    }))
  };
}

export async function scryfallSets(code: ScryfallCode) {
  const rows = await supabaseAdmin().from("catalogue_sets").select("id,name,card_count,next_index,selected,skipped,synced_at").eq("provider", PROVIDER).eq("game", GAME).eq("language", code).order("name");
  if (rows.error) throw new Error(rows.error.message);
  return rows.data ?? [];
}

export async function importScryfallBatch(budgetMs = 25000): Promise<ScryfallBatch> {
  if (!SCRYFALL_CATALOGUE_USE_PERMITTED) return { ready: true, done: true, imported: 0, saved: 0, setsDone: 0, setsTotal: 0 };
  const started = Date.now();
  const db = supabaseAdmin();
  let lock = { token: "", paused: false, busy: false };
  try {
    lock = await acquireCatalogueLock();
  } catch (error) {
    const message = error instanceof Error ? error.message : "The catalogue import could not start.";
    if (missingColumn(message)) return { ready: false, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: "Apply the provider migration before importing Magic cards." };
    throw error;
  }
  if (lock.paused) return { ready: true, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: "Catalogue import is paused." };
  if (lock.busy) return { ready: true, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: "Another catalogue import is already running." };

  let imported = 0;
  let saved = 0;
  let active = "";
  try {
    const languages = await db.from("catalogue_import_languages").select("code,paused,selected").eq("provider", PROVIDER).eq("game", GAME).eq("selected", true).eq("paused", false).order("code");
    if (languages.error) throw new Error(languages.error.message);
    const queue = ((languages.data ?? []) as { code: string }[]).map((row) => row.code).filter(isCode);
    if (!queue.length) {
      await releaseCatalogueLock(lock.token);
      return { ready: true, done: true, imported: 0, saved: 0, setsDone: 0, setsTotal: 0 };
    }
    while (Date.now() - started < budgetMs) {
      let next: SetRow | null = null;
      for (const code of queue) {
        const row = await scopedSets().eq("language", code).eq("selected", true).eq("skipped", false).is("synced_at", null).order("id").limit(1).maybeSingle();
        if (row.error) throw new Error(row.error.message);
        if (row.data) {
          next = row.data as SetRow;
          break;
        }
      }
      if (!next || !isCode(next.language)) break;
      active = next.language;
      const page = Math.floor((next.next_index ?? 0) / 175) + 1;
      const offset = (next.next_index ?? 0) % 175;
      let body: { data?: ScryfallCard[]; total_cards?: number; has_more?: boolean };
      try {
        body = await scryfallJson(`/cards/search?q=${encodeURIComponent(`set:${next.id} lang:${next.language} game:paper`)}&unique=prints&page=${page}`);
      } catch (error) {
        if (error instanceof Error && error.message === "That card was not found.") {
          await holdCatalogueLock(lock.token);
          await db.from("catalogue_sets").update({ skipped: true, synced_at: new Date().toISOString() }).eq("provider", PROVIDER).eq("game", GAME).eq("language", next.language).eq("id", next.id);
          continue;
        }
        throw error;
      }
      const data = body.data;
      const total = body.total_cards;
      if (!Array.isArray(data) || typeof total !== "number") {
        const message = `${next.language} ${next.id} returned an incomplete card list, so existing cards were left in place.`;
        await remember(next.language, message);
        const tally = await counts(next.language);
        await releaseCatalogueLock(lock.token);
        return { ready: true, done: false, imported, saved, ...tally, language: next.language, error: message };
      }
      const slice = data.slice(offset, offset + 8);
      if (!slice.length && !(scryfallPageIsComplete(total, next.next_index ?? 0, false) && body.has_more !== true)) {
        const message = `${next.language} ${next.id} returned an incomplete card list, so existing cards were left in place.`;
        await remember(next.language, message);
        const tally = await counts(next.language);
        await releaseCatalogueLock(lock.token);
        return { ready: true, done: false, imported, saved, ...tally, language: next.language, error: message };
      }
      for (const card of slice) {
        saved += await savePrinting(card, lock.token);
        imported += 1;
      }
      const index = (next.next_index ?? 0) + slice.length;
      const finished = scryfallPageIsComplete(total, index, false) && body.has_more !== true;
      await holdCatalogueLock(lock.token);
      const progress = await db.from("catalogue_sets").update({
        next_index: index,
        card_count: total,
        name: next.name,
        synced_at: finished ? new Date().toISOString() : null
      }).eq("provider", PROVIDER).eq("game", GAME).eq("language", next.language).eq("id", next.id);
      if (progress.error) throw new Error(progress.error.message);
      if (finished) await remember(next.language, null);
    }
    const tally = await counts();
    const remaining = await db.from("catalogue_sets").select("id", { count: "exact", head: true }).eq("provider", PROVIDER).eq("game", GAME).in("language", queue).eq("selected", true).eq("skipped", false).is("synced_at", null);
    await releaseCatalogueLock(lock.token);
    return { ready: true, done: (remaining.count ?? 0) === 0, imported, saved, ...tally, language: active || undefined };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The Magic catalogue could not be imported.";
    const lost = message.includes("lost the lock");
    if (!lost && !missingColumn(message)) await remember(active || null, message);
    if (!lost) await releaseCatalogueLock(lock.token);
    const tally = await counts().catch(() => ({ setsDone: 0, setsTotal: 0 }));
    return { ready: !missingColumn(message), done: false, imported, saved, ...tally, language: active || undefined, error: message };
  }
}
