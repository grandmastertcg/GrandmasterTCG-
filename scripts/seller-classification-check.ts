import { checkoutSellerBusiness, classifySeller, listingMatchesShop, listingSellerPhrase, sellerKindLabel, supportSellerType } from "../lib/seller-classification";
import { sellerRateBps } from "../lib/commission";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const privateShop = classifySeller({
  profileBusiness: false,
  listingFlags: [false],
  profileIdentity: { legalName: "Hidden Name", address: "Hidden Address", contact: "hidden@example.invalid" },
  listingIdentities: [{ legalName: "Hidden Name", address: "Hidden Address", contact: "hidden@example.invalid" }]
});
assert(privateShop.kind === "private" && privateShop.business === false, "A private profile stays a private seller.");
assert(privateShop.legalName === null && privateShop.address === null && privateShop.contact === null, "A private seller does not publish identity details.");

const businessShop = classifySeller({
  profileBusiness: true,
  listingFlags: [true],
  profileIdentity: { legalName: "Example Cards Ltd", address: "1 Market Street", contact: "trade@example.invalid" }
});
assert(businessShop.kind === "business" && businessShop.legalName === "Example Cards Ltd", "A business profile keeps the saved legal name.");

const listingOnly = classifySeller({
  profileBusiness: null,
  listingFlags: [true, true],
  listingIdentities: [
    { legalName: "Example Cards Ltd", address: "1 Market Street", contact: "trade@example.invalid" },
    { legalName: "Example Cards Ltd", address: "1 Market Street", contact: "trade@example.invalid" }
  ]
});
assert(listingOnly.kind === "business" && listingOnly.source === "listings", "Unanimous business listings classify the shop when no profile exists.");
assert(listingOnly.address === "1 Market Street", "Existing listing identity can be used when the profile is missing.");

const pending = classifySeller({ profileBusiness: true, listingFlags: [true] });
assert(pending.kind === "business", "A pending business check does not change the legal classification.");
assert(sellerRateBps({ sellerBusiness: pending.business, discountedApproved: false, privateBps: 350, businessBps: 350 }) === 350, "A pending business seller stays on the live 3.5% rate.");
assert(sellerRateBps({ sellerBusiness: true, discountedApproved: false, privateBps: 500, businessBps: 400 }) === 500, "Discount approval stays separate from legal classification.");

const conflict = classifySeller({
  profileBusiness: false,
  listingFlags: [true],
  listingIdentities: [{ legalName: "Example Cards Ltd", address: "1 Market Street", contact: "trade@example.invalid" }]
});
assert(conflict.kind === "private" && conflict.conflict === true, "A saved private profile remains the shop classification when a listing disagrees.");
assert(conflict.address === null, "A conflicting business address is not published for a private shop.");
assert(checkoutSellerBusiness(conflict.kind) === false, "Checkout uses the private shop classification when a listing disagrees.");
assert(sellerRateBps({ sellerBusiness: checkoutSellerBusiness(conflict.kind), discountedApproved: true, privateBps: 500, businessBps: 400 }) === 500, "A discount approval does not turn a conflicting private shop into a business checkout.");

const mixedListings = classifySeller({ profileBusiness: null, listingFlags: [true, false] });
assert(mixedListings.kind === "unresolved" && mixedListings.conflict === true, "Listings that disagree stay unresolved when no profile exists.");
assert(checkoutSellerBusiness(mixedListings.kind) === false, "An unresolved shop is not treated as a business checkout.");
assert(sellerKindLabel("unresolved", "Example Shop") === "Seller type not confirmed", "An unresolved shop is not labelled private or business.");
assert(checkoutSellerBusiness(businessShop.kind) === true, "A confirmed business shop stays a business checkout.");
assert(sellerRateBps({ sellerBusiness: true, discountedApproved: true, privateBps: 350, businessBps: 350 }) === 350, "An approved business seller stays on the live 3.5% rate while proposed rates are unpublished.");
assert(listingSellerPhrase("business", "Example Shop") === ", a business seller", "A business listing uses the shared phrase.");
assert(listingMatchesShop("private", false) && !listingMatchesShop("private", true), "A private shop refuses a new business listing.");
assert(listingMatchesShop("business", true) && !listingMatchesShop("business", false), "A business shop refuses a new private listing.");
assert(listingMatchesShop("unresolved", true) && listingMatchesShop("unresolved", false), "An unresolved shop can still choose a listing type.");
assert(supportSellerType("private", "profile") === "Private seller", "Support uses the shared private classification.");
assert(supportSellerType("business", "listings") === "Business", "Support uses a listing-only business classification.");
assert(supportSellerType("unresolved", "listings") === "Seller type not confirmed", "Support does not invent a type for mixed listings.");
assert(supportSellerType("unresolved", "none") === "No shop profile", "Support keeps no-profile wording when there is no shop record.");
assert(sellerRateBps({ sellerBusiness: true, discountedApproved: false, privateBps: 500, businessBps: 400 }) === 500, "Legal business classification stays separate from discount approval.");
assert(sellerRateBps({ sellerBusiness: checkoutSellerBusiness("unresolved"), discountedApproved: true, privateBps: 500, businessBps: 400 }) === 500, "An unresolved classification cannot take a business discount.");
assert(sellerRateBps({ sellerBusiness: checkoutSellerBusiness(null), discountedApproved: true, privateBps: 500, businessBps: 400 }) === 500, "A missing classification cannot take a business discount.");
assert(classifySeller({ profileBusiness: true, listingFlags: [true], listingIdentities: [{ legalName: null, address: null, contact: null }] }).legalName === null, "Missing business details are not invented.");

console.log("seller-classification-check passed");
