import { readFileSync } from "fs";
import { CATALOGUE_RESERVE_BYTES } from "../lib/catalogue-capacity";
import {
  ALERT_BATCH_CAP,
  collectionBytes,
  collectionCsv,
  collectionFitsReserve,
  collectionHasRoom,
  linkedAfterRestore,
  linkedAfterSale,
  completionSlot,
  confirmedImport,
  dashboardFrom,
  duplicateGroups,
  importPlan,
  offerMatchesPrinting,
  parseCollectionCsv,
  planAlerts,
  printingKey,
  completionCoverage,
  setProgress,
  valueFromSales,
  type CollectionCard
} from "../lib/collection";
import { PRIVATE_PATHS, PUBLIC_PATHS } from "../lib/indexing";
import { RATE_RULES } from "../lib/rate-limit";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function card(patch: Partial<CollectionCard> = {}): CollectionCard {
  return {
    id: patch.id ?? "11111111-1111-4111-8111-111111111111",
    catalogueId: patch.catalogueId ?? null,
    catalogueVerified: patch.catalogueVerified ?? false,
    game: patch.game ?? "Pokémon",
    name: patch.name ?? "Pikachu",
    setName: patch.setName ?? "Base Set",
    cardNumber: patch.cardNumber ?? "58",
    language: patch.language ?? "English",
    edition: patch.edition ?? "Unlimited",
    finish: patch.finish ?? "Normal",
    rarity: patch.rarity ?? "",
    condition: patch.condition ?? "Near Mint (NM)",
    grader: patch.grader ?? null,
    grade: patch.grade ?? null,
    quantity: patch.quantity ?? 1,
    purchasePence: patch.purchasePence === undefined ? 100 : patch.purchasePence,
    purchaseDate: patch.purchaseDate ?? "2026-01-01",
    notes: patch.notes ?? "",
    intent: patch.intent ?? "keep",
    listingId: patch.listingId ?? null,
    linkedQuantity: patch.linkedQuantity ?? 0,
    createdAt: patch.createdAt ?? "2026-12-01T00:00:00.000Z"
  };
}

