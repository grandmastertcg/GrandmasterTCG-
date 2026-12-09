import { NextRequest, NextResponse } from "next/server";
import { catalogueSlug, explicitLanguage, fold, identityKey, PRODUCT_TYPES, type ProductType } from "@/lib/catalogue";
import { SALE_GAMES } from "@/lib/catalog";
import { matchCatalogue } from "@/lib/catalogue-match";
import { SCRYFALL_CATALOGUE_USE_PERMITTED, SCRYFALL_USE_REFUSED } from "@/lib/scryfall";
import { importScryfallBatch, pauseScryfall, refreshScryfallLanguages, resumeScryfall, SCRYFALL_LANGUAGES, scryfallImportStatus, scryfallSets, setScryfallSelection, type ScryfallCode } from "@/lib/scryfall-import";
import { catalogueImportStatus, catalogueSets, importTcgdexBatch, pauseCatalogue, refreshCatalogueLanguages, resumeCatalogue, setCatalogueSelection } from "@/lib/tcgdex-import";
import { TCGDEX_LANGUAGES, type TcgdexCode } from "@/lib/tcgdex-languages";
import { enforceRateLimit } from "@/lib/rate-limit";
import { marketplaceQuery } from "@/lib/search-text";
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
  const admin = await requireAdmin(request);
  if (!admin) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const limited = await enforceRateLimit(request, "catalogue-search", admin.id);
  if (limited) return limited;
  const db = supabaseAdmin();
  const requests = await db.from("catalogue_requests").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,note,status,created_at").eq("status", "pending").order("created_at", { ascending: true }).limit(100);
  const reviewsWithFinish = await db.from("catalogue_reviews").select("id,product_id,reason,status,chosen_finish,created_at,products(name,game,set_name,card_number)").eq("status", "pending").order("created_at", { ascending: true }).limit(100);
  const reviews = reviewsWithFinish.error && /chosen_finish/.test(reviewsWithFinish.error.message)
    ? await db.from("catalogue_reviews").select("id,product_id,reason,status,created_at,products(name,game,set_name,card_number)").eq("status", "pending").order("created_at", { ascending: true }).limit(100)
    : reviewsWithFinish;
  if (requests.error || reviews.error) {
    const message = requests.error?.message || reviews.error?.message || "";
    if (/catalogue_requests|catalogue_reviews|relation/.test(message)) return NextResponse.json({ ready: false, requests: [], reviews: [] });
    return NextResponse.json({ error: "The catalogue queue could not be loaded." }, { status: 500 });
  }
  const cardQuery = marketplaceQuery(request.nextUrl.searchParams.get("q") ?? "");
  let catalogueCards: unknown[] = [];
  if (cardQuery.length >= 2) {
    const pattern = `%${cardQuery}%`;
    const found = await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,language,source,source_id,retired_at").is("retired_at", null).or(`name.ilike.${pattern},set_name.ilike.${pattern},card_number.ilike.${pattern},source_id.ilike.${pattern}`).order("name").limit(20);
    const fallback = found.error
      ? await db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition").or(`name.ilike.${pattern},set_name.ilike.${pattern},card_number.ilike.${pattern}`).order("name").limit(20)
      : found;
    catalogueCards = fallback.data ?? [];
  }
  let tcgdex: Awaited<ReturnType<typeof catalogueImportStatus>> | { ready: false } = { ready: false };
  let scryfall: Awaited<ReturnType<typeof scryfallImportStatus>> | { ready: false } = { ready: false };
  try {
    tcgdex = await catalogueImportStatus();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!/catalogue_sets|catalogue_sync|catalogue_import_languages|relation|column/.test(message)) {
      return NextResponse.json({ error: "The catalogue import status could not be loaded." }, { status: 500 });
    }
  }
  try {
    scryfall = await scryfallImportStatus();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!/catalogue_sets|catalogue_sync|catalogue_import_languages|relation|column|provider/.test(message)) {
      return NextResponse.json({ error: "The catalogue import status could not be loaded." }, { status: 500 });
    }
  }
  const requestedSets = request.nextUrl.searchParams.get("sets") ?? "";
  const [requestedProvider, requestedCode] = requestedSets.includes(":") ? requestedSets.split(":") : ["tcgdex", requestedSets];
  const setCode = requestedProvider === "scryfall"
    ? SCRYFALL_LANGUAGES.find((item) => item.code === requestedCode)?.code ?? null
    : TCGDEX_LANGUAGES.find((item) => item.code === requestedCode)?.code ?? null;
  let sets: Awaited<ReturnType<typeof catalogueSets>> = [];
  const pokemonCode = requestedProvider === "tcgdex" ? languageCode(setCode) : null;
  const magicSetCode = requestedProvider === "scryfall" ? magicCode(setCode) : null;
  if (pokemonCode && tcgdex.ready) {
    try {
      sets = await catalogueSets(pokemonCode);
    } catch {
      sets = [];
    }
  }
  if (magicSetCode && scryfall.ready) {
    try {
      sets = await scryfallSets(magicSetCode);
    } catch {
      sets = [];
    }
  }
  return NextResponse.json({
    ready: true,
    requests: requests.data ?? [],
    reviews: reviews.data ?? [],
    catalogueCards,
    tcgdex,
    scryfall,
    sets
  });
}

