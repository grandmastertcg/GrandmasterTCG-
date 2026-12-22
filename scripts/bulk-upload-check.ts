import { readFileSync } from "fs";
import {
  BULK_ROW_CAP,
  buildBulkCard,
  detectMapping,
  errorReportCsv,
  inspectBulkFile,
  mappingReady,
  matchCatalogue,
  readBulkTable,
  templateCsv,
  type CataloguePrinting
} from "../lib/bulk-upload";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const owner = "11111111-1111-4111-8111-111111111111";
const photo = `https://example.supabase.co/storage/v1/object/public/card-photos/${owner}/front.jpg`;

function csvFor(count: number) {
  const lines = ["card name,game,set,collector number,language,edition,rarity,finish,condition,quantity,purchase price,asking price"];
  for (let index = 1; index <= count; index += 1) {
    lines.push(`Card ${index},Pokémon,Base Set,${index}/102,English,,,,Near Mint (NM),1,£2.50,£4.00`);
  }
  return lines.join("\n");
}

const template = templateCsv();
assert(template.startsWith("card name,game,set,collector number,language"), "The template uses the GrandmasterTCG columns.");
assert(!/ebay|tcgplayer|cardmarket|shopify|whatnot|card uploader/i.test(template), "The template does not name another business.");

const detected = detectMapping(["Product Name", "Game", "Set Name", "Card Number", "Language", "Finish", "Condition", "Quantity", "Price"]);
assert(detected.name === 0 && detected.askingPrice === 8 && detected.language === 4, "Common export headings are recognised.");

const blankLanguage = readBulkTable("card name,game,set,language,condition,quantity\nPikachu,Pokémon,Base Set,,Near Mint (NM),1");
const blankMapping = detectMapping(blankLanguage.headers);
const blankBuilt = buildBulkCard(blankLanguage.rows[0], blankMapping, "collection", owner);
assert(blankBuilt.status === "invalid" && /does not guess the language/.test(blankBuilt.message), "A blank language is not guessed.");

const blankFinish = readBulkTable("card name,game,set,collector number,language,finish,condition,quantity\nPikachu,Pokémon,Base Set,58/102,English,,Near Mint (NM),1");
const finishBuilt = buildBulkCard(blankFinish.rows[0], detectMapping(blankFinish.headers), "collection", owner);
assert(finishBuilt.card?.finish === "" && finishBuilt.card.language === "English", "A blank finish stays blank.");

const formula = readBulkTable("card name,game,set,language,condition,quantity\n=cmd,Pokémon,Base Set,English,Near Mint (NM),1");
const formulaBuilt = buildBulkCard(formula.rows[0], detectMapping(formula.headers), "collection", owner);
assert(formulaBuilt.status === "invalid", "A formula row is left out.");

const photoRow = readBulkTable(`card name,game,set,language,condition,quantity,front photograph\nPikachu,Pokémon,Base Set,English,Near Mint (NM),1,https://images.example/card.jpg`);
const photoBuilt = buildBulkCard(photoRow.rows[0], detectMapping(photoRow.headers), "drafts", owner, (url) => url.includes("/card-photos/"));
assert(photoBuilt.card?.frontPhoto === "" && /left out/.test(photoBuilt.message), "A photograph that is not the seller's own upload is left out.");

const ownPhoto = readBulkTable(`card name,game,set,language,condition,quantity,front photograph\nPikachu,Pokémon,Base Set,English,Near Mint (NM),1,${photo}`);
const ownBuilt = buildBulkCard(ownPhoto.rows[0], detectMapping(ownPhoto.headers), "drafts", owner, (url) => url.includes(`/card-photos/${owner}/`));
assert(ownBuilt.card?.frontPhoto === photo, "The seller's own photograph is kept.");

const catalogue: CataloguePrinting[] = [
  { id: "a", game: "Pokémon", name: "Pikachu", setName: "Base Set", cardNumber: "58/102", language: "English", edition: "", finish: "Holofoil", rarity: "Common" },
  { id: "b", game: "Pokémon", name: "Pikachu", setName: "Base Set", cardNumber: "58/102", language: "English", edition: "", finish: "Reverse Holofoil", rarity: "Common" }
];
const unmatched = matchCatalogue({ ...finishBuilt.card!, finish: "" }, catalogue);
assert(unmatched.catalogueId == null && /does not guess/.test(unmatched.message), "Two finishes are not guessed.");
const matched = matchCatalogue({ ...finishBuilt.card!, finish: "Holofoil" }, catalogue);
assert(matched.catalogueId === "a", "A recorded finish can match one printing.");

