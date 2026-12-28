import { listingIdentityKey, sameListingIdentity } from "../lib/listing-identity";
import { parseListingTemplate } from "../lib/listing-templates";
import { lowStockCopy, LOW_STOCK_THRESHOLD } from "../lib/low-stock";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE, LIVE_BUSINESS_BPS, LIVE_PRIVATE_BPS, PROPOSED_BUSINESS_BPS, PROPOSED_PRIVATE_BPS } from "../lib/commission";
import { SEALED_TRADING_OPEN } from "../lib/sealed";
import { COMMERCIAL_TRADING_OPEN } from "../lib/trading";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000, "Live commission stays 3.5% with a £150 cap.");
assert(LIVE_PRIVATE_BPS === 350 && LIVE_BUSINESS_BPS === 350, "Live private and business rates stay 3.5%.");
assert(PROPOSED_PRIVATE_BPS === 500 && PROPOSED_BUSINESS_BPS === 400, "Proposed rates stay unpublished.");
assert(SEALED_TRADING_OPEN === false, "Sealed selling stays closed.");
assert(COMMERCIAL_TRADING_OPEN === false, "Commercial trading stays closed.");

const english = { catalogueId: "card-1", game: "Pokémon", name: "Pikachu", setName: "Base", cardNumber: "58", language: "English", rarity: "Common", condition: "Near Mint (NM)" };
const japanese = { ...english, language: "Japanese" };
const played = { ...english, condition: "Lightly Played (LP)" };
const otherPrint = { ...english, catalogueId: "card-2" };
const holofoil = { ...english, finish: "Holofoil" };
const nonfoil = { ...english, finish: "Non-foil" };
const firstEdition = { ...english, edition: "1st Edition" };
const unlimited = { ...english, edition: "Unlimited" };
const gradedNine = { ...english, grader: "PSA", grade: "9" };
const gradedTen = { ...english, grader: "PSA", grade: "10" };
const incomplete = { game: "Pokémon", name: "Pikachu", setName: "", cardNumber: "", language: "English", rarity: "", condition: "Near Mint (NM)" };

assert(sameListingIdentity(english, { ...english }), "The same catalogue printing, language and condition is a duplicate.");
assert(!sameListingIdentity(english, japanese), "A different language is not merged.");
assert(!sameListingIdentity(english, played), "A different condition is not merged.");
assert(!sameListingIdentity(english, otherPrint), "A different catalogue printing is not merged.");
assert(!sameListingIdentity(holofoil, nonfoil), "A different finish is not merged.");
assert(!sameListingIdentity(firstEdition, unlimited), "A different edition is not merged.");
assert(!sameListingIdentity(gradedNine, gradedTen), "A different grade is not merged.");
assert(listingIdentityKey(incomplete).startsWith("row:") || listingIdentityKey(incomplete) === "", "Missing printing facts are not guessed into a duplicate key.");
assert(!sameListingIdentity({ ...incomplete, id: "a" }, { ...incomplete, id: "b" }), "Incomplete listings stay separate.");

const parsed = parseListingTemplate({ name: "Raw NM", game: "Pokémon", language: "English", condition: "Near Mint (NM)", price: "1.50", stock: "2" });
assert(!("error" in parsed) && parsed.row.price_pence === 150 && parsed.row.stock === 2, "A template stores selling defaults only.");
assert("error" in parseListingTemplate({ name: "" }), "A template needs a name.");

assert(LOW_STOCK_THRESHOLD === 1, "Low stock is one remaining copy.");
assert(lowStockCopy("Pikachu", 1).title.includes("low in stock"), "One remaining copy raises a low-stock alert.");
assert(lowStockCopy("Pikachu", 0).title.includes("out of stock"), "Zero copies raise an out-of-stock alert.");

console.log("phase4 seller checks passed");
