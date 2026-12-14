import { displayCardName, shownCardNumber } from "../lib/card-display";
import { marketLanguages } from "../lib/catalog";
import { groupListings, laneLabel, listingMatches, marketTokens, readMarketFilters, type MarketOffer } from "../lib/market-query";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const english: MarketOffer = {
  id: "20000000-0000-4000-8000-000000000001",
  name: "Pikachu",
  game: "Pokémon",
  set_name: "Paldea Evolved",
  card_number: "025/193",
  condition: "Near Mint (NM)",
  price_pence: 150,
  stock: 4,
  image_url: null,
  language: "English",
  catalogue_id: "10000000-0000-4000-8000-000000000001",
  catalogue_language: "English",
  finish: "Non-foil",
  active: true
};
const manual: MarketOffer = { ...english, id: "20000000-0000-4000-8000-000000000005", catalogue_id: null, price_pence: 80, seller_id: "30000000-0000-4000-8000-000000000005" };
const japanese: MarketOffer = { ...english, id: "20000000-0000-4000-8000-000000000004", language: "Japanese", catalogue_language: "Japanese", catalogue_id: "10000000-0000-4000-8000-000000000003" };
const soldOut: MarketOffer = { ...english, id: "20000000-0000-4000-8000-000000000006", stock: 0 };

assert(marketTokens("Giovanni's Charisma").join(" ") === "giovanni charisma", "Punctuation stays searchable as words.");
assert(marketTokens("Pikachu 025").join(" ") === "pikachu 025", "A name and collector number stay together as two terms.");
const filters = readMarketFilters(new URLSearchParams("q=Pikachu+025&page=2&size=48"));
assert(filters.q === "Pikachu 025" && filters.page === 2 && filters.pageSize === 48, "A shared search keeps the page and page size.");
assert(listingMatches(english, filters) && !listingMatches(soldOut, filters), "An available copy matches and an empty listing does not.");
const groups = groupListings([english, { ...english, id: "20000000-0000-4000-8000-000000000002", price_pence: 120, seller_id: "30000000-0000-4000-8000-000000000002" }, manual, japanese], "price-asc", "");
assert(groups.length === 3, "The same catalogue card groups together, and a manual copy stays separate.");
assert(groups.some((group) => group.listings === 2 && group.low === 120 && group.sellers === 2), "The grouped card uses the lowest price and both sellers.");
assert(groups.some((group) => group.key.startsWith("listing:")), "A manually entered listing keeps its own result.");
assert(!groups.some((group) => group.product.language === "Japanese" && group.listings > 1), "A different language is not folded into the English card.");
const embedded = { name: "Ethan's Adventure 165/182 Uncommon Destined Rivals Pokemon Near Mint", set_name: "Destined Rivals", card_number: null, rarity: "Uncommon", game: "Pokémon", condition: "Near Mint" };
assert(displayCardName({ ...embedded, card_number: "165/182" }) === "Ethan's Adventure", "A displayed title drops the set, number, rarity, game and condition without changing the stored name.");
assert(displayCardName(embedded) === "Ethan's Adventure", "A collector number written only in the title is removed from the displayed name.");
assert(shownCardNumber(embedded) === "165/182", "A missing number field uses the one collector number written in the title.");
assert(shownCardNumber({ name: "Pikachu", card_number: "025/193" }) === "025/193", "A stored collector number stays as it was entered.");
assert(shownCardNumber({ name: "Pikachu 12/34 and 56/78", card_number: null }) === null, "Two fractions are not treated as one collector number.");
assert(displayCardName({ name: "Posted 10/12/2026 Pikachu", card_number: null }) === "Posted 10/12/2026 Pikachu", "A date in a title is not treated as a collector number.");
assert(shownCardNumber({ name: "Gallery TG12/TG30", card_number: "" }) === "TG12/TG30", "A lettered collector number is kept when it is the only one.");
assert(laneLabel("sports") === "Sports cards" && laneLabel("sealed") === "Sealed products", "Filter chips use the names buyers see.");
assert(marketLanguages("All games").includes("English") && marketLanguages("All games").includes("Japanese"), "A language can be chosen before a game.");
console.log("market query checks passed");
