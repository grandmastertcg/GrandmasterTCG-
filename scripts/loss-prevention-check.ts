import { readFileSync } from "fs";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE, commissionOnBasket } from "../lib/commission";
import { debtDeduction } from "../lib/payment-guards";
import { optimiseDemands, type OptimiseDemand, type OptimiseOffer } from "../lib/basket-optimise";
import {
  applyDebtChanges,
  authoritativeDebt,
  debtAfterAccountReplacement,
  payoutDeductionKey,
  reversalDebtKey,
  sellerDebtBalance
} from "../lib/seller-debt";
import {
  allocateActualCardFee,
  commissionUnchanged,
  combinedFeeScenario,
  feeScenarios,
  MEASURED_TEST_FEES,
  minimumBeforePurchase,
  minimumComparison,
  minimumOrderMessage,
  monthProfit,
  offerMinimumMessage,
  proposedRefundRecovery,
  PROPOSED_MINIMUM_ORDER_PENCE,
  publishedDomesticCardFee,
  reserveStress,
  saleBreakdown,
  sellersBelowMinimum,
  sensitivityModel,
  volumeModel
} from "../lib/loss-prevention";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000 && commissionUnchanged(), "Commission stays 3.5% and the £150 cap.");
assert(commissionOnBasket(500) === 18 && commissionOnBasket(1000) === 35 && commissionOnBasket(10_000_000) === 15000, "The existing commission rounding is unchanged.");
assert(publishedDomesticCardFee(790) === 32 && publishedDomesticCardFee(389) === 26, "The published domestic estimate is 1.5% plus 20p.");
assert(MEASURED_TEST_FEES.charge389FeePence === 32 && MEASURED_TEST_FEES.charge2080FeePence === 86 && MEASURED_TEST_FEES.refundFeePence === 0 && MEASURED_TEST_FEES.disputeFeePence === 2000, "The measured test fees stay the recorded amounts.");

const five = saleBreakdown(500, 290);
assert(five.commissionPence === 18 && five.cardFeePence === 32 && five.cardFeeStatus === "published" && five.sellerPence === 740 && five.shopKeepsPence === 18, "A £5 card keeps commission and the published fee separate.");
const measured = saleBreakdown(500, 290, 40);
assert(measured.cardFeeStatus === "recorded" && measured.cardFeePence === 40 && measured.sellerPence === 732 && measured.shopKeepsPence === 18, "A recorded Stripe fee replaces the estimate and is not added to commission.");

const first = allocateActualCardFee(86, [
  { proceedsPence: 773, commissionPence: 17, allocatedFeePence: null },
  { proceedsPence: 1254, commissionPence: 36, allocatedFeePence: null }
]);
assert(first[0].deductedNow === 33 && first[1].deductedNow === 53 && first[0].proceedsPence === 740 && first[1].proceedsPence === 1201, "The measured 86p fee splits 33p and 53p.");
const second = allocateActualCardFee(86, [
  { proceedsPence: first[0].proceedsPence, commissionPence: 17, allocatedFeePence: first[0].feePence },
  { proceedsPence: first[1].proceedsPence, commissionPence: 36, allocatedFeePence: first[1].feePence }
]);
assert(second[0].deductedNow === 0 && second[1].deductedNow === 0 && second[0].proceedsPence === 740, "A second pass does not deduct the card fee again.");

const refund = proposedRefundRecovery({ cause: "non_dispatch", stripeFeePence: 32 });
const cancellation = proposedRefundRecovery({ cause: "customer_cancellation", stripeFeePence: 32 });
assert(refund.applied === false && refund.buyerRefundReduced === false && refund.proposedSellerOwesPence === 32 && refund.needsSolicitor, "A non-dispatch proposal records the fee and does not reduce the buyer's refund.");
assert(cancellation.applied === false && cancellation.proposedSellerOwesPence === 0, "A customer cancellation is not turned into seller debt.");

assert(PROPOSED_MINIMUM_ORDER_PENCE === 500, "The proposed minimum is £5 before postage.");
const short = sellersBelowMinimum([
  { sellerId: "a", sellerName: "Ada", unitPricePence: 200, quantity: 1 },
  { sellerId: "a", sellerName: "Ada", unitPricePence: 400, quantity: 1 },
  { sellerId: "b", sellerName: "Bo", unitPricePence: 99, quantity: 1 }
], 500);
assert(short.length === 1 && short[0].sellerId === "b" && short[0].cardPence === 99, "Cards from one seller are added together, and postage is not included.");
assert(sellersBelowMinimum([{ sellerId: "a", sellerName: "Ada", unitPricePence: 99, quantity: 1 }], 0).length === 0, "A disabled minimum does not block a 99p card.");
assert(minimumOrderMessage("Ada", 99, 500).includes("£0.99") && minimumOrderMessage("Ada", 99, 500).includes("£5.00") && offerMinimumMessage(200, 500).includes("£2.00"), "The checkout and offer messages name both amounts.");

