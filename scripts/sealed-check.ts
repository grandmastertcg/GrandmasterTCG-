import { readFileSync } from "node:fs";
import { commissionOnBasket, MAX_CARD_PENCE } from "../lib/commission";
import { groupKeyFor, isSealedListing } from "../lib/market-query";
import { quoteLines, sameRequestedCard, type RequestedCard } from "../lib/basket-optimise";
import { SEALED_TRADING_OPEN, isSealedCondition, readSealedDraft, sealedIdentityKey, sealedListingIsGraded, sealedProposalIssues, sealedPurchaseBlocked } from "../lib/sealed";
import { COMMERCIAL_TRADING_OPEN } from "../lib/trading";
import { previewSealedCsv } from "../lib/sealed-import";
import { allocateActualCardFee } from "../lib/loss-prevention";
import { parcelProceedsStillExposed, parcelReserveOverlap, parcelTailPence } from "../lib/risk-controls";
import { parcelQuote, postageForPackage } from "../lib/shipping";

let failed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failed += 1;
    console.log(`FAIL ${name}`);
    return;
  }
  console.log(`PASS ${name}`);
}

const card = parcelQuote([{ quantity: 1, unitPricePence: 500, graded: false, cardsInListing: 1 }]);
check("one raw card stays large letter £2.90", card.pence === 290 && card.outside !== true);

const thin = parcelQuote([{ quantity: 1, unitPricePence: 500, pack: { lengthMm: 140, widthMm: 90, heightMm: 15, grams: 40 } }]);
check("a pack inside large-letter limits stays £2.90", thin.pence === 290 && postageForPackage({ lengthMm: 140, widthMm: 90, heightMm: 15, grams: 40 })?.id === "large-letter");

const box = parcelQuote([{ quantity: 1, unitPricePence: 900, pack: { lengthMm: 140, widthMm: 140, heightMm: 40, grams: 200 } }]);
check("a box deeper than 25mm uses the existing small-parcel price", box.pence === 375 && box.outside !== true);

const twoKilo = parcelQuote([{ quantity: 1, unitPricePence: 2000, pack: { lengthMm: 500, widthMm: 400, heightMm: 200, grams: 1500 } }]);
check("a parcel past the small-parcel size uses the existing 2kg medium price", twoKilo.pence === 570);
const medium = parcelQuote([{ quantity: 1, unitPricePence: 2000, pack: { lengthMm: 400, widthMm: 300, heightMm: 200, grams: 3000 } }]);
check("a 3kg package uses the existing 10kg medium price", medium.pence === 755);

const outside = parcelQuote([{ quantity: 1, unitPricePence: 2000, pack: { lengthMm: 700, widthMm: 500, heightMm: 500, grams: 12000 } }]);
check("a package over 10kg is refused instead of given a new price", outside.outside === true && outside.pence === 0);

check("factory sealed is not treated as a graded slab", sealedListingIsGraded("Factory sealed") === false && isSealedCondition("Factory sealed"));
check("packaging damaged is not treated as a graded slab", sealedListingIsGraded("Packaging damaged") === false);
check("an unknown card condition is still treated as graded", sealedListingIsGraded("Slab") === true);
check("near mint is not treated as graded", sealedListingIsGraded("Near Mint (NM)") === false);

