import { MAX_CARD_PENCE } from "@/lib/commission";
import { PLANNING_RESERVE_PENCE } from "@/lib/finance-report";
import { MEASURED_TEST_FEES } from "@/lib/loss-prevention";
import { debtAfterAccountReplacement } from "@/lib/seller-debt";

/** Card disputes can arrive after delivery and after the seller has been paid. 120 days is a planning window, not a legal ruling. */
export const DISPUTE_WINDOW_DAYS = 120;

/** Measured on a test-mode dispute. It is not a live invoice. */
export const PLANNING_DISPUTE_FEE_PENCE = MEASURED_TEST_FEES.disputeFeePence;

export type SellerTier = { successfulOrders: number; limitPence: number };

/** Proposed card limits. Postage is not part of the seller’s order limit. The control stays off until it is approved and turned on. */
export const PROPOSED_SELLER_TIERS: SellerTier[] = [
  { successfulOrders: 0, limitPence: 5000 },
  { successfulOrders: 10, limitPence: 10000 },
  { successfulOrders: 25, limitPence: 25000 },
  { successfulOrders: 50, limitPence: 50000 }
];

export type RiskSchedule = {
  tiers: SellerTier[];
  approvedLimitPence: number;
  budgetPence: number;
  warningBps: number;
  reviewBps: number;
};

export const PROPOSED_RISK_SCHEDULE: RiskSchedule = {
  tiers: PROPOSED_SELLER_TIERS,
  approvedLimitPence: MAX_CARD_PENCE,
  budgetPence: PLANNING_RESERVE_PENCE,
  warningBps: 7500,
  reviewBps: 9000
};

export type SellerRecord = {
  successfulOrders: number;
  openDisputes: number;
  outstandingDebtPence: number;
  /** Cards already in the dispute window, plus postage that is still inside those parcels. */
  outstandingOrderPence: number;
  adminApproved: boolean;
};

export type OpenParcel = {
  refunded: boolean;
  paidOut: boolean;
  openDispute: boolean;
  reversalFailed: boolean;
  withinWindow: boolean;
  /** True when this parcel’s dispute fee is already in the seller debt balance. */
  disputeFeeRecorded: boolean;
  proceedsPence: number;
  stripeFeePence: number;
  /**
   * Proceeds Stripe has credited and not reserved.
   * Null means the reversal balance transactions were not read, so nothing is removed.
   */
  recoveredPence?: number | null;
};

export type OrderDecision = {
  allowed: boolean;
  warning: boolean;
  /** The order is inside the budget and at or above the review line. The shop has to approve it before payment. */
  budgetReview: boolean;
  message: string;
  limitPence: number;
  tailPence: number;
  exposureAfterPence: number;
};

export function pounds(pence: number) {
  const sign = pence < 0 ? "-" : "";
  return `${sign}£${(Math.abs(pence) / 100).toFixed(2)}`;
}

export function historySatisfactory(record: Pick<SellerRecord, "openDisputes" | "outstandingDebtPence">) {
  return record.openDisputes <= 0 && record.outstandingDebtPence <= 0;
}

