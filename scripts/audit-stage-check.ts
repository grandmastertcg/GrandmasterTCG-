import { parseBatchCsv } from "../lib/batch-csv";
import { catalogueSlug, explicitLanguage, identityKey, identityParts, providerLanguage } from "../lib/catalogue";
import { CATALOGUE_DATABASE_BUDGET_BYTES, catalogueHasRoom, cataloguePrintingCeiling } from "../lib/catalogue-capacity";
import { readFileSync } from "fs";
import { join } from "path";
import { canMarkSetSynced, canRetireMissingCards, estimateImportMinutes, importPausesWhenComplete, importStillHoldsLock, summariseCatalogueImport } from "../lib/catalogue-sync";
import { catalogueCardFields, catalogueInsertFields, cardPrintings, displayableImage, presentCatalogueCard, TCGDEX_ARTWORK_DISPLAY_PERMITTED } from "../lib/tcgdex";
import { SALE_GAMES } from "../lib/catalog";
import { providersFor } from "../lib/catalogue-providers";
import { SCRYFALL_ARTWORK_DISPLAY_PERMITTED, SCRYFALL_CATALOGUE_USE_PERMITTED, scryfallCode, scryfallFields, scryfallPageIsComplete } from "../lib/scryfall";
import { tcgdexCode } from "../lib/tcgdex-languages";
import { languageReviewReason, listingBelongsOnCard, planCatalogueLanguageMigration } from "../lib/catalogue-language";
import { chartableBuckets, groupSales, saleFacts } from "../lib/price-history";
import { PRIVATE_PATHS, publicSitemap, robotsPolicy } from "../lib/indexing";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const nearMint = { condition: "Near Mint (NM)", language: "English", grade: "Ungraded" };
const played = { condition: "Lightly Played (LP)", language: "English", grade: "Ungraded" };
const slab = { condition: "Graded", language: "English", grade: "PSA 10" };
const japanese = { condition: "Near Mint (NM)", language: "Japanese", grade: "Ungraded" };

const mixed = [
  ...[1, 2, 3].map((n) => ({ ...nearMint, pricePence: 1000 + n, quantity: 1, paidAt: `2026-01-0${n}` })),
  ...[1, 2].map((n) => ({ ...played, pricePence: 500, quantity: 1, paidAt: `2026-02-0${n}` })),
  ...[1, 2, 3].map((n) => ({ ...slab, pricePence: 9000, quantity: 1, paidAt: `2026-03-0${n}` })),
  ...[1, 2, 3].map((n) => ({ ...japanese, pricePence: 700, quantity: 1, paidAt: `2026-04-0${n}` }))
];

const buckets = groupSales(mixed);
assert(buckets.length === 4, "Different condition, language, and grade must stay apart.");
assert(buckets.every((bucket) => bucket.sales.every((sale) => `${sale.condition} · ${sale.language} · ${sale.grade}` === bucket.label)), "A bucket must contain one kind of sale.");
const charts = chartableBuckets(mixed);
assert(charts.length === 3, "A condition with only two sales must not get a chart.");
assert(!charts.some((bucket) => bucket.label.includes("Lightly Played")), "The short history must stay hidden.");
assert(chartableBuckets(mixed.slice(0, 2)).length === 0, "Fewer than three sales in total must not get a chart.");
const raw = saleFacts({ condition: "Near Mint (NM)", language: "English" });
const graded = saleFacts({ condition: "PSA 10", language: "English", grader: "PSA", grade: "10" });
assert(raw.grade === "Ungraded" && graded.grade === "PSA 10", "A slab must not share the ungraded history.");
assert(raw.condition !== graded.condition, "Graded and ungraded copies must not share a condition label.");

