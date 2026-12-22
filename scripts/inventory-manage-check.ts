import { readFileSync } from "fs";
import { parseBatchCsv } from "../lib/batch-csv";
import {
  futureInventorySync,
  inspectInventoryFile,
  inventoryManageCsv,
  inventoryUpdateErrorCsv,
  parsePriceAdjustment,
  previewInventoryRows,
  type InventorySnapshot
} from "../lib/inventory-manage";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE } from "../lib/commission";
import { addListingToDashboard, emptyInventoryDashboard } from "../lib/inventory-dashboard";
import { SEALED_TRADING_OPEN } from "../lib/sealed";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const owner = "11111111-1111-4111-8111-111111111111";
const listing = "22222222-2222-4222-8222-222222222222";

function snapshot(overrides: Partial<InventorySnapshot> = {}): InventorySnapshot {
  return {
    id: listing,
    name: "Pikachu",
    game: "Pokémon",
    setName: "Base Set",
    cardNumber: "58/102",
    language: "English",
    condition: "Near Mint (NM)",
    edition: "",
    finish: "Holofoil",
    rarity: "Common",
    grader: "",
    grade: "",
    pricePence: 99,
    stock: 2,
    sku: "PKM-1",
    reserved: 0,
    paused: false,
    active: true,
    imageUrl: "https://example.supabase.co/storage/v1/object/public/card-photos/11111111-1111-4111-8111-111111111111/front.jpg",
    backImageUrl: "https://example.supabase.co/storage/v1/object/public/card-photos/11111111-1111-4111-8111-111111111111/back.jpg",
    catalogueId: "33333333-3333-4333-8333-333333333333",
    exportedStock: 2,
    ...overrides
  };
}

assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000, "Commission stays 3.5% with a £150 cap.");
const dashboard = emptyInventoryDashboard();
addListingToDashboard(dashboard, { active: true, paused: false, stock: 2, price_pence: 100 });
addListingToDashboard(dashboard, { active: true, paused: true, stock: 3, price_pence: 50 });
addListingToDashboard(dashboard, { active: true, paused: false, stock: 0, price_pence: 80 });
addListingToDashboard(dashboard, { active: false, paused: false, stock: 4, price_pence: 90 });
assert(dashboard.totalListings === 3 && dashboard.activeListings === 1 && dashboard.pausedListings === 1 && dashboard.outOfStockListings === 1 && dashboard.availableStock === 2 && dashboard.askingPence === 350, "Asking value counts held stock and leaves removed listings out.");
assert(SEALED_TRADING_OPEN === false, "Sealed sales stay closed.");
assert(parsePriceAdjustment(99, "+10%").pence === 109, "A 10% rise on 99p rounds half up to 109p.");
assert(parsePriceAdjustment(200, "-£0.50").pence === 150, "A fixed amount is taken off in pence.");
assert(parsePriceAdjustment(200, "£1.00").pence == null, "A price change needs a sign or a percentage.");
assert(inspectInventoryFile("cards.txt", 12, "a") !== "", "Only a CSV file is accepted.");
assert(inspectInventoryFile("cards.csv", 12, "a\u0000b") !== "", "A file with binary bytes is refused.");

const listings = new Map([[listing, snapshot()]]);
const csv = [
  "Name,Game,Set,Card Number,Language,Condition,Finish,Price,Quantity,Listing Status,Listing ID,Front Image,Back Image,Catalogue ID,Reserved,Exported Stock,Exported At,Price Change",
  `Pikachu,Pokémon,Base Set,58/102,English,Lightly Played (LP),Holofoil,1.50,2,Paused,${listing},,,,0,2,2026-12-22T00:00:00.000Z,`
].join("\n");
const preview = previewInventoryRows(csv, listings, owner);
assert(!preview.error && preview.rows[0]?.status === "ready", "A listing ID update is ready to save.");
assert(preview.rows[0]?.proposed?.pricePence === 150 && preview.rows[0].proposed.condition === "Lightly Played (LP)" && preview.rows[0].proposed.paused, "Price, condition and pause are proposed.");
assert(preview.rows[0]?.proposed?.imageUrl === snapshot().imageUrl && preview.rows[0].proposed.catalogueId === snapshot().catalogueId, "Photographs and catalogue links stay unless they are changed.");

const percentCsv = csv.replace(",1.50,2,Paused,", ",,2,Paused,").replace(/,$/, ",+10%");
const percentPreview = previewInventoryRows(percentCsv, listings, owner);
assert(percentPreview.rows[0]?.proposed?.pricePence === 109, "A spreadsheet percentage is rounded to the nearest penny.");

const sold = previewInventoryRows(csv.replace(",2,Paused,", ",4,Paused,"), new Map([[listing, snapshot({ stock: 1, exportedStock: 2 })]]), owner);
assert(sold.rows[0]?.status === "conflict" && sold.rows[0].proposed?.stock === 1, "Sold stock is not restored from an old spreadsheet.");