function languageCode(value: unknown): TcgdexCode | null {
  const code = String(value ?? "");
  return TCGDEX_LANGUAGES.find((item) => item.code === code)?.code ?? null;
}

function magicCode(value: unknown): ScryfallCode | null {
  const code = String(value ?? "");
  return SCRYFALL_LANGUAGES.find((item) => item.code === code)?.code ?? null;
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const limited = await enforceRateLimit(request, "catalogue-admin", admin.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const action = body && typeof body === "object" ? String(body.action ?? "") : "";
  const db = supabaseAdmin();

  if (action === "tcgdex" || action === "tcgdex-pause" || action === "tcgdex-resume" || action === "tcgdex-select" || action === "tcgdex-refresh") {
    try {
      if (action === "tcgdex-pause") {
        const code = body.code ? languageCode(body.code) : null;
        if (body.code && !code) return NextResponse.json({ error: "That language is not in the catalogue." }, { status: 400 });
        await pauseCatalogue(code ?? undefined);
        return NextResponse.json({ ok: true });
      }
      if (action === "tcgdex-resume") {
        const code = languageCode(body.code);
        if (!code) return NextResponse.json({ error: "That language is not in the catalogue." }, { status: 400 });
        await resumeCatalogue(code);
        return NextResponse.json({ ok: true });
      }
      if (action === "tcgdex-refresh") {
        const codes = (Array.isArray(body.languages) ? body.languages : []).map((value: unknown) => languageCode(value)).filter((code: TcgdexCode | null): code is TcgdexCode => code !== null);
        if (!codes.length) return NextResponse.json({ error: "Choose a language to refresh." }, { status: 400 });
        return NextResponse.json({ ok: true, languages: await refreshCatalogueLanguages(codes) });
      }
      if (action === "tcgdex-select") {
        const languages = (Array.isArray(body.languages) ? body.languages : []).map((value: unknown) => languageCode(value)).filter((code: TcgdexCode | null): code is TcgdexCode => code !== null);
        const setCode = body.sets ? languageCode(body.sets.code) : null;
        if (body.sets && !setCode) return NextResponse.json({ error: "That language is not in the catalogue." }, { status: 400 });
        const ids = Array.isArray(body.sets?.ids) ? body.sets.ids.map((id: unknown) => String(id)).filter((id: string) => id.length > 0 && id.length <= 40) : [];
        await setCatalogueSelection({ languages, sets: setCode ? { code: setCode, ids } : null });
        return NextResponse.json({ ok: true });
      }
      return NextResponse.json(await importTcgdexBatch());
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "The Pokémon catalogue could not be imported." }, { status: 500 });
    }
  }

  if (action === "scryfall" || action === "scryfall-pause" || action === "scryfall-resume" || action === "scryfall-select" || action === "scryfall-refresh") {
    if (!SCRYFALL_CATALOGUE_USE_PERMITTED && action !== "scryfall-pause") {
      return NextResponse.json({ error: SCRYFALL_USE_REFUSED }, { status: 400 });
    }
    try {
      if (action === "scryfall-pause") {
        const code = body.code ? magicCode(body.code) : null;
        if (body.code && !code) return NextResponse.json({ error: "That language is not in the catalogue." }, { status: 400 });
        await pauseScryfall(code ?? undefined);
        return NextResponse.json({ ok: true });
      }
      if (action === "scryfall-resume") {
        const code = magicCode(body.code);
        if (!code) return NextResponse.json({ error: "That language is not in the catalogue." }, { status: 400 });
        await resumeScryfall(code);
        return NextResponse.json({ ok: true });
      }
      if (action === "scryfall-refresh") {
        const codes = (Array.isArray(body.languages) ? body.languages : []).map((value: unknown) => magicCode(value)).filter((code: ScryfallCode | null): code is ScryfallCode => code !== null);
        if (!codes.length) return NextResponse.json({ error: "Choose a language to refresh." }, { status: 400 });
        return NextResponse.json({ ok: true, languages: await refreshScryfallLanguages(codes) });
      }
      if (action === "scryfall-select") {
        const languages = (Array.isArray(body.languages) ? body.languages : []).map((value: unknown) => magicCode(value)).filter((code: ScryfallCode | null): code is ScryfallCode => code !== null);
        const setCode = body.sets ? magicCode(body.sets.code) : null;
        if (body.sets && !setCode) return NextResponse.json({ error: "That language is not in the catalogue." }, { status: 400 });
        const ids = Array.isArray(body.sets?.ids) ? body.sets.ids.map((id: unknown) => String(id)).filter((id: string) => id.length > 0 && id.length <= 40) : [];
        await setScryfallSelection({ languages, sets: setCode ? { code: setCode, ids } : null });
        return NextResponse.json({ ok: true });
      }
      return NextResponse.json(await importScryfallBatch());
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "The Magic catalogue could not be imported." }, { status: 500 });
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

  if (action === "edit") {
    const id = String(body.id ?? "");
    const name = String(body.name ?? "").trim();
    const setName = String(body.set_name ?? "").trim();
    const cardNumber = String(body.card_number ?? "").trim();
    const rarity = String(body.rarity ?? "").trim();
    const finish = String(body.finish ?? "").trim();
    const edition = String(body.edition ?? "").trim();
    if (!name || !setName || !cardNumber || name.length > 120 || setName.length > 120 || cardNumber.length > 40) {
      return NextResponse.json({ error: "Enter the card name, set and collector number." }, { status: 400 });
    }
    const current = await db.from("catalogue_cards").select("id,game,set_code,product_type,identity_key").eq("id", id).maybeSingle();
    if (!current.data) return NextResponse.json({ error: "That catalogue card was not found." }, { status: 404 });
    const language = explicitLanguage(current.data.game, String(body.language ?? ""));
    const next = {
      game: current.data.game,
      name,
      set_name: setName,
      set_code: current.data.set_code || "",
      card_number: cardNumber,
      finish,
      edition,
      language,
      product_type: current.data.product_type as ProductType
    };
    const key = identityKey(next);
    const clash = await db.from("catalogue_cards").select("id").eq("identity_key", key).neq("id", id).maybeSingle();
    if (clash.data) return NextResponse.json({ error: "Another catalogue card already uses that name, set, number, language and printing." }, { status: 400 });
    const patch = { name, set_name: setName, card_number: cardNumber, rarity: rarity || null, finish, edition, language, identity_key: key, edited_at: new Date().toISOString() };
    let saved = await db.from("catalogue_cards").update(patch).eq("id", id).select("id").maybeSingle();
    if (saved.error && /language/.test(saved.error.message)) {
      return NextResponse.json({ error: "Apply the catalogue language migration before editing a catalogue card." }, { status: 503 });
    }
    if (saved.error && /edited_at/.test(saved.error.message)) {
      const { edited_at: _edited, ...withoutEdit } = patch;
      saved = await db.from("catalogue_cards").update(withoutEdit).eq("id", id).select("id").maybeSingle();
    }
    if (saved.error || !saved.data) return NextResponse.json({ error: "That catalogue card could not be saved." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === "merge") {
    const fromId = String(body.fromId ?? "");
    const intoId = String(body.intoId ?? "");
    if (!fromId || !intoId || fromId === intoId) return NextResponse.json({ error: "Choose two different catalogue cards." }, { status: 400 });
    const withLanguage = await db.from("catalogue_cards").select("id,retired_at,language").in("id", [fromId, intoId]);
    if (withLanguage.error && /language/.test(withLanguage.error.message)) {
      return NextResponse.json({ error: "Apply the catalogue language migration before merging catalogue cards." }, { status: 503 });
    }
    if (withLanguage.error) return NextResponse.json({ error: "Those catalogue cards could not be checked." }, { status: 500 });
    const ids = new Set((withLanguage.data ?? []).map((row) => row.id));
    if (!withLanguage.error) {
      const from = withLanguage.data?.find((row) => row.id === fromId);
      const into = withLanguage.data?.find((row) => row.id === intoId);
      const fromLanguage = from?.language?.trim() || null;
      const intoLanguage = into?.language?.trim() || null;
      if (fromLanguage && intoLanguage && fold(fromLanguage) !== fold(intoLanguage)) {
        return NextResponse.json({ error: "Those cards are different languages, so they were not merged." }, { status: 400 });
      }
      if ((fromLanguage && !intoLanguage) || (!fromLanguage && intoLanguage)) {
        return NextResponse.json({ error: "One of those cards has no language, so they were not merged." }, { status: 400 });
      }
    }
    if (!ids.has(fromId) || !ids.has(intoId)) return NextResponse.json({ error: "Those catalogue cards were not found." }, { status: 404 });
    const moved = await db.from("products").update({ catalogue_id: intoId }).eq("catalogue_id", fromId).select("id");
    if (moved.error) return NextResponse.json({ error: "The listings could not be moved." }, { status: 500 });
    const retired = await db.from("catalogue_cards").update({ retired_at: new Date().toISOString(), merged_into: intoId }).eq("id", fromId).select("id").maybeSingle();
    if (retired.error && /merged_into/.test(retired.error.message)) {
      const again = await db.from("catalogue_cards").update({ retired_at: new Date().toISOString() }).eq("id", fromId).select("id").maybeSingle();
      if (again.error) return NextResponse.json({ error: "The duplicate could not be retired." }, { status: 500 });
    } else if (retired.error) {
      return NextResponse.json({ error: "The duplicate could not be retired." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, moved: moved.data?.length ?? 0 });
  }

  if (action === "approve") {
    const row = await db.from("catalogue_requests").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,release_date,language,status").eq("id", String(body.id ?? "")).maybeSingle();
    if (row.error && /language/.test(row.error.message)) {
      return NextResponse.json({ error: "Apply the catalogue language migration before approving a card." }, { status: 503 });
    }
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
        language: explicitLanguage(card.game, "language" in card ? card.language : null),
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

  if (action === "record-finish") {
    const finish = String(body.finish ?? "");
    if (finish !== "normal" && finish !== "reverse") {
      return NextResponse.json({ error: "Choose Normal or Reverse. The listing does not say which finish it is." }, { status: 400 });
    }
    const saved = await db.from("catalogue_reviews").update({ chosen_finish: finish }).eq("id", String(body.id ?? "")).eq("status", "pending").select("id,status,catalogue_id").maybeSingle();
    if (saved.error && /chosen_finish/.test(saved.error.message)) {
      return NextResponse.json({ error: "Finish confirmation is not in the database yet. Nothing was linked and nothing was imported." }, { status: 503 });
    }
    if (saved.error || !saved.data || saved.data.status !== "pending" || saved.data.catalogue_id) {
      return NextResponse.json({ error: "That review is not waiting, so the finish was not saved." }, { status: 400 });
    }
    return NextResponse.json({ ok: true, finish });
  }

  if (action === "dismiss") {
    const saved = await db.from("catalogue_reviews").update({ status: "dismissed" }).eq("id", String(body.id ?? "")).eq("status", "pending").select("id").maybeSingle();
    if (!saved.data) return NextResponse.json({ error: "That review is not waiting." }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Choose a catalogue action." }, { status: 400 });
}
