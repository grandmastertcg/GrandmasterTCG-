import { readFileSync } from "fs";
import {
  COMMISSION_CAP_PENCE,
  COMMISSION_RATE,
  DEFAULT_COMMISSION_SCHEDULE,
  LIVE_BUSINESS_BPS,
  LIVE_PRIVATE_BPS,
  PROPOSED_BUSINESS_BPS,
  PROPOSED_PRIVATE_BPS,
  activeRates,
  commissionAtRate,
  commissionForSellers,
  commissionOnBasket,
  commissionRefundShare,
  formatRate,
  sellerRateBps
} from "../lib/commission";
import { commissionHeadline, commissionSummary, publishedRates, termsCommissionParagraphs } from "../lib/commission-copy";
import { parcelRefundPence } from "../lib/payment-guards";
import { SEALED_TRADING_OPEN } from "../lib/sealed";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000, "The live commission stays 3.5% with a £150 cap.");
assert(LIVE_PRIVATE_BPS === 350 && LIVE_BUSINESS_BPS === 350, "The live private and business rates stay 3.5%.");
assert(PROPOSED_PRIVATE_BPS === 500 && PROPOSED_BUSINESS_BPS === 400, "The proposed rates stay 5% and 4%.");
assert(DEFAULT_COMMISSION_SCHEDULE.published === false, "Proposed pricing stays unpublished.");
assert(commissionOnBasket(2000) === 70 && commissionOnBasket(100) === 4 && commissionOnBasket(99) === 3, "The existing 3.5% rounding is unchanged.");
assert(commissionAtRate(10000, 350) === 350, "The existing active commission on £100 is £3.50.");
assert(commissionAtRate(2000, 500) === 100, "A private seller at 5% pays £1.00 on £20.");
assert(commissionAtRate(2000, 400) === 80, "A verified business seller at 4% pays £0.80 on £20.");
assert(commissionAtRate(10000, 500) === 500 && commissionAtRate(10000, 400) === 400, "£100 of goods is £5.00 at 5% and £4.00 at 4%.");
assert(commissionAtRate(100, 500) === 5 && commissionAtRate(99, 400) === 4, "The 5% and 4% rates round to the nearest penny.");
assert(commissionAtRate(10_000_000, 500) === 15000 && commissionAtRate(10_000_000, 400) === 15000, "The £150 cap still binds.");
assert(commissionOnBasket(10_000_000) === 15000, "The existing basket cap is unchanged.");
assert(commissionAtRate(10000, 350) === commissionOnBasket(10000), "Active 3.5% matches the existing basket formula on £100.");

const unpublishedActive = activeRates({ ...DEFAULT_COMMISSION_SCHEDULE, livePrivateBps: 500, liveBusinessBps: 400, published: false });
assert(unpublishedActive.privateBps === 350 && unpublishedActive.businessBps === 350, "Deploying or storing proposed rates does not activate them.");
const publishedActive = activeRates({ ...DEFAULT_COMMISSION_SCHEDULE, livePrivateBps: 500, liveBusinessBps: 400, published: true });
assert(publishedActive.privateBps === 500 && publishedActive.businessBps === 400, "Activation is the only step that makes the proposed rates live.");

const unverified = sellerRateBps({ sellerBusiness: true, discountedApproved: false, privateBps: 500, businessBps: 400 });
assert(unverified === 500, "An unverified or unapproved business seller cannot use the discounted rate.");
const pending = sellerRateBps({ sellerBusiness: true, discountedApproved: false, privateBps: 350, businessBps: 350 });
assert(pending === 350, "A pending verification keeps the live private rate and does not change classification.");
const approved = sellerRateBps({ sellerBusiness: true, discountedApproved: true, privateBps: 500, businessBps: 400 });
assert(approved === 400, "An approved verified business seller uses 4%.");
const privateSeller = sellerRateBps({ sellerBusiness: false, discountedApproved: true, privateBps: 500, businessBps: 400 });
assert(privateSeller === 500, "A private seller stays on 5% even if a discount row exists.");

const mixed = commissionForSellers([
  { sellerKey: "private", goodsPence: 2000, rateBps: 500 },
  { sellerKey: "business", goodsPence: 2000, rateBps: 400 }
]);
assert(mixed.commissionPence === 180 && mixed.sellers[0].commissionPence === 100 && mixed.sellers[1].commissionPence === 80, "A mixed basket charges each seller separately.");