function integerIn(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

export function normaliseSchedule(input: Partial<RiskSchedule> | null | undefined): RiskSchedule {
  const source = input ?? {};
  const tiers = PROPOSED_SELLER_TIERS.map((tier, index) => {
    const proposed = source.tiers?.[index];
    return { successfulOrders: tier.successfulOrders, limitPence: integerIn(proposed?.limitPence, 0, MAX_CARD_PENCE, tier.limitPence) };
  });
  const warningBps = integerIn(source.warningBps, 0, 10000, PROPOSED_RISK_SCHEDULE.warningBps);
  const reviewBps = Math.max(warningBps, integerIn(source.reviewBps, 0, 10000, PROPOSED_RISK_SCHEDULE.reviewBps));
  return {
    tiers,
    approvedLimitPence: integerIn(source.approvedLimitPence, 0, MAX_CARD_PENCE, MAX_CARD_PENCE),
    budgetPence: integerIn(source.budgetPence, 0, 100_000_000, PLANNING_RESERVE_PENCE),
    warningBps,
    reviewBps
  };
}

/** A higher limit waits for completed orders and a clear record. Approval stays on the seller, not on a Stripe account. */
export function sellerOrderLimit(record: SellerRecord, schedule: RiskSchedule = PROPOSED_RISK_SCHEDULE) {
  const limits = normaliseSchedule(schedule);
  const floor = limits.tiers[0]?.limitPence ?? 5000;
  if (!historySatisfactory(record)) {
    return {
      limitPence: floor,
      reason: "A higher limit waits until this seller has no outstanding debt and no open dispute."
    };
  }
  if (record.adminApproved) {
    return {
      limitPence: limits.approvedLimitPence,
      reason: "An administrator approved this seller, up to the postage cover."
    };
  }
  const earned = [...limits.tiers].reverse().find((tier) => record.successfulOrders >= tier.successfulOrders) ?? limits.tiers[0];
  return {
    limitPence: earned?.limitPence ?? floor,
    reason: earned && earned.successfulOrders > 0
      ? `${earned.successfulOrders} completed orders set this seller’s card limit.`
      : "A new seller starts at the lowest card limit."
  };
}

/** Buyer card and postage, plus one dispute fee, until the payout can no longer be disputed. */
export function newOrderTailPence(cardPence: number, postagePence: number, disputeFeePence = PLANNING_DISPUTE_FEE_PENCE) {
  const cards = Number.isInteger(cardPence) && cardPence > 0 ? cardPence : 0;
  const postage = Number.isInteger(postagePence) && postagePence > 0 ? postagePence : 0;
  const fee = Number.isInteger(disputeFeePence) && disputeFeePence > 0 ? disputeFeePence : 0;
  return cards + postage + fee;
}

/** The shop’s own stock is not paid out to a seller. The planning exposure is the dispute fee. */
export function shopOrderTailPence(disputeFeePence = PLANNING_DISPUTE_FEE_PENCE) {
  return Number.isInteger(disputeFeePence) && disputeFeePence > 0 ? disputeFeePence : 0;
}

/**
 * Money the shop could still lose on one parcel.
 * A failed reversal is counted in seller debt instead, so it is not added again here.
 * A dispute fee already stored on the seller is not added again.
 * After the 120-day planning window the full proceeds are left out, and one dispute fee remains.
 * That remaining fee is not a finding that chargeback liability has ended.
 */
function confirmedRecovered(parcel: OpenParcel) {
  const recovered = parcel.recoveredPence;
  if (recovered == null || !Number.isInteger(recovered) || recovered <= 0) return 0;
  return Math.min(recovered, Math.max(0, parcel.proceedsPence));
}

export function parcelTailPence(parcel: OpenParcel, disputeFeePence = PLANNING_DISPUTE_FEE_PENCE) {
  if (parcel.refunded || parcel.reversalFailed) return 0;
  const dispute = parcel.disputeFeeRecorded ? 0 : Math.max(0, disputeFeePence);
  if (parcel.openDispute && !parcel.paidOut) return dispute;
  const recovered = confirmedRecovered(parcel);
  const proceeds = parcel.paidOut && (parcel.withinWindow || parcel.openDispute) ? Math.max(0, parcel.proceedsPence) - recovered : 0;
  const fee = parcel.paidOut && (parcel.withinWindow || parcel.openDispute) ? Math.max(0, parcel.stripeFeePence) : 0;
  if (!parcel.withinWindow && !parcel.openDispute) return dispute;
  if (parcel.paidOut) return proceeds + fee + dispute;
  return fee + dispute;
}

/** Proceeds still exposed after a confirmed recovery. Used so a Stripe reserve is not added a second time. */
export function parcelProceedsStillExposed(parcel: OpenParcel) {
  if (parcel.refunded || parcel.reversalFailed || !parcel.paidOut) return 0;
  if (!parcel.withinWindow && !parcel.openDispute) return 0;
  return Math.max(0, Math.max(0, parcel.proceedsPence) - confirmedRecovered(parcel));
}

/** Only a parcel whose reversal was read can overlap a connected-account reserve. */
export function parcelReserveOverlap(parcel: OpenParcel) {
  if (parcel.recoveredPence == null) return 0;
  return parcelProceedsStillExposed(parcel);
}

/** Parcels inside the planning window, and the residual fee kept for older parcels. The two amounts do not overlap. */
export function parcelTailParts(parcel: OpenParcel, disputeFeePence = PLANNING_DISPUTE_FEE_PENCE) {
  const total = parcelTailPence(parcel, disputeFeePence);
  if (parcel.withinWindow || parcel.openDispute) return { windowPence: total, olderPence: 0 };
  return { windowPence: 0, olderPence: total };
}

/** Each argument is a separate source. Callers must already have removed anything counted in another source. */
/** New checkout is refused when the controls are on and the Stripe reading is missing. Refunds do not use this. */
export function unconfirmedExposureBlocksNewOrder(enabled: boolean, exposurePence: number | null) {
  return enabled && exposurePence == null;
}

export function exposureTotal(input: { parcelPence: number; debtPence: number; reservationPence: number; acceptedOfferPence: number }) {
  return [input.parcelPence, input.debtPence, input.reservationPence, input.acceptedOfferPence]
    .reduce((sum, value) => sum + (Number.isInteger(value) && value > 0 ? value : 0), 0);
}

export function platformExposurePence(parcels: OpenParcel[], outstandingDebtPence: number, disputeFeePence = PLANNING_DISPUTE_FEE_PENCE) {
  const tails = parcels.reduce((sum, parcel) => sum + parcelTailPence(parcel, disputeFeePence), 0);
  const debt = Number.isInteger(outstandingDebtPence) && outstandingDebtPence > 0 ? outstandingDebtPence : 0;
  return tails + debt;
}

export function budgetMark(exposurePence: number, schedule: RiskSchedule = PROPOSED_RISK_SCHEDULE) {
  const limits = normaliseSchedule(schedule);
  const warningPence = Math.floor((limits.budgetPence * limits.warningBps) / 10000);
  const reviewPence = Math.floor((limits.budgetPence * limits.reviewBps) / 10000);
  return {
    warning: exposurePence >= warningPence,
    review: exposurePence >= reviewPence,
    blocked: exposurePence > limits.budgetPence,
    warningPence,
    reviewPence,
    budgetPence: limits.budgetPence
  };
}

export function decideNewOrder(input: {
  enabled: boolean;
  sellerId: string | null;
  sellerName: string;
  cardPence: number;
  postagePence: number;
  record: SellerRecord;
  platformExposurePence: number;
  schedule?: RiskSchedule;
}): OrderDecision {
  const schedule = normaliseSchedule(input.schedule);
  const shop = input.sellerId == null;
  const limit = shop ? { limitPence: MAX_CARD_PENCE, reason: "The shop’s own cards use the postage cover." } : sellerOrderLimit(input.record, schedule);
  const tail = shop ? shopOrderTailPence() : newOrderTailPence(input.cardPence, input.postagePence);
  const exposureAfter = Math.max(0, input.platformExposurePence) + tail;
  const mark = budgetMark(exposureAfter, schedule);
  if (!input.enabled) {
    return { allowed: true, warning: false, budgetReview: false, message: "", limitPence: limit.limitPence, tailPence: tail, exposureAfterPence: exposureAfter };
  }
  if (!Number.isInteger(input.cardPence) || input.cardPence < 0) {
    return { allowed: false, warning: false, budgetReview: false, message: "This order could not be checked. You have not been charged.", limitPence: limit.limitPence, tailPence: 0, exposureAfterPence: input.platformExposurePence };
  }
  const name = input.sellerName || "This seller";
  if (!shop && input.record.outstandingOrderPence + input.cardPence > limit.limitPence) {
    return {
      allowed: false,
      warning: mark.warning,
      budgetReview: false,
      message: `${name} can have ${pounds(limit.limitPence)} of cards open at a time. ${pounds(input.record.outstandingOrderPence)} is already open and this order is ${pounds(input.cardPence)}. ${limit.reason} You have not been charged.`,
      limitPence: limit.limitPence,
      tailPence: tail,
      exposureAfterPence: exposureAfter
    };
  }
  if (mark.blocked) {
    return {
      allowed: false,
      warning: true,
      budgetReview: false,
      message: `The shop’s risk budget is ${pounds(schedule.budgetPence)}. Open exposure is ${pounds(input.platformExposurePence)}, and this order would add ${pounds(tail)}. This order was not taken. You have not been charged.`,
      limitPence: limit.limitPence,
      tailPence: tail,
      exposureAfterPence: exposureAfter
    };
  }
  return {
    allowed: true,
    warning: mark.warning,
    budgetReview: mark.review,
    message: mark.review
      ? `This order reaches the shop’s review line of ${pounds(mark.reviewPence)}. The shop has to approve it before you pay. You have not been charged.`
      : "",
    limitPence: limit.limitPence,
    tailPence: tail,
    exposureAfterPence: exposureAfter
  };
}

/** The first order that still fits is kept. A later order sees the exposure the earlier one added. */
export function settleConcurrentOrders(startExposurePence: number, budgetPence: number, orders: { id: string; tailPence: number }[]) {
  let exposure = Math.max(0, startExposurePence);
  return orders.map((order) => {
    const tail = Math.max(0, order.tailPence);
    const allowed = exposure + tail <= budgetPence;
    if (allowed) exposure += tail;
    return { id: order.id, allowed, exposurePence: exposure };
  });
}

/** A new Stripe account starts at zero. Debt and the seller limit stay on the GrandmasterTCG user. */
export function debtSurvivesStripeReplacement(recordedPence: number, replacementAccountOwedPence: number) {
  return debtAfterAccountReplacement(recordedPence, replacementAccountOwedPence);
}

export function riskStress(schedule: RiskSchedule = PROPOSED_RISK_SCHEDULE) {
  const budget = normaliseSchedule(schedule).budgetPence;
  const fee = PLANNING_DISPUTE_FEE_PENCE;
  const cases = [
    { name: "One dispute fee and a reversal that succeeds", exposurePence: fee },
    { name: "Three dispute fees and three failed £50 reversals", exposurePence: fee * 3 + 5000 * 3 },
    { name: "Two dispute fees and two failed £500 reversals", exposurePence: fee * 2 + 50000 * 2 }
  ];
  return cases.map((row) => ({
    ...row,
    budgetPence: budget,
    covered: budget >= row.exposurePence
  }));
}

export const STRIPE_PRICING_FINDING = {
  checked: "10 December 2026",
  source: "https://stripe.com/gb/connect/pricing",
  handlesPricing: "Stripe’s UK page says a platform that lets Stripe bill connected accounts pays no account fee, no payout-volume fee, no tax-reporting fee, and no per-payout fee.",
  youHandlePricing: "The same page prices “you handle pricing” at £2 per monthly active account and 0.25% + 10p per payout. It describes that option as the one for marketplaces. Those amounts were not on this account’s plans page.",
  directCharges: "The loss-cover sentence on that page is about direct charges on a connected account. The connected account is then responsible for Stripe fees, refunds, and chargebacks.",
  currentShape: "This shop takes one platform charge for a basket that can contain several sellers, then creates a transfer for each seller. Commission stays 3.5%, capped at £150, by transferring less. There is no application fee and no destination charge.",
  compatibility: "One direct charge cannot pay two sellers. Removing the published account and payout fees by switching to Stripe-handled pricing, in the way that also moves refund and dispute liability, would replace this charge and transfer shape.",
  decision: "No Stripe setting is changed. The switch is not proposed. It needs a separate approval, Stripe’s confirmation of which pricing mode this account is on, and a solicitor’s view of who owes refunds and disputes."
} as const;

/**
 * Separate from the pricing note above and from the financial-protection code.
 * Direct charges are not enabled. Commission, postage, refunds, and payout timing stay as they are.
 */
export const STRIPE_DIRECT_CHARGE_STUDY = {
  checked: "15 December 2026",
  sources: "https://docs.stripe.com/connect/risk-management and https://docs.stripe.com/connect/integration-recommendations and https://docs.stripe.com/connect/accounts-v2/connected-account-configuration",
  liability: "Stripe’s Connect guidance says a direct charge is created on the connected account, so a refund or chargeback reduces that account. Setting losses_collector to stripe makes Stripe responsible for an unrecoverable negative balance on the connected account. The platform remains responsible for its own negative balance. Stripe recommends that pairing for direct charges, and recommends the platform keep the loss for destination charges and for separate charges and transfers.",
  reserves: "When the platform is responsible, Stripe can hold the connected account’s negative balance as a reserve on the platform. That is the reserve already measured on this shop’s separate charges. Assigning the loss to Stripe removes that connected-account reserve. It does not remove a negative balance caused by the platform’s own charge.",
  fees: "losses_collector stripe can be paired with fees_collector stripe, so Stripe takes the card fee from the connected account. The shop’s 3.5% commission, capped at £150, is taken today by transferring less than the card price. A direct charge would need an application fee instead. Stripe collects the card fee from the platform when fees_collector is application.",
  basket: "One direct charge has one connected account. A basket with two sellers cannot stay one platform charge. Each seller would need a separate charge, or the shop would have to stop mixing sellers in one payment.",
  accounts: "The responsibilities are set when the connected account is given the merchant configuration, and Stripe’s account configuration page says they cannot be changed afterwards. Existing Express accounts would not pick this up by a dashboard toggle.",
  decision: "Direct charges are feasible only as a different checkout. They are not a setting change on the current separate charge and transfer. They are not enabled. No seller’s liability, commission, postage, refund, or payout timing is changed. A solicitor still needs to confirm who owes a buyer a refund if Stripe, rather than the shop, carries the connected account’s loss."
} as const;