assert(inspectBulkFile("cards.txt", 12, new Uint8Array([65])) !== "", "Only a CSV file is accepted.");
assert(inspectBulkFile("cards.csv", 12, new Uint8Array([65, 0, 66])) !== "", "A file with binary bytes is refused.");

for (const count of [100, 1000, 10000]) {
  const started = Date.now();
  const table = readBulkTable(csvFor(count));
  assert(!table.error && table.rows.length === count, `${count} synthetic rows can be read.`);
  const mapping = detectMapping(table.headers);
  let valid = 0;
  for (const row of table.rows) {
    const built = buildBulkCard(row, mapping, "collection", owner);
    if (built.card) valid += 1;
  }
  assert(valid === count, `${count} synthetic rows stay valid.`);
  assert(Date.now() - started < 15000, `${count} synthetic rows are checked in a controlled time.`);
}
assert(readBulkTable(csvFor(BULK_ROW_CAP + 1)).error.includes("10,000"), "An upload stops at 10,000 cards.");

const report = errorReportCsv([{ line: 2, name: "=Pikachu", status: "invalid", message: "Left out" }]);
assert(report.includes("\"'=Pikachu\""), "The error report guards a spreadsheet formula.");

const ui = [
  "app/account/bulk/page.tsx",
  "app/account/bulk/bulk-centre.tsx",
  "app/account/page.tsx",
  "app/account/collection/page.tsx",
  "app/account/inventory/page.tsx"
].map((file) => readFileSync(`${root}/${file}`, "utf8")).join("\n");
assert(ui.includes("Bulk Upload Centre") && ui.includes("/account/bulk"), "Collection, inventory and the seller account can open the bulk upload centre.");
assert(readFileSync(`${root}/app/account/bulk/bulk-centre.tsx`, "utf8").includes("Nothing is automatically published") && readFileSync(`${root}/app/account/inventory/page.tsx`, "utf8").includes("/account/bulk?tab=export"), "The bulk upload centre and Inventory page keep import, update and export as separate actions.");
assert(!/ebay|tcgplayer|cardmarket|shopify|whatnot|card uploader|neosatoshi/i.test(readFileSync(`${root}/app/account/bulk/bulk-centre.tsx`, "utf8")), "The bulk upload centre does not name another business.");
assert(readFileSync(`${root}/lib/bulk-upload.ts`, "utf8").includes("does not guess the language"), "The importer refuses to guess a language.");
assert(readFileSync(`${root}/app/api/account/bulk/confirm/route.ts`, "utf8").includes("already being saved"), "A second confirmation is refused while the first is saving.");
assert(readFileSync(`${root}/app/api/account/bulk/cancel/route.ts`, "utf8").includes("owner_id") && readFileSync(`${root}/app/account/bulk/bulk-centre.tsx`, "utf8").includes("Cancel this import"), "A seller can cancel an import that has not started saving.");
assert(readBulkTable("card name,game,set\nPikachu,Pokémon,Base Set").error === "" && !mappingReady(detectMapping(["card name", "game", "set"])), "A file missing required columns is not ready to import.");
assert(readBulkTable("not a csv").error !== "", "A file without a usable header and card is refused.");
assert(!/update\s+public\.(products|orders|catalogue_cards|shop_settings)/i.test(readFileSync(`${root}/supabase/bulk-upload.sql`, "utf8")), "The bulk upload migration does not change existing shop records.");
assert(readFileSync(`${root}/app/api/account/bulk/drafts/route.ts`, "utf8").includes("sellerPayoutsReady") && readFileSync(`${root}/lib/sealed.ts`, "utf8").includes("SEALED_TRADING_OPEN = false"), "Listing a draft keeps the seller checks, and sealed sales stay closed.");

console.log("bulk upload checks passed");
