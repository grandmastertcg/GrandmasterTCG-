import { readFileSync } from "fs";
import { parseBatchCsv } from "../lib/batch-csv";
import { summariseSeller } from "../lib/seller-analytics";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE } from "../lib/commission";
import { csvCell, inventoryCsvRow, listingAvailability, parseBasisPoints, percentPrice, proposedPrice, proposedStock, sellerSlug } from "../lib/seller-tools";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000, "The marketplace commission stays 3.5% with a £150 cap.");
assert(percentPrice(99, 1000, "increase") === 109, "10% of 99p rounds half up to 109p.");
assert(percentPrice(100, 500, "increase") === 105, "5% of 100p is 105p.");
assert(percentPrice(1, 5000, "increase") === 2, "50% of 1p rounds half up to 2p.");
assert(percentPrice(1, 5000, "decrease") === 1, "50% of 1p rounds half up to 1p.");
assert(parseBasisPoints("10.5") === 1050, "Percentages keep two decimal places.");
assert(parseBasisPoints("-1") === null, "A negative percentage is rejected.");
assert(proposedPrice(100, { mode: "amount", direction: "decrease", amountPence: 90, minimumPence: 20 }).error.includes("minimum"), "A price below the minimum is rejected.");
assert(proposedPrice(100, { mode: "set", setPence: 0 }).pence === null, "A zero price is rejected.");
assert(proposedStock(4, { mode: "decrease", quantity: 5 }, false).error.includes("negative"), "A bulk decrease cannot make stock negative.");
assert(proposedStock(4, { mode: "decrease", quantity: 4 }, false).error.includes("at least 1"), "Stock cannot be taken to zero by a bulk edit.");
assert(proposedStock(1, { mode: "set", quantity: 4 }, true).error.includes("graded"), "A graded listing stays at one copy.");
assert(listingAvailability({ active: false, paused: true, stock: 3 }) === "removed", "A removed listing stays removed.");
assert(listingAvailability({ active: true, paused: true, stock: 0 }) === "paused", "Pause is kept when the stock is zero.");
assert(listingAvailability({ active: true, paused: false, stock: 0 }) === "out", "An unpaused empty listing is out of stock.");
assert(csvCell("=1+1").startsWith("'"), "A formula cell is prefixed.");
assert(sellerSlug("James Cards") === "james-cards", "A shop name becomes a web address.");

const row = inventoryCsvRow({
  id: "10000000-0000-4000-8000-000000000001",
  name: "Pikachu",
  game: "Pokémon",
  set_name: "Base",
  card_number: "58",
  language: "English",
  condition: "Near Mint (NM)",
  edition: "",
  finish: "",
  grader: null,
  grade: null,
  price_pence: 99,
  stock: 2,
  sku: "PKM-1",
  active: true,
  paused: false,
  image_url: "https://example.com/front.jpg",
  back_image_url: "https://example.com/back.jpg"
});
const parsed = parseBatchCsv(`${inventoryCsvRow({
  ...{
    id: "10000000-0000-4000-8000-000000000001",
    name: "Pikachu",
    game: "Pokémon",
    set_name: "Base",
    card_number: "58",
    language: "English",
    condition: "Near Mint (NM)",
    edition: "",
    finish: "",
    grader: null,
    grade: null,
    price_pence: 99,
    stock: 2,
    sku: "PKM-1",
    active: true,
    paused: false,
    image_url: "https://example.com/front.jpg",
    back_image_url: "https://example.com/back.jpg"
  }
}).split(",").length ? `Name,Game,Set,Card Number,Language,Condition,Edition,Finish,Rarity,Grader,Grade,Price,Quantity,SKU,Listing Status,Listing ID,Front Image,Back Image\r\n${row}` : ""}`, "Pokémon");
assert(parsed.cards.length === 1 && parsed.cards[0].price_pence === 99 && parsed.cards[0].stock === 2, "An inventory export can be read by the existing CSV import.");
assert(parsed.cards[0].name === "Pikachu" && parsed.cards[0].set_name === "Base", "The export keeps the card name and set.");

const empty = summariseSeller([], [], null, null);
assert(empty.orders === 0 && empty.grossCardPence === 0 && empty.completedPence === 0 && empty.bestsellers.length === 0, "A shop with no sales shows zeros.");
const report = summariseSeller(
  [{ name: "Pikachu", quantity: 2, unitPricePence: 100, orderId: "o1", createdAt: "2026-12-01T00:00:00Z" }],
  [{ orderId: "o1", proceedsPence: 270, commissionPence: 7, stripeFeePence: 12, refundedAt: null, transferId: null, releasedAt: null, createdAt: "2026-12-01T00:00:00Z" }],
  "2026-12-01",
  "2026-12-31"
);
assert(report.grossCardPence === 200 && report.commissionPence === 7 && report.postagePence === 77 && report.pendingPence === 270 && report.completedPence === 0, "Postage is the parcel proceeds after the card total and commission.");
assert(report.stripeFeePence === 12 && report.bestsellers[0]?.quantity === 2, "Recorded card fees and sold quantities are kept.");

const search = readFileSync("supabase/seller-tools-search.sql", "utf8");
const inventoryPage = readFileSync("app/account/inventory/page.tsx", "utf8");
const importPage = readFileSync("app/account/page.tsx", "utf8");
assert(inventoryPage.includes("Import new cards") && inventoryPage.includes("Update existing inventory") && inventoryPage.includes("Export inventory") && inventoryPage.includes("/account/bulk?tab=import") && inventoryPage.includes("/account/bulk?tab=update") && inventoryPage.includes("/account/bulk?tab=export"), "The Inventory page separates importing new cards, updating existing inventory and exporting inventory.");
assert(importPage.includes("creates new listings") && importPage.includes("/account/bulk?tab=update") && !importPage.includes("always creates new listings"), "The older batch form still creates new listings, and sellers are sent to Update existing inventory for current stock.");
assert(inventoryPage.includes("Marketplace commission") && inventoryPage.includes("not a Stripe card-processing fee"), "The price preview names the marketplace commission separately from Stripe’s fee.");
assert(search.includes("listing_offered") && !/\ncreate index/i.test(search), "The search update hides paused stock and does not rebuild indexes.");
assert(!readFileSync("supabase/seller-tools-search-rollback.sql", "utf8").includes("listing_offered"), "The search rollback returns to the previous functions.");

console.log("seller tools checks passed");