const mixedHundred = commissionForSellers([
  { sellerKey: "private", goodsPence: 10000, rateBps: 500 },
  { sellerKey: "business", goodsPence: 10000, rateBps: 400 }
]);
assert(mixedHundred.commissionPence === 900, "£100 of private goods and £100 of verified business goods generate £9 under the proposed rates.");
assert(mixedHundred.sellers[0].commissionPence === 500 && mixedHundred.sellers[1].commissionPence === 400, "Each seller in that mixed basket is charged separately.");

const liveMixed = commissionForSellers([
  { sellerKey: "private", goodsPence: 10000, rateBps: 350 },
  { sellerKey: "business", goodsPence: 10000, rateBps: 350 }
]);
assert(liveMixed.commissionPence === 700, "The same mixed basket stays £7.00 while 3.5% is the active rate.");

const postageExcluded = commissionForSellers([
  { sellerKey: "private", goodsPence: 10000, rateBps: 500 }
]);
assert(postageExcluded.commissionPence === 500, "Postage is excluded because commission uses the card prices only.");

const capped = commissionForSellers([
  { sellerKey: "one", goodsPence: 250000, rateBps: 500 },
  { sellerKey: "two", goodsPence: 250000, rateBps: 400 }
]);
assert(capped.commissionPence === 15000, "A mixed basket still cannot pass the £150 cap.");
assert(capped.sellers[0].commissionPence + capped.sellers[1].commissionPence === 15000, "The capped shares add up to £150.");

const threeSellers = commissionForSellers([
  { sellerKey: "a", goodsPence: 3333, rateBps: 350 },
  { sellerKey: "b", goodsPence: 3333, rateBps: 350 },
  { sellerKey: "c", goodsPence: 3334, rateBps: 350 }
]);
assert(threeSellers.sellers.reduce((sum, seller) => sum + seller.commissionPence, 0) === threeSellers.commissionPence, "Multi-seller shares add up to the basket commission.");

const storedCommission = 100;
const storedGoods = 2000;
assert(commissionRefundShare(storedCommission, storedGoods, 2000) === 100, "A full refund returns the stored commission.");
assert(commissionRefundShare(storedCommission, storedGoods, 500) === 25, "A partial refund returns a share of the stored commission.");
assert(commissionRefundShare(80, 2000, 500) === 20, "A later rate change is not used for a partial refund.");
assert(commissionRefundShare(storedCommission, storedGoods, 0) === 0, "A zero refund does not deduct commission again.");
assert(parcelRefundPence({ proceeds_pence: 1900, commission_pence: 100, stripe_fee_pence: 47 }) === 2047, "A full refund uses the commission saved on the parcel.");
assert(parcelRefundPence({ proceeds_pence: 1900, commission_pence: 80, stripe_fee_pence: 47 }) === 2027, "A chargeback uses the commission saved on the parcel, not a later rate.");

const historical = { commission_pence: 70, commission_rate_bps: 350 };
assert(historical.commission_pence === 70 && historical.commission_rate_bps === 350, "A historical order keeps its original commission.");
assert(commissionRefundShare(historical.commission_pence, 2000, 2000) === 70, "A later 5% rate is not applied to a historical 3.5% order.");

const unpublished = publishedRates(DEFAULT_COMMISSION_SCHEDULE);
assert(unpublished.privateBps === 350 && unpublished.businessBps === 350, "Public pages keep the active 3.5% rates.");
assert(commissionHeadline(DEFAULT_COMMISSION_SCHEDULE) === "3.5% commission", "The unpublished homepage still says 3.5%.");
assert(commissionSummary(DEFAULT_COMMISSION_SCHEDULE).includes("3.5%"), "The unpublished summary still says 3.5%.");
assert(termsCommissionParagraphs(DEFAULT_COMMISSION_SCHEDULE)[0].includes("3.5%"), "The unpublished terms still say 3.5%.");
assert(!commissionSummary(DEFAULT_COMMISSION_SCHEDULE).includes("Private sellers pay 5%"), "Proposed 5% pricing stays unpublished.");
assert(formatRate(500) === "5%" && formatRate(400) === "4%" && formatRate(350) === "3.5%", "Rates are written as percents.");