const reserved = previewInventoryRows(csv.replace(",2,Paused,", ",1,Paused,"), new Map([[listing, snapshot({ reserved: 2, stock: 2 })]]), owner);
assert(reserved.rows[0]?.status === "conflict", "Reserved copies cannot be overwritten.");

const foreign = previewInventoryRows(csv, new Map(), owner);
assert(foreign.rows[0]?.status === "invalid", "A listing that is not in this inventory is refused.");

const duplicate = previewInventoryRows(`${csv}\n${csv.split("\n")[1]}`, listings, owner);
assert(duplicate.rows[1]?.status === "invalid", "A repeated listing ID is refused.");

const exported = inventoryManageCsv([snapshot()], "2026-12-22T00:00:00.000Z");
assert(exported.includes("Listing ID") && exported.includes("0.99") && exported.includes(listing), "The export includes the listing ID and pounds and pence.");
assert(inventoryManageCsv([snapshot({ name: "=1+1" })], "2026-12-22T00:00:00.000Z").includes("'=1+1"), "An export guards a spreadsheet formula in a card name.");
assert(parseBatchCsv(exported, "Pokémon").cards[0]?.price_pence === 99, "The existing CSV import can still read an inventory export.");
assert(inventoryUpdateErrorCsv([{ line: 2, listingId: listing, status: "invalid", message: "=1+1" }]).includes("'=1+1"), "The error report guards a spreadsheet formula.");
assert(futureInventorySync().ready === false && futureInventorySync().sources.length === 0, "External inventory synchronisation stays switched off.");

for (const count of [100, 1000, 10000]) {
  const rows = [csv.split("\n")[0]];
  const map = new Map<string, InventorySnapshot>();
  for (let index = 1; index <= count; index += 1) {
    const id = `22222222-2222-4222-8222-${String(index).padStart(12, "0")}`;
    map.set(id, snapshot({ id, name: `Card ${index}` }));
    rows.push(`Card ${index},Pokémon,Base Set,58/102,English,Near Mint (NM),Holofoil,1.09,2,Active,${id},,,,0,2,2026-12-22T00:00:00.000Z,`);
  }
  const started = Date.now();
  const many = previewInventoryRows(rows.join("\n"), map, owner);
  assert(!many.error && many.rows.length === count && many.rows.every((row) => row.status === "ready"), `${count} inventory rows can be previewed.`);
  assert(Date.now() - started < 15000, `${count} inventory rows are checked in a controlled time.`);
}

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const ui = [
  "app/account/bulk/bulk-centre.tsx",
  "app/account/bulk/inventory-manage.tsx",
  "app/account/inventory/page.tsx"
].map((file) => readFileSync(`${root}/${file}`, "utf8")).join("\n");
assert(ui.includes("Export inventory") && ui.includes("Update inventory") && ui.includes("Bulk edit") && ui.includes("Update history"), "The Bulk Upload Centre and Inventory page include the inventory actions.");
assert(!/ebay|tcgplayer|cardmarket|shopify|whatnot|card uploader|neosatoshi/i.test(ui), "The inventory pages do not name another business.");
assert(readFileSync(`${root}/app/account/inventory/page.tsx`, "utf8").includes("Nothing is automatically published") && readFileSync(`${root}/app/account/inventory/page.tsx`, "utf8").includes("without creating duplicate listings") && readFileSync(`${root}/app/account/inventory/page.tsx`, "utf8").includes("record keeping or bulk editing"), "The Inventory page distinguishes importing, updating and exporting inventory.");
assert(readFileSync(`${root}/app/account/bulk/bulk-centre.tsx`, "utf8").includes("tabFromSearch") && readFileSync(`${root}/app/account/inventory/page.tsx`, "utf8").includes("/account/bulk?tab=update"), "Each inventory action opens the matching Bulk Upload Centre section.");
assert(readFileSync(`${root}/lib/inventory-store.ts`, "utf8").includes("already being saved"), "A second confirmation is refused while the first is saving.");
assert(readFileSync(`${root}/supabase/inventory-manage.sql`, "utf8").includes("inventory_update_jobs") && !/update\s+public\.(products|orders|catalogue_cards|shop_settings)/i.test(readFileSync(`${root}/supabase/inventory-manage.sql`, "utf8")), "The inventory migration does not change existing shop records.");
assert(readFileSync(`${root}/lib/sealed.ts`, "utf8").includes("SEALED_TRADING_OPEN = false"), "Sealed sales stay closed.");
assert(readFileSync(`${root}/app/account/inventory/page.tsx`, "utf8").includes("Total inventory asking value") && readFileSync(`${root}/app/account/inventory/page.tsx`, "utf8").includes("Clear filters") && readFileSync(`${root}/app/account/inventory/page.tsx`, "utf8").includes("Shop settings"), "The Inventory page shows asking value, clear filters and shop settings.");
assert(readFileSync(`${root}/app/api/account/inventory/route.ts`, "utf8").includes("view\") === \"dashboard\"") && readFileSync(`${root}/lib/inventory-dashboard.ts`, "utf8").includes("askingPence"), "Inventory totals stay on the seller inventory API.");

console.log("inventory manage checks passed");
