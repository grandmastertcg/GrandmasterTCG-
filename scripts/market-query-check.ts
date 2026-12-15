import { displayCardName, shownCardNumber } from "../lib/card-display";
import { chooseFeatured, featuredControls, type FeaturedSource } from "../lib/featured-cards";
import { featuredPhotoSources, featuredPhotoTarget } from "../lib/featured-photo";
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

function featured(id: string, seller: string, createdAt: string, extra: Partial<FeaturedSource> = {}): FeaturedSource {
  return { id, sellerKey: seller, createdAt, imageUrl: "https://shop.example/photo.jpg", stock: 1, active: true, paused: false, vacation: false, ...extra };
}
const kept = chooseFeatured([
  featured("ok", "ada", "2026-01-01T00:00:00.000Z"),
  featured("sold", "ada", "2026-01-02T00:00:00.000Z", { stock: 0 }),
  featured("paused", "bea", "2026-01-01T00:00:00.000Z", { paused: true }),
  featured("removed", "cara", "2026-01-01T00:00:00.000Z", { active: false }),
  featured("away", "drew", "2026-01-01T00:00:00.000Z", { vacation: true }),
  featured("catalogue", "erin", "2026-01-01T00:00:00.000Z", { imageUrl: "https://assets.tcgdex.net/en/sv/low.webp" }),
  featured("scryfall", "fran", "2026-01-01T00:00:00.000Z", { imageUrl: "https://cards.scryfall.io/normal.jpg" }),
  featured("blank", "gina", "2026-01-01T00:00:00.000Z", { imageUrl: null }),
  featured("ok", "ada", "2026-01-03T00:00:00.000Z")
], 0);
assert(kept.length === 1 && kept[0].id === "ok" && kept[0].imageUrl === "https://shop.example/photo.jpg", "Only a genuine available seller photograph is featured, once.");
const shared = [
  featured("a1", "ada", "2026-01-01T00:00:00.000Z"),
  featured("a2", "ada", "2026-01-02T00:00:00.000Z"),
  featured("a3", "ada", "2026-01-03T00:00:00.000Z"),
  featured("a4", "ada", "2026-01-04T00:00:00.000Z"),
  featured("a5", "ada", "2026-01-05T00:00:00.000Z"),
  featured("b1", "bea", "2026-01-01T00:00:00.000Z")
];
const fair = chooseFeatured(shared, 0);
assert(fair.length === 6 && fair.some((row) => row.id === "b1") && new Set(fair.map((row) => row.id)).size === 6, "A second seller is included before one seller fills every place.");
assert(chooseFeatured(shared, 0)[0].sellerKey !== chooseFeatured(shared, 1)[0].sellerKey, "The leading seller changes with the day.");
const solo = Array.from({ length: 8 }, (_, index) => featured(`s${index}`, "ada", `2026-01-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`));
assert(chooseFeatured(solo, 0).length === 6 && chooseFeatured(solo, 1)[0].id !== chooseFeatured(solo, 0)[0].id, "One seller still rotates through six different listings.");
assert(featuredControls(0) === false && featuredControls(1) === false && featuredControls(2) === true, "Navigation is hidden until there is a second card.");
const sellerPhoto = "https://images.carduploader.com/cards/2026/11/16/bb74fe505cff58b1594ac1492950b0e7.jpg";
const sized = featuredPhotoSources(sellerPhoto);
assert(sized.src === sellerPhoto && sized.sizes === "240px" && sized.srcSet === `/featured-photo?w=480&u=${encodeURIComponent(sellerPhoto)} 480w, /featured-photo?w=720&u=${encodeURIComponent(sellerPhoto)} 720w`, "A seller photograph offers 480 and 720 pixel display copies and keeps the original address.");
assert(featuredPhotoSources("/review/sample-card.svg").srcSet === undefined, "A local sample image is not sent through the resizer.");
assert(featuredPhotoTarget(sellerPhoto, 320) === null && featuredPhotoTarget(sellerPhoto, 9999) === null, "Only the two display widths are resized.");
const blocked = [
  "https://assets.tcgdex.net/en/card.png",
  "https://example.com/cards/2026/11/16/bb74fe505cff58b1594ac1492950b0e7.jpg",
  "https://images.carduploader.com.evil.test/cards/2026/11/16/bb74fe505cff58b1594ac1492950b0e7.jpg",
  "https://evil.test/cards/2026/11/16/bb74fe505cff58b1594ac1492950b0e7.jpg",
  "http://images.carduploader.com/cards/2026/11/16/bb74fe505cff58b1594ac1492950b0e7.jpg",
  "https://user:pass@images.carduploader.com/cards/2026/11/16/bb74fe505cff58b1594ac1492950b0e7.jpg",
  "https://images.carduploader.com:8443/cards/2026/11/16/bb74fe505cff58b1594ac1492950b0e7.jpg",
  `${sellerPhoto}?width=10`,
  "https://images.carduploader.com/cards/../secret.jpg",
  "https://images.carduploader.com/cards/2026/11/16/example.jpg",
  "https://images.carduploader.com/cards/2026/11/16/bb74fe505cff58b1594ac1492950b0e7.svg"
];
assert(blocked.every((url) => featuredPhotoTarget(url, 480) === null), "The resizer refuses anything that is not a stored-style seller photograph.");
console.log("market query checks passed");