const first = readSealedDraft({ name: "Local postage check", game: "Other", setName: "Local set", language: "English", edition: "", kind: "booster-pack", manufacturer: "Local maker", lengthMm: 140, widthMm: 90, heightMm: 15, grams: 40 });
const second = readSealedDraft({ name: " local   postage check ", game: "Other", setName: "Local set", language: "English", edition: "", kind: "booster-pack", manufacturer: "Local maker", lengthMm: 140, widthMm: 90, heightMm: 15, grams: 40 });
check("the same sealed identity is one catalogue product", "draft" in first && "draft" in second && sealedIdentityKey(first.draft) === sealedIdentityKey(second.draft));
const tooBig = readSealedDraft({ name: "Too big", game: "Other", setName: "Local set", language: "English", kind: "sealed-case", manufacturer: "Local maker", lengthMm: 800, widthMm: 500, heightMm: 500, grams: 15000 });
check("an unpackable proposal is rejected", "error" in tooBig);
const blankOptional = readSealedDraft({ name: "Local postage check", game: "Other", setName: "Local set", language: "English", edition: "", kind: "booster-pack", releaseDate: "", barcode: "", manufacturer: "Local maker", lengthMm: 140, widthMm: 90, heightMm: 15, grams: 40 });
check("optional sealed facts can stay blank", "draft" in blankOptional && blankOptional.draft.edition === "" && blankOptional.draft.barcode == null && blankOptional.draft.releaseDate == null);
const missingName = sealedProposalIssues({ name: "", game: "Other", setName: "Local set", language: "English", kind: "booster-pack", manufacturer: "Local maker", lengthMm: 140, widthMm: 90, heightMm: 15, grams: 40 });
check("a missing product name is highlighted", missingName.some((item) => item.field === "name"));
const photoWithoutRight = sealedProposalIssues({ name: "Local postage check", game: "Other", setName: "Local set", language: "English", kind: "booster-pack", manufacturer: "Local maker", lengthMm: 140, widthMm: 90, heightMm: 15, grams: 40, imageUrl: "https://example.test/photo.jpg", imageRight: false });
check("a photograph without permission is highlighted", photoWithoutRight.some((item) => item.field === "imageRight"));
const sellerPage = readFileSync("app/account/sealed/page.tsx", "utf8");
check("the sealed seller page uses three proposal stages", sellerPage.includes("Product identification") && sellerPage.includes("Package details") && sellerPage.includes("Review and submit"));
check("the sealed seller page searches the catalogue before a proposal", sellerPage.includes("Search the sealed catalogue") && sellerPage.includes("/api/sealed"));
check("the sealed seller page keeps selling closed in the listing form", sellerPage.includes("SEALED_TRADING_OPEN"));

const sealedOffer = { id: "11111111-1111-4111-8111-111111111111", name: "Local postage check", game: "Other", set_name: "Local set", condition: "Factory sealed", price_pence: 1000, image_url: null, stock: 2, sealed_product_id: "22222222-2222-4222-8222-222222222222" };
check("sellers of one sealed product group together", groupKeyFor(sealedOffer).startsWith("sealed:"));
check("a card printing still groups by its catalogue card", groupKeyFor({ id: "a", name: "Pikachu", game: "Pokémon", set_name: "Local set", condition: "Near Mint (NM)", price_pence: 100, image_url: null, stock: 1, catalogue_id: "card-1", catalogue_language: "English", language: "English" }) === "card:card-1");
check("a factory-sealed listing is sealed", isSealedListing({ condition: "Factory sealed" }));
check("a near mint card is not sealed by its condition", isSealedListing({ name: "Pikachu", condition: "Near Mint (NM)" }) === false);

const base: RequestedCard = { id: "1", game: "Other", setName: "Local set", cardNumber: "", language: "English", condition: "Factory sealed", edition: "", finish: "", productType: "", grader: "", grade: "", bundleSize: 1, catalogueId: null, catalogueVerified: false, sealedProductId: "same-product" };
check("two sellers of the same sealed product can fill one basket line", sameRequestedCard(base, { ...base, id: "2" }));
check("packaging damaged does not replace factory sealed", sameRequestedCard(base, { ...base, id: "3", condition: "Packaging damaged" }) === false);
check("a sealed product does not match an individual card", sameRequestedCard(base, { ...base, id: "4", condition: "Near Mint (NM)", sealedProductId: null }) === false);

