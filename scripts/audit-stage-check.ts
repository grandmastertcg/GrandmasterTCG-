import { parseBatchCsv } from "../lib/batch-csv";
import { catalogueSlug, explicitLanguage, identityKey, identityParts, providerLanguage } from "../lib/catalogue";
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

console.log("audit stage checks passed");