const robots = robotsPolicy("https://grandmastertcg.co.uk");
const rules = robots.rules as { allow?: string; disallow?: string[] };
assert(!rules.disallow?.length, "Login and account pages must stay crawlable so Google can read their noindex tag.");
assert(PRIVATE_PATHS.every((path) => path.startsWith("/")), "Private paths stay named for the sitemap check.");
assert(rules.allow === "/", "The public site, including cards, listings, games, styles and scripts, stays crawlable.");
const urls = publicSitemap("https://grandmastertcg.co.uk/", ["/card/pikachu", "/account", "/card/pikachu"]);
assert(urls.filter((entry) => entry.url.endsWith("/card/pikachu")).length === 1, "A card URL is listed once.");
assert(urls.every((entry) => !entry.url.includes("/account")), "The sitemap must not list private pages.");

const printing = { game: "Pokémon", name: "Pikachu", set_name: "Base Set", set_code: "base1", card_number: "58", finish: "", edition: "", product_type: "single" as const };
const storedKey = identityParts(printing).join("|");
assert(identityKey({ ...printing, language: "English" }) === `${storedKey}|english`, "English must be its own identity.");
assert(identityKey({ ...printing, language: "Japanese" }) === `${storedKey}|japanese`, "Japanese must be its own identity.");
assert(identityKey({ ...printing, language: "Korean" }) !== identityKey({ ...printing, language: "zh-cn" }), "Korean and Simplified Chinese must stay apart.");
assert(identityKey({ ...printing, language: "zh-tw" }) !== identityKey({ ...printing, language: "zh-cn" }), "Traditional and Simplified Chinese must stay apart.");
assert(identityKey({ ...printing, language: null }) === `${storedKey}|`, "A blank language must not become English.");
assert(identityKey({ ...printing, language: "   " }) === `${storedKey}|`, "Whitespace must not become English.");
assert(identityKey({ ...printing, language: "EN" }) === identityKey({ ...printing, language: "English" }), "EN and English are one identity.");
assert(explicitLanguage("Pokémon", "") === null && explicitLanguage("Pokémon", "   ") === null && explicitLanguage("Pokémon", "Klingon") === null, "Missing and unknown languages stay unknown.");
assert(explicitLanguage("Pokémon", "Chinese") === null && explicitLanguage("Pokémon", "zh") === null, "Chinese without a script stays unknown.");
assert(explicitLanguage("Pokémon", "ENG") === "English" && explicitLanguage("Pokémon", "JA") === "Japanese" && explicitLanguage("Pokémon", "zh-hant") === "Traditional Chinese", "Recognised aliases use one spelling.");
assert(providerLanguage("tcgdex", "tcgdex:en:base1-58:normal") === "English", "The TCGdex id is the language source.");
assert(providerLanguage("tcgdex", "tcgdex:ja:card:normal") === "Japanese" && providerLanguage("tcgdex", "tcgdex:zh-cn:card:normal") === "Simplified Chinese", "Known provider prefixes keep their language.");
assert(providerLanguage("tcgdex", "tcgdex:zh:card:normal") === null, "A zh provider id without a script stays unknown.");
assert(providerLanguage("tcgdex", "tcgdex:id:card:normal") === "Indonesian" && providerLanguage("tcgdex", "tcgdex:th:card:normal") === "Thai", "Indonesian and Thai stay on their own codes.");
assert(providerLanguage("tcgdex", "tcgdex:pt-br:card:normal") === null, "The Pocket pt-br code is not the Brazilian paper catalogue.");
assert(tcgdexCode("Chinese") === null && tcgdexCode("Klingon") === null && tcgdexCode("zh-hans") === "zh-cn", "Unknown languages are not searched as English.");
assert(tcgdexCode("Brazilian Portuguese") === "pt" && tcgdexCode("ja") === "ja" && tcgdexCode("Traditional Chinese") === "zh-tw", "Shop names use the TCGdex path codes.");
const priced = catalogueCardFields({
  id: "base1-4",
  localId: "4",
  name: "Charizard",
  rarity: "Rare",
  image: "https://assets.tcgdex.net/en/base/base1/4",
  variants: { firstEdition: true, holo: true, normal: false, reverse: false },
  pricing: { cardmarket: { avg: 100 } }
} as never, { id: "base1", name: "Base Set", releaseDate: "1999-01-09" }, "en");
assert(priced.length === 2 && priced.every((row) => !("pricing" in row) && !("price" in row)), "Catalogue rows do not store TCGdex prices.");
assert(priced.every((row) => !("variant" in catalogueInsertFields(row)) && catalogueInsertFields(row).source_id === row.source_id), "The printing key is not written as a catalogue column.");
const shown = presentCatalogueCard({ image_url: "https://assets.tcgdex.net/en/sv/sv10/200/low.webp", name: "Murkrow" });
assert(shown.image_url === null && shown.pictureWithheld === true && !JSON.stringify(shown).includes("assets.tcgdex.net"), "A public catalogue card does not carry the TCGdex picture address.");
assert(presentCatalogueCard({ image_url: "https://example.com/seller.jpg", name: "Photo" }).image_url === "https://example.com/seller.jpg", "A seller photograph is still returned.");
const complete = { cards: [{ id: "a" }, { id: "b" }], cardCount: { total: 2 } };
assert(canMarkSetSynced(complete, 2, false) === true, "A finished complete list can be marked synced.");
assert(canMarkSetSynced(complete, 1, false) === false, "A partial import is not marked synced.");
assert(canMarkSetSynced({ cards: [{ id: "a" }], cardCount: { total: 2 } }, 1, false) === false, "A short provider list is not marked synced.");
assert(canMarkSetSynced(complete, 2, true) === false, "A failed card read is not marked synced.");
assert(priced.map((row) => row.finish).sort().join("|") === "|Holofoil" && priced.some((row) => row.edition === "1st Edition"), "Finish and edition stay on separate printings.");
assert(new Set(priced.map((row) => row.source_id)).size === 2 && priced.every((row) => row.source_id.startsWith("tcgdex:en:base1-4:")), "Each printing keeps its own English id.");
assert(cardPrintings({ id: "sv1-1", name: "Rowlet" }, "ja")[0].sourceId === "tcgdex:ja:sv1-1:base", "A Japanese card is not stored under the English id.");
assert(catalogueCardFields({ id: "ja-1", localId: "001", name: "フシギダネ", variants: { normal: true } }, { id: "PMCG1", name: "拡張パック" }, "ja")[0].language === "Japanese", "The Japanese endpoint keeps the Japanese name and language.");
assert(providerLanguage(null, null) === null, "A manual card has no provider language.");
assert(!catalogueSlug(printing).includes("english"), "A card with no language keeps a slug without a language segment.");
assert(catalogueSlug({ ...printing, language: "Japanese" }).includes("japanese"), "A new Japanese card gets its own slug.");
const planned = planCatalogueLanguageMigration([
  { id: "en", identity_key: storedKey, source: "tcgdex", source_id: "tcgdex:en:base1-58:normal", language: null, slug: "existing-pikachu" },
  { id: "manual", identity_key: `${storedKey}|manual`, source: null, source_id: null, language: null, slug: "typed-card" }
]);
assert(planned.collisions.length === 0, "Distinct cards must not collide when language is added.");
assert(planned.rows[0].language === "English" && planned.rows[0].slug === "existing-pikachu", "An English TCGdex card keeps its URL.");
assert(planned.rows[1].language === null && planned.rows[1].identity_key.endsWith("|"), "A typed card stays unknown.");
assert(languageReviewReason("English", "Japanese")?.includes("listing was kept") === true, "A language clash keeps the listing and removes it from the wrong card.");
assert(listingBelongsOnCard("English", "Japanese") === false, "A Japanese listing must not appear on an English card.");
assert(listingBelongsOnCard("English", null) === false, "A listing with no language must not appear as English.");
assert(listingBelongsOnCard("Japanese", "Japanese") === true, "A matching language can appear on that card.");
assert(listingBelongsOnCard("English", "EN") === true, "An EN listing belongs on the English card.");
assert(listingBelongsOnCard("English", "Chinese") === false, "Unspecified Chinese does not belong on an English card.");
assert(languageReviewReason(null, "Japanese")?.includes("not treated as English") === true, "An unknown catalogue card is not called English.");
assert(languageReviewReason("English", "English") === null, "A matching language needs no review.");
const unlabelled = parseBatchCsv("name,price,image\nPikachu,1.00,https://example.com/a.jpg", "Pokémon", "");
assert(unlabelled.cards[0]?.language === null, "A CSV row with no language must not be stored as English.");
const labelled = parseBatchCsv("name,price,image,language\nPikachu,1.00,https://example.com/a.jpg,Japanese", "Pokémon", "English");
assert(labelled.cards[0]?.language === "Japanese", "A Japanese CSV row stays Japanese.");
assert(canRetireMissingCards({ cards: [{ id: "a" }], cardCount: { total: 2 } }, false) === false, "A short set list must not retire cards.");
assert(canRetireMissingCards({ cards: [{ id: "a" }, { id: "b" }], cardCount: { total: 2 } }, true) === false, "A failed card read must not retire cards.");
assert(canRetireMissingCards({ cards: [{ id: "a" }], cardCount: {} }, false) === false, "A set with no claimed total must not retire cards.");
assert(canRetireMissingCards({ cards: [{ id: "a" }, { id: "b" }], cardCount: { total: 2 } }, false) === true, "A complete set list may retire cards that left the set.");
assert(catalogueHasRoom(0, 1, 1024 * 1024) === true, "An empty catalogue in a small database has room for one printing.");
assert(catalogueHasRoom(cataloguePrintingCeiling(), 1, 1024 * 1024) === false, "The import stops before the estimated rows use the reserved database space.");
assert(catalogueHasRoom(0, 1, CATALOGUE_DATABASE_BUDGET_BYTES - 1024) === false, "A database that is already near the budget stops the import even when few catalogue rows exist.");
assert(importPausesWhenComplete(0) === true && importPausesWhenComplete(1) === false, "The import pauses only when no selected set remains.");
assert(estimateImportMinutes(0) === 0 && estimateImportMinutes(13) === 30, "The estimate uses about 12 cards in each 15-minute run.");
const summary = summariseCatalogueImport([
  { selected: true, skipped: false, synced: true, cardCount: 10, nextIndex: 10 },
  { selected: true, skipped: false, synced: false, cardCount: 8, nextIndex: 3 },
  { selected: true, skipped: true, synced: false, cardCount: 99, nextIndex: 0 }
], 14);
assert(summary.setsTotal === 2 && summary.setsDone === 1 && summary.setsRemaining === 1 && summary.finishedCards === 10 && summary.printings === 14 && summary.remainingCards === 5, "Progress counts selected physical sets, their cards, and stored printings.");
const importer = readFileSync(join(process.cwd(), "lib/tcgdex-import.ts"), "utf8");
const preserved = importer.slice(importer.indexOf("const updated"), importer.indexOf("if (updated.error)"));
assert(preserved.includes("name:") && !preserved.includes("slug") && !preserved.includes("source_id") && importer.includes("merged_into") && importer.includes("edited_at"), "A repeat import keeps the catalogue id, address and source id, and leaves an edited or merged card alone.");
assert(importer.includes("if (importPausesWhenComplete(remainingCount)) await pauseCompletedImport(queue)"), "A finished selection pauses the import.");
assert(importer.includes("message.startsWith(\"Catalogue import stopped\")") && importer.includes("await pauseCatalogue()"), "Reaching the storage ceiling pauses the import.");
assert(importer.includes("selectEnglishPhysicalSets") && importer.includes("isPocketSet"), "Pocket sets can be skipped before a card is fetched.");
assert(importStillHoldsLock("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa") === false, "An expired worker must not write after another worker takes the lock.");
assert(importStillHoldsLock("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa") === true, "The worker that still owns the lock may continue.");
assert(TCGDEX_ARTWORK_DISPLAY_PERMITTED === false, "Artwork stays hidden until permission is confirmed.");
assert(displayableImage("https://assets.tcgdex.net/en/base/base1/4/low.webp") === null, "A TCGdex picture address is not shown.");
assert(displayableImage("https://example.com/seller.jpg") === "https://example.com/seller.jpg", "A seller photograph still shows.");
assert(SCRYFALL_ARTWORK_DISPLAY_PERMITTED === false, "Scryfall artwork stays hidden.");
assert(SCRYFALL_CATALOGUE_USE_PERMITTED === false, "Scryfall search and imports stay off until a commission shop is allowed to store the card facts.");
assert(providersFor("Magic: The Gathering").length === 0, "Magic search does not call Scryfall while permission is uncertain.");
for (const game of SALE_GAMES) {
  if (game === "Pokémon") {
    assert(providersFor(game).some((provider) => provider.id === "tcgdex"), "Pokémon still uses TCGdex.");
    continue;
  }
  assert(providersFor(game).length === 0, `${game} stays on manual listings.`);
}
assert(displayableImage("https://cards.scryfall.io/normal/front/a/b/card.jpg") === null, "A Scryfall picture address is not shown.");
assert(scryfallCode("Chinese") === null && scryfallCode("zh") === null, "Unspecified Chinese is not a Magic language.");
assert(scryfallCode("", true) === "en" && scryfallCode("Japanese") === "ja", "A blank Magic search stays English and Japanese stays Japanese.");
assert(providerLanguage("scryfall", "scryfall:zhs:card:nonfoil") === "Simplified Chinese", "Scryfall simplified Chinese stays on its own code.");
assert(providerLanguage("scryfall", "scryfall:ph:card:nonfoil") === null, "Phyrexian is not treated as English.");
const magic = scryfallFields({
  id: "11111111-1111-4111-8111-111111111111",
  name: "Delver of Secrets // Insectile Aberration",
  lang: "en",
  set: "isd",
  set_name: "Innistrad",
  collector_number: "51",
  finishes: ["nonfoil", "foil"],
  promo: false,
  games: ["paper"],
  released_at: "2011-09-30"
});
assert(magic.length === 2 && magic[0].source_id.endsWith(":nonfoil") && magic[1].source_id.endsWith(":foil"), "Foil and non-foil Magic printings stay separate.");
assert(magic[0].name.includes("//") && magic[0].image_url === null && magic[0].game === "Magic: The Gathering", "A double-faced card keeps both names and no picture.");
const hidden = scryfallFields({ id: "11111111-1111-4111-8111-111111111111", name: "Secret", lang: "en", set: "isd", set_name: "Innistrad", collector_number: "1", games: ["paper"], finishes: ["nonfoil"], prices: { usd: "12.34" }, image_uris: { normal: "https://cards.scryfall.io/secret.jpg" } });
assert(!JSON.stringify(hidden).includes("12.34") && !JSON.stringify(hidden).includes("scryfall.io"), "Magic prices and picture addresses are not stored.");
assert(scryfallFields({ id: "11111111-1111-4111-8111-111111111111", name: "Arena", lang: "en", set: "ymid", set_name: "Alchemy", collector_number: "1", games: ["arena"], finishes: ["nonfoil"] }).length === 0, "An Arena-only card is not a paper catalogue card.");
assert(scryfallPageIsComplete(2, 1, false) === false, "A short Magic page must not be treated as complete.");
assert(scryfallPageIsComplete(2, 2, true) === false, "A failed Magic read must not be treated as complete.");
assert(scryfallPageIsComplete(2, 2, false) === true, "A complete Magic page can be marked finished.");
assert(catalogueHasRoom(cataloguePrintingCeiling() - 1, 2, 1024 * 1024) === false, "Two games share one printing ceiling.");

console.log("audit stage checks passed");