function offer(overrides: Partial<OptimiseOffer>): OptimiseOffer {
  return {
    productId: "p",
    sellerId: "seller",
    sellerName: "Seller",
    name: "Yanma",
    quantity: 1,
    unitPricePence: 200,
    stock: 4,
    graded: false,
    cardsInListing: 1,
    postageSize: null,
    condition: "Near Mint (NM)",
    language: "English",
    imageUrl: null,
    backImageUrl: null,
    ...overrides
  };
}

const demands: OptimiseDemand[] = [{
  quantity: 1,
  currentProductId: "cheap",
  offers: [
    offer({ productId: "cheap", sellerId: "small", sellerName: "Small", unitPricePence: 200 }),
    offer({ productId: "pair", sellerId: "large", sellerName: "Large", unitPricePence: 600 })
  ]
}];
const blocked = optimiseDemands(demands, { minimumCardPence: 500 });
assert(blocked?.items[0].productId === "pair", "Basket optimisation does not keep a seller below the minimum when another seller meets it.");
const open = optimiseDemands(demands, {});
assert(open?.items[0].productId === "cheap", "With the minimum off, the cheaper card remains the lowest total.");
const twoCards = optimiseDemands([
  { quantity: 1, currentProductId: "a", offers: [offer({ productId: "a", sellerId: "same", sellerName: "Same", unitPricePence: 300 })] },
  { quantity: 1, currentProductId: "b", offers: [offer({ productId: "b", sellerId: "same", sellerName: "Same", unitPricePence: 300 })] }
], { minimumCardPence: 500 });
assert(twoCards?.items.length === 2, "Two £3 cards from one seller meet a £5 minimum.");
const alone = optimiseDemands([{ quantity: 1, currentProductId: "cheap", offers: [offer({ productId: "cheap", unitPricePence: 200 })] }], { minimumCardPence: 500 });
assert(alone === null, "A lone £2 card does not meet a £5 minimum.");

const comparison = minimumComparison();
assert(comparison[0].cardPence === 200 && comparison[1].cardPence === 500 && comparison[2].cardPence === 1000, "The comparison covers £2, £5 and £10.");
assert(comparison.every((row) => row.recoveryApplied === false && row.shopKeepsPence === row.commissionPence), "A completed sale keeps the commission when the estimated fee fits inside the seller's proceeds.");
assert(comparison[0].shopLosesOnRefundPence > comparison[0].commissionPence && comparison[2].shopLosesOnRefundPence > comparison[2].commissionPence, "A full refund of a small card costs more than its commission on the published estimate.");

const month = monthProfit({ cardSalesPence: 1_000_000, averageCardPence: 1000, postagePence: 290, refundRateBps: 200, disputeRateBps: 20, activeSellers: 20, hostingPence: 1600 });
assert(month.orders === 1000 && month.grossCommissionPence === 35000, "£10,000 of £10 card sales is 1,000 orders and £350 commission.");
assert(month.estimatedNetIfDisputeFeeStaysPence < month.estimatedNetPence, "Unrecovered dispute fees are shown separately from the base estimate.");
assert(volumeModel().length === 6 && volumeModel()[0].cardSalesPence === 100_000 && volumeModel()[5].cardSalesPence === 10_000_000, "The volume model covers £1,000 through £100,000.");
const sensitivity = sensitivityModel();
assert(sensitivity.refunds.length === 4 && sensitivity.disputes.length === 4 && sensitivity.orderValues.length === 4 && sensitivity.sellers.length === 4, "The £10,000 model varies refunds, disputes, order value, and seller count.");
assert(sensitivity.sellers[0].estimatedNetPence === sensitivity.sellers[3].estimatedNetPence && sensitivity.sellers[0].shownConnectPence < sensitivity.sellers[3].shownConnectPence, "Seller count changes the uninvoiced Connect cost and not the estimated result.");