const basket = quoteLines([{ productId: "1", sellerId: "seller", sellerName: "Seller", name: "Local postage check", quantity: 2, unitPricePence: 1000, stock: 2, graded: false, cardsInListing: 1, postageSize: null, condition: "Factory sealed", language: "English", imageUrl: null, backImageUrl: null, pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 500 } }]);
check("two boxes include a mailer and an outer carton, so they are not a small parcel", basket.postagePence === 570 && basket.cardPence === 2000 && basket.unpriced !== true);
const boundary = parcelQuote([{ quantity: 1, unitPricePence: 1000, pack: { lengthMm: 200, widthMm: 200, heightMm: 160, grams: 2000 } }]);
check("a box that fills the small-parcel limit is priced for the mailer and the extra grams", boundary.pence === 755 && boundary.outside !== true);
const rigid = parcelQuote([{ quantity: 2, unitPricePence: 1000, pack: { lengthMm: 400, widthMm: 300, heightMm: 20, grams: 200, stackable: false } }]);
check("two products that cannot be stacked are refused when side by side exceeds the priced sizes", rigid.outside === true && rigid.pence === 0);
const heavyValue = parcelQuote([{ quantity: 1, unitPricePence: 8000, pack: { lengthMm: 200, widthMm: 200, heightMm: 40, grams: 1500 } }]);
check("a 1.5kg parcel over £75 uses the existing 2kg Special Delivery price", heavyValue.insured === true && heavyValue.pence === 1655);
const uncovered = parcelQuote([{ quantity: 2, unitPricePence: 150000, pack: { lengthMm: 100, widthMm: 100, heightMm: 40, grams: 200 } }]);
check("goods above the £2,500 compensation limit are refused", uncovered.outside === true && uncovered.pence === 0);
const measured = parcelQuote([{ quantity: 1, unitPricePence: 1000, pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 400, verifiedLengthMm: 190, verifiedWidthMm: 190, verifiedHeightMm: 70, verifiedGrams: 300 } }]);
const larger = parcelQuote([{ quantity: 1, unitPricePence: 1000, pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 400, verifiedLengthMm: 500, verifiedWidthMm: 400, verifiedHeightMm: 200, verifiedGrams: 1800 } }]);
check("a seller measurement smaller than the product does not lower the postage", measured.pence === parcelQuote([{ quantity: 1, unitPricePence: 1000, pack: { lengthMm: 200, widthMm: 200, heightMm: 80, grams: 400 } }]).pence);
check("a larger verified parcel uses the larger existing band", larger.pence === 570 && larger.outside !== true);
const firstFee = allocateActualCardFee(150, [{ proceedsPence: 2498, commissionPence: 77, allocatedFeePence: null }, { proceedsPence: 1822, commissionPence: 53, allocatedFeePence: null }]);
const secondFee = allocateActualCardFee(150, firstFee.map((parcel, index) => ({ proceedsPence: parcel.proceedsPence, commissionPence: index === 0 ? 77 : 53, allocatedFeePence: parcel.feePence })));
check("the card fee is split once and a second pass deducts nothing", firstFee.reduce((sum, parcel) => sum + parcel.deductedNow, 0) === 150 && secondFee.every((parcel) => parcel.deductedNow === 0));
const exposed = { refunded: false, paidOut: true, openDispute: false, reversalFailed: false, withinWindow: true, disputeFeeRecorded: true, proceedsPence: 2498, stripeFeePence: 80, recoveredPence: 500 };
check("recovered proceeds are removed once and are not added again as a reserve", parcelTailPence(exposed) === 2498 - 500 + 80 && parcelReserveOverlap(exposed) === parcelProceedsStillExposed(exposed) && parcelTailPence(exposed) === parcelProceedsStillExposed(exposed) + 80);
const csv = previewSealedCsv("name,game,set_name,language,edition,product_kind,release_date,barcode,manufacturer,length_mm,width_mm,height_mm,weight_g,stackable,photograph_file,photograph_rights,source_note\nLocal import box,Other,Local set,English,,booster-box,,12345678,Local maker,200,200,80,500,yes,local.jpg,Shop photograph,Measured by the shop\nLocal import box,Other,Local set,English,,booster-box,,12345678,Local maker,200,200,80,500,yes,https://example.test/a.jpg,Copied,Measured by the shop\n", []);
check("a catalogue preview accepts one checked row and rejects a copied photograph", csv[0]?.status === "ready" && csv[1]?.status === "invalid");
check("sealed selling and buying stay closed", SEALED_TRADING_OPEN === false);
check("commercial trading stays closed", COMMERCIAL_TRADING_OPEN === false);
check("a factory-sealed product cannot be purchased while trading is closed", sealedPurchaseBlocked({ condition: "Factory sealed" }) && sealedPurchaseBlocked({ condition: "Near Mint (NM)", sealed_product_id: "22222222-2222-4222-8222-222222222222" }));
check("a near mint card is not blocked by the sealed gate", sealedPurchaseBlocked({ condition: "Near Mint (NM)" }) === false);
check("commission on £20 of goods stays 70 pence", commissionOnBasket(2000) === 70);
check("the £2,500 listing ceiling is unchanged", MAX_CARD_PENCE === 250000);

if (failed) {
  console.log(`sealed-check-failed ${failed}`);
  process.exit(1);
}
console.log("sealed-check-ok");
