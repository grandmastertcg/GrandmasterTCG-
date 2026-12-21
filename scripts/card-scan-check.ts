import { readFileSync } from "fs";
import { CAMERA_CONSTRAINTS, CAMERA_FALLBACK, authorisedScanImage, cameraFailure, collectionPayload, duplicateOf, finishOptions, knownFinish, listingDraft, normaliseScanQuery, penceFromPounds, rankMatches, readCardText, type ConfirmedScan, type ScanMatch } from "../lib/card-scan";
import { EXTERNAL_MARKET_PRICES_ENABLED } from "../lib/scan-prices";
import { cardCrop, cropRaster, fittedSize, rotateRaster, scanImageError } from "../lib/scan-image";
import { EXTERNAL_CARD_RECOGNITION_ENABLED } from "../lib/scan-provider";
import { OCR_FILES } from "../lib/scan-ocr";
import { RATE_RULES } from "../lib/rate-limit";
import { SCRYFALL_CATALOGUE_USE_PERMITTED } from "../lib/scryfall";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function card(partial: Partial<ConfirmedScan> = {}): ConfirmedScan {
  return {
    catalogueId: null,
    game: "Pokémon",
    name: "Pikachu",
    setName: "Destined Rivals",
    cardNumber: "25/102",
    language: "English",
    edition: "Unlimited",
    finish: "Holofoil",
    rarity: "",
    quantity: 1,
    condition: "Near Mint (NM)",
    purchasePence: null,
    notes: "",
    confirmed: true,
    ...partial
  };
}

function match(partial: Partial<ScanMatch> = {}): ScanMatch {
  return {
    catalogueId: "041b9c20-95a3-40eb-9f27-1887001a5a02",
    source: "catalogue",
    game: "Pokémon",
    name: "Pikachu",
    setName: "Destined Rivals",
    cardNumber: "25/102",
    language: "English",
    edition: "Unlimited",
    finish: "Holofoil",
    ...partial
  };
}

const english = readCardText("POKEMON\nPIKACHU\n25/102\nHP 60");
assert(english.name === "PIKACHU" && english.cardNumber === "25/102" && english.game === "Pokémon" && english.setName === "" && english.edition === "" && english.finish === "" && english.language === "", "English card text keeps the name and number and does not invent the set, edition, finish, language or condition.");
assert(english.warnings.some((warning) => /does not authenticate/.test(warning)) && !JSON.stringify(english).includes("Near Mint"), "A reading does not authenticate the card or assign Near Mint.");

const french = readCardText("Pokémon\nPikachu\n4/102");
assert(french.cardNumber === "4/102" && french.cardNumber !== english.cardNumber, "A different collector number stays different.");
const japanese = readCardText("ピカチュウ\n025/198");
assert(japanese.language === "Japanese" && japanese.cardNumber === "025/198", "Japanese script is not labelled English.");
const missing = readCardText("bright glare");
assert(missing.name === "" && missing.cardNumber === "" && missing.setName === "", "Missing card text stays blank.");

const similar = rankMatches({ name: "Pikachu", cardNumber: "" }, [match(), match({ name: "Pikachu V", cardNumber: "26/102", catalogueId: null, source: "tcgdex", finish: "" })]);
assert(similar.uncertain && similar.ranked.length === 2, "Similar names stay as separate possible matches.");
const numbered = rankMatches({ name: "Pikachu", cardNumber: "25/102" }, [match(), match({ name: "Pikachu", cardNumber: "4/102", catalogueId: null, source: "tcgdex" })]);
assert(!numbered.uncertain && numbered.ranked[0].match.cardNumber === "25/102", "The matching collector number is preferred.");
const twoSets = rankMatches({ name: "Pikachu", cardNumber: "25/102" }, [match({ setName: "Destined Rivals" }), match({ setName: "Base Set", catalogueId: null, source: "tcgdex" })]);
assert(twoSets.uncertain && /several sets or printings/i.test(twoSets.reason), "The same name and number in more than one set stays unconfirmed.");
const finishes = rankMatches({ name: "Pikachu", cardNumber: "25/102" }, [match({ finish: "Holofoil" }), match({ finish: "Reverse Holofoil", catalogueId: null, source: "tcgdex" })]);
assert(finishes.uncertain, "A holographic and a reverse holographic printing stay separate.");
const wrong = rankMatches({ name: "Yanma", cardNumber: "2/182" }, [match()]);
assert(wrong.uncertain && wrong.ranked.length === 0, "An incorrect name and number is not forced onto another card.");

const confirmed = collectionPayload(card());
assert(!("error" in confirmed) && confirmed.body.action === "create" && confirmed.body.condition === "Near Mint (NM)", "A confirmed card can be added to the collection.");
assert("error" in collectionPayload(card({ confirmed: false })) && "error" in collectionPayload(card({ condition: "" })), "An unconfirmed card, or a card with no condition, is not saved.");
const draft = listingDraft(card({ catalogueId: "not-a-catalogue-id" }));
assert(!("error" in draft) && draft.draft.purpose === "listing" && draft.draft.catalogueId === "" && !("image" in draft.draft), "A listing draft drops an unverified catalogue id and does not carry a photograph.");
assert(duplicateOf(card(), [card()]) && !duplicateOf(card(), [card({ finish: "Reverse Holofoil" })]), "The same printing is a duplicate, and a different finish is not.");
assert("error" in normaliseScanQuery({ game: "Pokémon", provider: "scryfall", name: "Pikachu" }) && !SCRYFALL_CATALOGUE_USE_PERMITTED, "Scryfall stays disconnected from the scanner.");
assert(!("error" in normaliseScanQuery({ game: "Magic: The Gathering", name: "Bolt", language: "" })), "A manual game can be searched without a provider.");