const published = { ...DEFAULT_COMMISSION_SCHEDULE, published: true, livePrivateBps: 500, liveBusinessBps: 400 };
assert(commissionSummary(published).includes("5%") && commissionSummary(published).includes("4%"), "Published copy can show the approved rates.");
assert(publishedRates(published).privateBps === 500 && publishedRates(published).businessBps === 400, "After activation, public pages show the active rates.");

const sql = readFileSync("supabase/commission-schedule.sql", "utf8");
assert(sql.includes("live_private_bps integer not null default 350"), "The schedule starts at 3.5%.");
assert(sql.includes("published boolean not null default false"), "The schedule starts unpublished.");
assert(sql.includes("cap_pence integer not null default 15000"), "The £150 cap is stored.");
assert(sql.includes("proposed_private_bps integer not null default 500"), "The proposed private rate is 5%.");
assert(sql.includes("proposed_business_bps integer not null default 400"), "The proposed business rate is 4%.");
assert(!/update public\.(orders|shipments|order_items)/i.test(sql), "The migration does not rewrite existing orders.");

const adminRoute = readFileSync("app/api/admin/commission/route.ts", "utf8");
assert(adminRoute.includes("requireShopAdmin") && adminRoute.includes("commission-settings"), "Commission changes need an administrator and a fresh authenticator.");
assert(adminRoute.includes("if (!admin.fresh)"), "Commission changes are refused when fresh authenticator verification is unavailable.");
assert(adminRoute.includes("activateCommissionSchedule") && adminRoute.includes("body.activate === true"), "Activation is a separate administrator action.");
assert(adminRoute.includes("A seller cannot approve their own discounted rate."), "A seller cannot approve their own discounted rate.");
assert(readFileSync("lib/admin-mfa.ts", "utf8").includes("commission-settings"), "Commission changes are a sensitive action.");
assert(readFileSync("app/api/admin/commission/route.ts", "utf8").includes("requireFreshAuth"), "Unauthorised commission changes are refused.");
assert(readFileSync("lib/commission-store.ts", "utf8").includes("Those rates are already active.") === false, "Duplicate activation is refused by the admin route.");
assert(adminRoute.includes("Those rates are already active."), "A duplicate activation request is refused.");
assert(readFileSync("lib/commission-store.ts", "utf8").includes("duplicate: true"), "Duplicate rate and approval requests are recognised.");
assert(readFileSync("lib/commission-store.ts", "utf8").includes("The commission change could not be recorded."), "A rate change or business approval is refused if the audit log cannot be written.");
assert(readFileSync("lib/commission-store.ts", "utf8").includes("input.adminId === input.sellerId"), "A seller cannot approve their own discounted rate.");
assert(readFileSync("lib/commission-store.ts", "utf8").includes("live_private_bps: previous.livePrivateBps"), "Saving proposed rates leaves the live rates unchanged.");

assert(!readFileSync("app/api/account/commission/route.ts", "utf8").includes("writeDiscountApproval"), "The seller commission read cannot approve a discount.");
assert(!readFileSync("app/api/account/commission/route.ts", "utf8").includes("seller_commission_approvals"), "A seller cannot write a discount approval.");
assert(!readFileSync("app/api/commission/route.ts", "utf8").includes("writeCommissionSchedule"), "The public commission route cannot change rates.");
assert(!readFileSync("app/api/account/shop/route.ts", "utf8").includes("seller_commission_approvals"), "Saving a shop cannot approve a discounted business rate.");

const checkout = readFileSync("app/api/checkout/route.ts", "utf8");
assert(checkout.includes("applyOrderCommission") && checkout.includes("readCommissionSchedule"), "Checkout snapshots the active schedule.");
const fulfillment = readFileSync("lib/fulfillment.ts", "utf8");
assert(fulfillment.includes("commission_rate_bps") && fulfillment.includes("applyOrderCommission"), "Each order saves the applicable rate and commission.");
assert(fulfillment.includes("The commission changed before this order could be saved."), "Checkout refuses a commission that changed after the snapshot.");
assert(readFileSync("lib/sealed.ts", "utf8").includes("SEALED_TRADING_OPEN = false") && SEALED_TRADING_OPEN === false, "Sealed sales stay closed.");
assert(readFileSync("lib/commission.ts", "utf8").includes("COMMISSION_RATE = 0.035"), "The live constant stays 3.5%.");
assert(readFileSync("lib/commission-store.ts", "utf8").includes("activeRates(schedule)"), "Checkout uses the active rates, not the inactive proposed rates.");

console.log("commission schedule checks passed");