const failed = reversalDebtKey("parcel-1", 2600);
const firstDebt = applyDebtChanges(0, [{ key: failed, amountPence: 2600 }]);
const repeatedDebt = applyDebtChanges(firstDebt.balancePence, [{ key: failed, amountPence: 2600 }], firstDebt.applied);
assert(firstDebt.balancePence === 2600 && repeatedDebt.balancePence === 2600 && repeatedDebt.skipped.length === 1, "A failed reversal is recorded once.");
assert(sellerDebtBalance(2600, 2600) === 2600, "The same shortfall on Stripe and the seller account is not added twice.");
assert(debtAfterAccountReplacement(2600, 0) === 2600, "Replacing a Stripe account does not reset the seller's debt.");
const deduction = debtDeduction(1000, 2600);
const deducted = applyDebtChanges(2600, [{ key: payoutDeductionKey("parcel-2", deduction.taken), amountPence: -deduction.taken }]);
const deductedAgain = applyDebtChanges(deducted.balancePence, [{ key: payoutDeductionKey("parcel-2", deduction.taken), amountPence: -deduction.taken }], deducted.applied);
assert(deduction.taken === 1000 && deduction.payout === 0 && deducted.balancePence === 1600 && deductedAgain.balancePence === 1600, "A payout deducts the existing shortfall once.");
assert(debtAfterAccountReplacement(deducted.balancePence, 0) === 1600, "The remaining debt follows the seller after the payout account changes.");
assert(authoritativeDebt(true, 1000, 5000) === 1000, "A seller balance is not increased by a stale Stripe figure.");
assert(authoritativeDebt(true, 0, 2000) === 0, "A settled seller balance stays settled when Stripe still shows the old amount.");
assert(authoritativeDebt(false, 0, 2600) === 2600, "Before the first seller row, an existing Stripe shortfall can be adopted once.");
assert(authoritativeDebt(true, 1600, 0) === 1600, "A new Stripe account does not clear the seller balance.");

const scenarios = feeScenarios();
assert(scenarios.none.netPence === scenarios.base.estimatedNetPence && scenarios.none.extraPence === 0, "The base result does not include unconfirmed Connect fees.");
assert(scenarios.connect.extraPence === 4000 && scenarios.connect.netPence === scenarios.base.estimatedNetPence - 4000, "The £2 account scenario is separate from the base result.");
assert(scenarios.payout.extraPence === scenarios.base.publishedPayoutPence && scenarios.payout.netPence < scenarios.base.estimatedNetPence, "Payout fees are a separate unconfirmed scenario.");
assert(scenarios.radar.extraPence > scenarios.base.shownConnectPence && scenarios.radar.confirmed === false, "Radar is shown as unconfirmed and includes the per-payment amount.");
assert(scenarios.vat.extraPence > 0 && scenarios.vat.confirmed === false && !scenarios.vat.note.includes("invoice"), "VAT stays an assumption because the company is not registered.");
const combined = combinedFeeScenario();
assert(combined.confirmed === false && combined.extraPence === scenarios.connect.extraPence + scenarios.payout.extraPence + scenarios.radar.extraPence, "Connect, payout, and Radar can be added together without being treated as invoices.");
assert(combined.netPence === scenarios.base.estimatedNetPence - combined.extraPence && combined.netWithIllustrativeVatPence === combined.netPence - scenarios.vat.extraPence, "VAT stays out of the combined fee scenario.");
const stress = reserveStress();
assert(stress[0].coveredByPlanningReserve && stress[0].exposurePence === 2000, "One £20 dispute fee fits inside the £200 planning figure.");
assert(!stress[1].coveredByPlanningReserve && stress[1].recommendedReservePence === 21000, "Three small failed reversals need more than £200.");
assert(!stress[2].coveredByPlanningReserve && stress[2].exposurePence === 104000, "Two failed £500 reversals need much more than £200.");
assert(minimumBeforePurchase(0) === "" && minimumBeforePurchase(500).includes("£5.00"), "The minimum is explained before purchase only when it is on.");

const checkout = readFileSync("app/api/checkout/route.ts", "utf8");
const fulfilment = readFileSync("lib/fulfillment.ts", "utf8");
const refunds = readFileSync("app/api/admin/refunds/[id]/route.ts", "utf8");
assert(checkout.includes("readMinimumOrder") && checkout.includes("minimumOrderMessage"), "Checkout can enforce the minimum.");
assert(checkout.includes("payment_intent_data: { receipt_email: buyer.email }"), "Checkout still sends only the receipt email to Stripe.");
assert(!fulfilment.includes("proposedRefundRecovery") && !refunds.includes("proposedRefundRecovery"), "The refund proposal is not used when a buyer is refunded.");
assert(fulfilment.includes(".is(\"stripe_fee_pence\", null)"), "The stored card fee is written only while it is still empty.");
assert(fulfilment.includes("commitSellerDebt") && fulfilment.includes("payoutDeductionKey") && fulfilment.includes("reversalDebtKey"), "Payout deductions and failed reversals use one seller-account event.");
const migration = readFileSync("supabase/loss-prevention.sql", "utf8");
const rollback = readFileSync("supabase/loss-prevention-rollback.sql", "utf8");
assert(migration.includes("apply_seller_debt") && migration.includes("event_key text not null unique") && migration.includes("minimum_order_enabled boolean not null default false"), "The migration keeps one debt event and leaves the minimum off.");
assert(rollback.includes("minimum_order_enabled = false") && !rollback.includes("drop table") && !rollback.includes("delete from public.seller_debt_events") && !rollback.includes("delete from public.seller_recovery"), "The rollback turns the minimum off and does not delete debt history.");
assert(!migration.includes("COMMISSION") && !rollback.includes("delete from public.products"), "The migration and rollback do not change commission or listings.");

console.log("loss prevention checks passed");