assert(CAMERA_CONSTRAINTS.audio === false && CAMERA_FALLBACK.audio === false && !("audio" in CAMERA_CONSTRAINTS && CAMERA_CONSTRAINTS.audio), "The camera request does not ask for a microphone.");
assert(/upload a photograph/.test(cameraFailure("NotAllowedError")), "A denied camera permission leaves the photograph and typing paths open.");
assert(scanImageError(9 * 1024 * 1024).includes("8 MB") && scanImageError(1000) === "", "Photographs over 8 MB are refused.");
assert(fittedSize(3200, 1600).width === 1600 && fittedSize(800, 400).width === 800, "Large photographs are reduced and smaller ones keep their size.");
const frame = cardCrop(1000, 1000);
assert(frame.width > 0 && frame.height > frame.width && frame.left >= 0 && frame.top >= 0 && frame.left + frame.width <= 100 && frame.top + frame.height <= 100, "The crop frame stays inside the photograph and has a card shape.");
const pixel = { width: 2, height: 1, rgba: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]) };
const turned = rotateRaster(pixel, 1);
assert(turned.width === 1 && turned.height === 2 && turned.rgba[0] === 1 && turned.rgba[4] === 5, "Rotation keeps both pixels in the turned image.");
const cropped = cropRaster({ width: 2, height: 2, rgba: Uint8Array.from([1, 0, 0, 1, 2, 0, 0, 1, 3, 0, 0, 1, 4, 0, 0, 1]) }, { left: 1, top: 0, width: 1, height: 2 });
assert(cropped.width === 1 && cropped.height === 2 && cropped.rgba[0] === 2 && cropped.rgba[4] === 4, "Cropping keeps only the selected pixels.");

const route = readFileSync(`${root}/app/api/account/scan/route.ts`, "utf8");
const scanner = readFileSync(`${root}/app/account/scan/scanner.tsx`, "utf8");
const ocr = readFileSync(`${root}/lib/scan-ocr.ts`, "utf8");
const home = readFileSync(`${root}/app/home-market.tsx`, "utf8");
assert(route.includes("userFromRequest") && route.includes("scan-search") && route.includes('card.provider === "tcgdex"') && !route.includes("catalogue/import") && !route.includes('.from("products")'), "Scan search is signed in, rate limited, and does not import cards or create listings.");
assert(scanner.includes("I confirm this printing") && scanner.includes("Prepare a listing") && scanner.includes("Add to my collection") && scanner.includes("audio: false") === false, "The scanner asks for confirmation before collection or listing.");
assert(scanner.includes("Use camera") && scanner.includes("Upload a photograph") && scanner.includes("Fit the card inside the frame") && !scanner.includes("Crop left"), "The scanner offers the camera and a photograph, and it does not ask for crop percentages.");
assert(scanner.includes("Leave this blank if you are not sure") && scanner.includes("does not choose normal, holo or reverse holo"), "The scanner leaves the finish blank when it is uncertain.");
assert(scanner.includes("Find matching cards") && scanner.includes("Scan next card") && scanner.includes("Submit for review") && scanner.includes("EXTERNAL_MARKET_PRICES_ENABLED ? (") && scanner.includes("does not invent a price"), "The scanner keeps market prices hidden until a licensed source is connected, and it does not invent a price.");
const pounds = penceFromPounds("£2.50");
const blankPrice = penceFromPounds("");
assert("pence" in pounds && pounds.pence === 250 && "pence" in blankPrice && blankPrice.pence === null && "error" in penceFromPounds("2.555"), "A purchase price is stored as whole pence and an incomplete amount is refused.");
assert(knownFinish("Pokémon", "") === "" && knownFinish("Pokémon", "Reverse Holo") === "Reverse Holofoil" && finishOptions("Pokémon").some((option) => option.label === "Holo") && !finishOptions("Magic: The Gathering").some((option) => option.label === "Holo"), "A blank finish stays blank, and finish choices follow the game.");
assert(authorisedScanImage("https://assets.tcgdex.net/en/card.png") === null && authorisedScanImage("https://cards.scryfall.io/normal.jpg") === null, "Unlicensed catalogue artwork is not shown on a match.");
const prices = readFileSync(`${root}/lib/scan-prices.ts`, "utf8");
assert(EXTERNAL_MARKET_PRICES_ENABLED === false && !prices.includes("fetch(") && !prices.includes("https://"), "Market prices stay switched off and have no service address.");
const provider = readFileSync(`${root}/lib/scan-provider.ts`, "utf8");
assert(EXTERNAL_CARD_RECOGNITION_ENABLED === false && provider.includes("neosatoshi") && !provider.includes("fetch(") && !provider.includes("https://"), "External card recognition stays switched off and has no service address.");
assert(!scanner.includes("Near Mint (NM)") || scanner.includes("Choose a condition"), "The scanner does not preselect Near Mint.");
assert(ocr.includes(OCR_FILES.workerPath) && ocr.includes("workerBlobURL: false") && !ocr.includes("cdn.jsdelivr.net"), "The text reader uses the local worker and does not point at a CDN.");
assert(!home.includes("tesseract") && !home.includes("scan-ocr"), "The marketplace homepage does not load the scanner.");
assert(RATE_RULES["scan-search"].limit === 30 && RATE_RULES["scan-search"].scope === "user", "Scanner searches use their own signed-in limit.");
assert(readFileSync(`${root}/app/api/account/listings/route.ts`, "utf8").includes("Choose a condition."), "A listing still requires a condition chosen by the seller.");

console.log("card scan checks passed");