const english = card();
const japanese = card({ id: "22222222-2222-4222-8222-222222222222", language: "Japanese" });
const holo = card({ id: "33333333-3333-4333-8333-333333333333", finish: "Holofoil", catalogueId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", catalogueVerified: true });
const sameHolo = card({ id: "44444444-4444-4444-8444-444444444444", finish: "Holofoil", catalogueId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", catalogueVerified: true, quantity: 2, condition: "Lightly Played (LP)" });
assert(printingKey(english) !== printingKey(japanese), "English and Japanese stay apart.");
assert(printingKey(english) !== printingKey(card({ finish: "Holofoil" })), "A different finish is a different card.");
assert(printingKey(english) !== printingKey(card({ edition: "1st Edition" })), "A different edition is a different card.");
assert(printingKey(holo) === printingKey(sameHolo), "The same verified printing stays one identity when the condition differs.");
assert(printingKey(card({ cardNumber: "" })) !== printingKey(card({ id: "55555555-5555-4555-8555-555555555555", cardNumber: "" })), "A missing collector number does not make two manual cards the same.");

const stats = dashboardFrom([english, japanese, holo, sameHolo]);
assert(stats.totalCards === 5 && stats.uniqueCards === 3 && stats.sets === 2 && stats.duplicates === 1, "The dashboard counts copies, printings, sets and duplicates from the owned cards.");
assert(stats.recordedPence === 500 && stats.pricedCards === 5, "Recorded spend uses the purchase price the collector entered.");
assert(dashboardFrom([card({ purchasePence: null })]).unpricedCards === 1, "A card without a purchase price is left out of the spend.");

const groups = duplicateGroups([holo, sameHolo, japanese]);
assert(groups.length === 1 && groups[0].rows.length === 2 && groups[0].quantity === 3, "Duplicate copies stay on their own condition rows.");
assert(duplicateGroups([english, japanese]).length === 0, "Different languages are not duplicates.");

const catalogue = [
  { id: "c1", cardNumber: "4", language: "English", edition: "Unlimited", finish: "Normal", productType: "single" },
  { id: "c2", cardNumber: "4", language: "English", edition: "Unlimited", finish: "Holofoil", productType: "single" },
  { id: "c3", cardNumber: "4", language: "Japanese", edition: "Unlimited", finish: "Normal", productType: "single" },
  { id: "c4", cardNumber: "6", language: "English", edition: "1st Edition", finish: "Normal", productType: "single" }
];
const owned = [card({ cardNumber: "4", language: "English", edition: "Unlimited", finish: "Normal" })];
const standard = setProgress(owned, catalogue.filter((item) => item.language === "English" && item.edition === "Unlimited"), "standard");
assert(standard.coverage === "catalogue" && standard.percent === 100 && standard.catalogueSlots === 1, "Standard completion counts each number once for one language and edition.");
const separated = setProgress(owned, catalogue, "standard");
assert(separated.catalogueSlots === 3 && separated.percent === 33.3, "A Japanese card and a 1st Edition card stay outside the English Unlimited slot.");
assert(completionSlot(catalogue[0], "standard") === completionSlot(catalogue[1], "standard"), "Two finishes of one number share a standard slot.");
assert(completionSlot(catalogue[0], "master") !== completionSlot(catalogue[1], "master"), "A master set counts each finish.");
const master = setProgress(owned, catalogue.filter((item) => item.language === "English" && item.edition === "Unlimited"), "master");
assert(master.percent === 50 && master.ownedSlots === 1, "Owning the normal printing does not complete the holofoil slot.");
const empty = setProgress(owned, [], "standard");
assert(empty.coverage === "incomplete" && empty.percent === null && empty.catalogueSlots === 0, "An empty catalogue does not invent a set size.");
const unfinished = setProgress(owned, [{ ...catalogue[0], finish: "" }], "master");
assert(unfinished.percent === null && unfinished.reason.includes("incomplete"), "A master set without finish data does not claim a percentage.");
const mixedLanguages = completionCoverage(catalogue, { language: "", edition: "Unlimited" }) ?? "";
const mixedEditions = completionCoverage(catalogue, { language: "English", edition: "" }) ?? "";
assert(mixedLanguages.includes("language"), "A set with two languages does not get one percentage.");
assert(mixedEditions.includes("edition"), "A set with two editions does not get one percentage.");

const wanted = { catalogueId: "c1", catalogueVerified: true, game: "Pokémon", setName: "Base Set", cardNumber: "4", language: "English", edition: "Unlimited", finish: "Normal", condition: "Near Mint (NM)" };
const offer = { ...wanted, condition: "Lightly Played (LP)" };
assert(offerMatchesPrinting(wanted, offer, { minimumCondition: "Lightly Played (LP)" }), "A better or equal condition can fill a gap.");
assert(!offerMatchesPrinting(wanted, { ...offer, condition: "Damaged (DMG)" }, { minimumCondition: "Lightly Played (LP)" }), "A worse condition does not pass the minimum.");
assert(!offerMatchesPrinting(wanted, { ...offer, catalogueId: "c2" }, {}), "A different verified printing does not fill this card.");
assert(!offerMatchesPrinting({ ...wanted, catalogueVerified: false, catalogueId: null }, { ...offer, catalogueVerified: false, catalogueId: null, finish: "Holofoil" }, {}), "A manual card does not match a different finish.");
assert(offerMatchesPrinting(wanted, { ...offer, catalogueId: "c2" }, { catalogueIds: ["c1", "c2"] }), "A standard slot can use another finish of the same number when that printing is verified.");

const sales = [1, 2, 3].map((price) => ({ unitPricePence: price * 100, soldOn: `2026-01-0${price}`, catalogueId: "c1", condition: "Near Mint (NM)", language: "English", grade: "Ungraded" }));
const valued = valueFromSales(sales, { catalogueId: "c1", condition: "Near Mint (NM)", language: "English", grade: "Ungraded" });
assert(valued.available && valued.medianPence === 200 && valued.sales === 3 && valued.valuedOn === "2026-01-03", "Three completed sales of the same printing produce a median and a date.");
assert(valueFromSales(sales.slice(0, 2), { catalogueId: "c1", condition: "Near Mint (NM)", language: "English", grade: "Ungraded" }).label === "Valuation unavailable", "Two sales are not enough.");
assert(!valueFromSales(sales, { catalogueId: "c1", condition: "Lightly Played (LP)", language: "English", grade: "Ungraded" }).available, "A different condition is not used.");
assert(!valueFromSales(sales, { catalogueId: "c1", condition: "Near Mint (NM)", language: "Japanese", grade: "Ungraded" }).available, "A different language is not used.");
assert(!valueFromSales(sales, { catalogueId: "c1", condition: "Near Mint (NM)", language: "English", grade: "PSA 10" }).available, "A grade does not share the ungraded sales.");

const csv = collectionCsv([card({ notes: "=cmd()" })]);
assert(csv.includes(`"'=cmd()"`), "A formula in a note is prefixed before export.");
const bad = parseCollectionCsv("game,name,set,number,language,edition,finish,condition,quantity\nPokémon,Pikachu,Base,58,English,Unlimited,Normal,Near Mint (NM),=1");
assert(bad.rows.length === 0 && bad.issues.some((issue) => issue.message.includes("formula")), "A formula cell is rejected.");
const good = parseCollectionCsv("game,name,set,number,language,edition,finish,condition,grader,grade,quantity,purchase_pence,purchase_date,notes\nPokémon,Pikachu,Base Set,58,English,Unlimited,Normal,Near Mint (NM),,,2,150,2026-02-01,Mine");
assert(good.rows[0]?.rarity === "", "A collection file without a rarity column keeps the rarity blank.");
const marked = parseCollectionCsv("game,name,set,number,language,edition,finish,rarity,condition,quantity\nPokémon,Pikachu,Base Set,58,English,Unlimited,Reverse Holofoil,Common,Near Mint (NM),1");
assert(marked.rows[0]?.rarity === "Common" && marked.rows[0]?.finish === "Reverse Holofoil", "A collection import keeps Common rarity separate from a Reverse Holofoil finish.");
assert(good.rows.length === 1 && good.issues.length === 0, "A valid collection row is accepted.");
const plan = importPlan(good.rows, [english]);
assert(plan[0].action === "review", "An existing printing and condition is shown before it can be merged.");
const fresh = importPlan(good.rows, []);
assert(confirmedImport(fresh, []).accepted.length === 1, "A new row can be saved.");
assert(confirmedImport(plan, []).skipped.length === 1 && confirmedImport(plan, [2]).accepted.length === 1, "A duplicate is saved only when that line is chosen.");

const alerts = planAlerts({
  enabled: true,
  existingKeys: ["wishlist_available:wish-1"],
  wishlist: [{ id: "wish-1", name: "Pikachu", targetPence: 100, offers: [{ pricePence: 80 }] }, { id: "wish-2", name: "Raichu", targetPence: null, offers: [] }],
  missing: [{ key: "base-4", name: "Charizard", offers: [{ pricePence: 90 }] }]
});
assert(alerts.length === 2 && alerts.some((alert) => alert.kind === "target_price") && alerts.some((alert) => alert.kind === "missing_available"), "A new target and a missing card can alert once.");
assert(!alerts.some((alert) => alert.subjectKey === "wish-1" && alert.kind === "wishlist_available"), "An existing alert is not created again.");
assert(planAlerts({ enabled: false, existingKeys: [], wishlist: [{ id: "wish-1", name: "Pikachu", targetPence: null, offers: [{ pricePence: 80 }] }], missing: [] }).length === 0, "Alerts stop when the collector turns them off.");
const flood = planAlerts({
  enabled: true,
  existingKeys: [],
  wishlist: Array.from({ length: 30 }, (_, index) => ({ id: `wish-${index}`, name: "Card", targetPence: 100, offers: [{ pricePence: 50 }] })),
  missing: []
});
assert(flood.length === ALERT_BATCH_CAP, "One refresh stops at twenty alerts.");

function many(count: number) {
  return Array.from({ length: count }, (_, index) => card({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    name: `Card ${index}`,
    cardNumber: String(index % 400),
    setName: `Set ${index % 25}`,
    quantity: index % 7 === 0 ? 2 : 1,
    purchasePence: index % 3 === 0 ? null : 100 + (index % 50)
  }));
}

for (const count of [1000, 10000]) {
  const rows = many(count);
  const started = performance.now();
  const result = dashboardFrom(rows);
  const grouped = duplicateGroups(rows);
  const elapsed = performance.now() - started;
  assert(result.totalCards > count && grouped.length > 0, `${count.toLocaleString("en-GB")} cards produce a dashboard.`);
  assert(elapsed < 1000, `${count.toLocaleString("en-GB")} cards took ${elapsed.toFixed(1)}ms.`);
  console.log(`${count} cards: ${elapsed.toFixed(1)}ms, ${collectionBytes(count)} bytes`);
}
assert(collectionFitsReserve(10000) && collectionBytes(10000) < CATALOGUE_RESERVE_BYTES, "Ten thousand collection rows stay inside the reserved database space and do not use the catalogue ceiling.");
assert(collectionHasRoom(20 * 1024 * 1024, 1000) && !collectionHasRoom(300 * 1024 * 1024, 1000), "A collection import stops when the measured database cannot keep the shop reserve.");
const sold = linkedAfterSale(3, 1, 2);
assert(sold.quantity === 2 && sold.linked === 0 && sold.moved === 1, "A sale removes only the linked copy.");
const restored = linkedAfterRestore(sold.quantity, sold.linked, sold.moved, 5);
assert(restored.quantity === 3 && restored.linked === 1, "A stock restoration puts back only the copy the sale removed.");
assert(linkedAfterSale(2, 2, 2).quantity === 0, "Selling every linked copy leaves none owned.");

const route = readFileSync(`${root}/app/api/account/collection/route.ts`, "utf8");
const page = readFileSync(`${root}/app/account/collection/page.tsx`, "utf8");
const sql = readFileSync(`${root}/supabase/collection.sql`, "utf8");
const products = readFileSync(`${root}/app/api/products/route.ts`, "utf8");
assert(route.includes("userFromRequest") && route.includes("if (!user) return denied()") && route.includes('.eq("owner_id", ownerId)') && !route.includes("body.owner"), "Every collection change is limited to the signed-in owner.");
assert(!route.includes('.from("products").insert') && !route.includes("stripe"), "The collection does not create a listing or a payment.");
assert(route.includes('emailDelivery: "off"') && !route.includes("resend") && !route.includes("nodemailer"), "Collection email is not sent.");
assert(route.includes("sale_catalogue_id,sale_condition,sale_language,sale_grade") && !route.includes('.from("products").select("id,catalogue_id,condition'), "A valuation uses the purchase-time snapshot, not the listing as it stands now.");
assert(route.includes('action === "remove-all"') && page.includes("Remove my collection") && page.includes("Collection settings"), "A collector can export and remove their collection information.");
assert(route.includes("COLLECTION_REMOVE_PHRASE") && page.includes("COLLECTION_REMOVE_PHRASE"), "Removing a collection needs an explicit confirmation phrase.");
assert(route.includes("Collection storage is not ready yet.") && page.includes("Collection storage is not ready yet."), "The collection stays closed until its tables exist.");
assert(readFileSync(`${root}/lib/fulfillment.ts`, "utf8").includes("sale_condition") && readFileSync(`${root}/lib/fulfillment.ts`, "utf8").includes("moveLinkedCopies"), "Checkout keeps the card attributes from the sale and moves linked copies with the stock.");
assert(page.includes("Adding a card does not list it for sale.") && page.includes("Market valuation stays hidden") && page.includes("Add the selected cards to my basket"), "The page keeps collection, valuation and basket actions explicit.");
assert(page.includes("Scan a card") && page.includes("Add manually") && page.includes("Bulk import") && page.includes("/account/scan") && page.includes("/account/bulk?tab=import"), "The collection dashboard opens the scanner, manual add and bulk import.");
assert(page.includes("writeLock") && readFileSync(`${root}/app/account/collection/add-card.tsx`, "utf8").includes("saveLock"), "Collection writes ignore a second click while the first save is still running.");
assert(page.includes("Choose a condition") && page.includes("Choose a language") && !page.includes('condition: "Near Mint (NM)"') && !page.includes("Purchase price in pence"), "Manual add does not assume Near Mint, a language or a price in pence.");
assert(page.includes("pounds and pence") && route.includes('action === "draft"') && !route.includes('.from("products").insert'), "Purchase prices are entered in pounds and listing drafts are not published from the collection.");
assert(route.includes("rarity") && route.includes("graded") && page.includes("Reset filters") && page.includes("Grid") && page.includes("List"), "The collection supports rarity, graded status, reset filters and grid or list views.");
assert(!page.includes("Show valuation") && !page.includes("Cardmarket") && !page.includes("TCGplayer") && !page.includes("eBay"), "Market valuation and other businesses stay hidden.");
assert(!page.includes('action: "accept"') && page.includes("function rememberBasket"), "A preview does not accept a replacement on its own.");
assert(sql.includes("enable row level security") && sql.includes("revoke all on table public.collection_items from public, anon, authenticated"), "Collection tables are private.");
assert(!sql.includes("grant select, insert, update, delete on table public.collection_items to anon"), "Anonymous users are not granted the collection.");
assert(!products.includes("collection_items") && PUBLIC_PATHS.every((path) => !path.includes("collection")), "The public catalogue and sitemap paths do not include a collection.");
assert(PRIVATE_PATHS.includes("/account"), "The collection page stays under the private account path.");
assert(RATE_RULES["collection-read"].scope === "user" && RATE_RULES["collection-write"].scope === "user" && RATE_RULES["collection-import"].limit === 6, "Collection requests use the existing user rate limits.");
assert(!readFileSync(`${root}/app/api/stripe/webhook/route.ts`, "utf8").includes("collection"), "The payment webhook is unchanged.");
assert(readFileSync(`${root}/app/home-market.tsx`, "utf8").includes("data.accepted !== true"), "The shop basket still changes only after an accepted optimisation.");

console.log("Collection checks passed.");
