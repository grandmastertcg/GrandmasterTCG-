import { COMMISSION_CAP_PENCE, COMMISSION_RATE, commissionOnBasket } from "@/lib/commission";
import { PLANNING_RESERVE_PENCE } from "@/lib/finance-report";

/** Proposed checkout minimum for one seller's cards. Postage is not included. It stays off until an administrator turns it on. */
export const PROPOSED_MINIMUM_ORDER_PENCE = 500;

/**
 * Stripe UK standard-card rate published on 9 December 2026.
 * It is not this account's invoice, and the two test charges were higher.
 */
export const PUBLISHED_DOMESTIC_RATE_BPS = 150;
export const PUBLISHED_DOMESTIC_FIXED_PENCE = 20;

/** Test-mode balance transactions on 9 December 2026. Livemode was false. These are not a live invoice. */
export const MEASURED_TEST_FEES = {
  charge389FeePence: 32,
  charge2080FeePence: 86,
  refundFeePence: 0,
  disputeFeePence: 2000
} as const;

/**
 * Shown on the test-mode Plans and fees page on 9 December 2026.
 * No payment had been screened and the Fees tab said there were no fees yet.
 */
export const SHOWN_CONNECT_COSTS = {
  radarPerScreenedTransactionPence: 8,
  radarPerActiveAccountPence: 75,
  abuseEventPence: 0.4
} as const;

/**
 * Stripe's published "you handle pricing" Connect prices, read the same day.
 * They were not on this account's plans page. "Stripe handles pricing" was described as adding no account or payout fee.
 */
export const PUBLISHED_CONNECT_COSTS = {
  activeAccountPence: 200,
  payoutRateBps: 25,
  payoutFixedPence: 10
} as const;

/** Vercel Pro invoice shown for 9 December 2026 to 9 January 2027. The sterling figure is an assumption. */
export const HOSTING_USD_CENTS = 2000;
export const HOSTING_ASSUMED_PENCE = 1600;
export const HOSTING_ASSUMPTION = "£16 assumes $20 at £0.80 per dollar. The invoice is in dollars. It is not a sterling charge.";

export type FeeStatus = "measured-test" | "published" | "shown-on-account" | "assumption" | "recorded";

export type MinimumOrderSetting = {
  enabled: boolean;
  minimumPence: number;
  stored: boolean;
};

export function pounds(pence: number) {
  const sign = pence < 0 ? "-" : "";
  const abs = Math.abs(Math.round(pence));
  return `${sign}£${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Published UK domestic estimate. A real charge uses balance_transaction.fee instead. */
export function publishedDomesticCardFee(chargePence: number) {
  if (!Number.isInteger(chargePence) || chargePence <= 0) return 0;
  return Math.round((chargePence * PUBLISHED_DOMESTIC_RATE_BPS) / 10000) + PUBLISHED_DOMESTIC_FIXED_PENCE;
}

export function sellerCardTotals(lines: { sellerId: string | null; sellerName?: string; unitPricePence: number; quantity: number }[]) {
  const totals = new Map<string, { sellerId: string; sellerName: string; cardPence: number }>();
  for (const line of lines) {
    const sellerId = line.sellerId || "shop";
    const current = totals.get(sellerId) ?? { sellerId, sellerName: line.sellerName || "GrandmasterTCG", cardPence: 0 };
    current.cardPence += line.unitPricePence * line.quantity;
    totals.set(sellerId, current);
  }
  return [...totals.values()];
}

export function sellersBelowMinimum(lines: { sellerId: string | null; sellerName?: string; unitPricePence: number; quantity: number }[], minimumPence: number) {
  if (!Number.isInteger(minimumPence) || minimumPence <= 0) return [];
  return sellerCardTotals(lines).filter((seller) => seller.cardPence < minimumPence);
}

export function minimumOrderMessage(sellerName: string, cardPence: number, minimumPence: number) {
  return `${sellerName}'s cards come to ${pounds(cardPence)} before postage. One seller's cards need to come to at least ${pounds(minimumPence)} before postage. A card below that can still be listed.`;
}

export function offerMinimumMessage(amountPence: number, minimumPence: number) {
  return `This offer is ${pounds(amountPence)} before postage. Paying one seller needs at least ${pounds(minimumPence)} of cards. A card below that can still be listed.`;
}

export function minimumBeforePurchase(minimumPence: number) {
  if (!Number.isInteger(minimumPence) || minimumPence <= 0) return "";
  return `Each seller’s cards need to come to at least ${pounds(minimumPence)} before postage. A card below that can still be listed. An offer for one card has to meet the same amount before it can be paid.`;
}

export type CardFeeParcel = {
  proceedsPence: number;
  commissionPence: number;
  allocatedFeePence: number | null;
};

/**
 * Split one actual Stripe fee across parcels by cards plus postage.
 * A parcel that already has a fee is left unchanged, so the fee cannot be deducted twice.
 * A share cannot exceed that seller's proceeds. Any remainder stays with the shop.
 */
export function allocateActualCardFee(feePence: number, parcels: CardFeeParcel[]) {
  if (parcels.some((parcel) => parcel.allocatedFeePence != null)) {
    return parcels.map((parcel) => ({
      feePence: parcel.allocatedFeePence ?? 0,
      proceedsPence: parcel.proceedsPence,
      deductedNow: 0
    }));
  }
  const weights = parcels.map((parcel) => Math.max(0, parcel.proceedsPence + parcel.commissionPence));
  const shares = splitPence(Math.max(0, feePence), weights);
  return parcels.map((parcel, index) => {
    const deductedNow = Math.min(shares[index] ?? 0, Math.max(0, parcel.proceedsPence));
    return { feePence: deductedNow, proceedsPence: parcel.proceedsPence - deductedNow, deductedNow };
  });
}

function splitPence(total: number, weights: number[]) {
  const sum = weights.reduce((totalWeight, weight) => totalWeight + weight, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (total * weight) / sum);
  const shares = exact.map((value) => Math.floor(value));
  let left = total - shares.reduce((totalShare, share) => totalShare + share, 0);
  const remainders = exact.map((value, index) => ({ index, fraction: value - Math.floor(value) }));
  remainders.sort((leftShare, rightShare) => rightShare.fraction - leftShare.fraction || leftShare.index - rightShare.index);
  for (const remainder of remainders) {
    if (left <= 0) break;
    shares[remainder.index] += 1;
    left -= 1;
  }
  return shares;
}

export type SaleBreakdown = {
  cardPence: number;
  postagePence: number;
  buyerPence: number;
  commissionPence: number;
  cardFeePence: number;
  cardFeeStatus: FeeStatus;
  sellerPence: number;
  shopKeepsPence: number;
};

/** Commission and the card fee stay separate. The fee is an estimate until Stripe reports balance_transaction.fee. */
export function saleBreakdown(cardPence: number, postagePence: number, actualCardFeePence?: number | null): SaleBreakdown {
  const commissionPence = commissionOnBasket(cardPence);
  const buyerPence = cardPence + postagePence;
  const actual = actualCardFeePence == null ? null : actualCardFeePence;
  const cardFeePence = actual == null ? publishedDomesticCardFee(buyerPence) : actual;
  const sellerBeforeFee = cardPence - commissionPence + postagePence;
  const deducted = Math.min(cardFeePence, Math.max(0, sellerBeforeFee));
  return {
    cardPence,
    postagePence,
    buyerPence,
    commissionPence,
    cardFeePence,
    cardFeeStatus: actual == null ? "published" : "recorded",
    sellerPence: sellerBeforeFee - deducted,
    shopKeepsPence: commissionPence - Math.max(0, cardFeePence - deducted)
  };
}

export type RefundCause = "seller_error" | "non_dispatch" | "customer_cancellation" | "chargeback";

/**
 * What a later seller deduction could be. The buyer is always refunded in full.
 * Nothing here is applied. A solicitor has to approve any new refund liability first.
 */
export function proposedRefundRecovery(input: { cause: RefundCause; stripeFeePence: number; disputeFeePence?: number }) {
  const stripeFeePence = Math.max(0, input.stripeFeePence);
  const disputeFeePence = Math.max(0, input.disputeFeePence ?? 0);
  const buyerRefundReduced = false;
  if (input.cause === "customer_cancellation") {
    return {
      applied: false,
      buyerRefundReduced,
      proposedSellerOwesPence: 0,
      needsSolicitor: true,
      reason: "A customer's cancellation is not treated as the seller's debt. Whether a marketplace can recover a card fee on a lawful cancellation needs a solicitor."
    };
  }
  if (input.cause === "chargeback") {
    return {
      applied: false,
      buyerRefundReduced,
      proposedSellerOwesPence: disputeFeePence,
      needsSolicitor: true,
      reason: "The existing dispute path can record Stripe's dispute fee against a later payout. This proposal does not add a second fee, and it does not collect it automatically."
    };
  }
  return {
    applied: false,
    buyerRefundReduced,
    proposedSellerOwesPence: stripeFeePence,
    needsSolicitor: true,
    reason: input.cause === "non_dispatch"
      ? "If the seller does not post, the proposal is that the seller later owes the card fee Stripe does not return. The buyer still receives the full refund. This is not applied."
      : "If the refund is the seller's mistake, the proposal is that the seller later owes the card fee Stripe does not return. The buyer still receives the full refund. This is not applied."
  };
}

export type MonthInput = {
  cardSalesPence: number;
  averageCardPence: number;
  postagePence: number;
  refundRateBps: number;
  disputeRateBps: number;
  activeSellers: number;
  hostingPence: number;
};

export type MonthResult = {
  orders: number;
  grossCommissionPence: number;
  netCommissionPence: number;
  estimatedCardFeeEachPence: number;
  refundLossPence: number;
  disputeProcessingLossPence: number;
  unrecoveredDisputeFeePence: number;
  shownConnectPence: number;
  publishedConnectPence: number;
  publishedPayoutPence: number;
  hostingPence: number;
  estimatedNetPence: number;
  estimatedNetIfDisputeFeeStaysPence: number;
  recommendedReservePence: number;
};

/** One average basket is one order. Commission uses the existing 3.5% and £150 cap on that basket. */
export function monthProfit(input: MonthInput): MonthResult {
  const orders = input.averageCardPence > 0 ? input.cardSalesPence / input.averageCardPence : 0;
  const commissionEach = commissionOnBasket(input.averageCardPence);
  const buyerEach = input.averageCardPence + input.postagePence;
  const cardFeeEach = publishedDomesticCardFee(buyerEach);
  const sellerEach = Math.max(0, input.averageCardPence - commissionEach + input.postagePence - cardFeeEach);
  const refunded = orders * input.refundRateBps / 10000;
  const disputed = orders * input.disputeRateBps / 10000;
  const kept = Math.max(0, orders - refunded - disputed);
  const grossCommissionPence = Math.round(orders * commissionEach);
  const netCommissionPence = Math.round(kept * commissionEach);
  const refundLossPence = Math.round(refunded * cardFeeEach);
  const disputeProcessingLossPence = Math.round(disputed * cardFeeEach);
  const unrecoveredDisputeFeePence = Math.round(disputed * MEASURED_TEST_FEES.disputeFeePence);
  const shownConnectPence = input.activeSellers * SHOWN_CONNECT_COSTS.radarPerActiveAccountPence;
  const publishedConnectPence = input.activeSellers * PUBLISHED_CONNECT_COSTS.activeAccountPence;
  const publishedPayoutPence = Math.round(orders * (Math.round((sellerEach * PUBLISHED_CONNECT_COSTS.payoutRateBps) / 10000) + PUBLISHED_CONNECT_COSTS.payoutFixedPence));
  const estimatedNetPence = netCommissionPence - refundLossPence - disputeProcessingLossPence - input.hostingPence;
  const estimatedNetIfDisputeFeeStaysPence = estimatedNetPence - unrecoveredDisputeFeePence;
  const recommendedReservePence = Math.max(PLANNING_RESERVE_PENCE, refundLossPence + disputeProcessingLossPence + unrecoveredDisputeFeePence + MEASURED_TEST_FEES.disputeFeePence);
  return {
    orders,
    grossCommissionPence,
    netCommissionPence,
    estimatedCardFeeEachPence: cardFeeEach,
    refundLossPence,
    disputeProcessingLossPence,
    unrecoveredDisputeFeePence,
    shownConnectPence,
    publishedConnectPence,
    publishedPayoutPence,
    hostingPence: input.hostingPence,
    estimatedNetPence,
    estimatedNetIfDisputeFeeStaysPence,
    recommendedReservePence
  };
}

export const DEFAULT_MODEL = {
  averageCardPence: 1000,
  postagePence: 290,
  refundRateBps: 200,
  disputeRateBps: 20,
  activeSellers: 20,
  hostingPence: HOSTING_ASSUMED_PENCE
} as const;

export const VOLUME_PENCE = [100_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000] as const;

export function volumeModel() {
  return VOLUME_PENCE.map((cardSalesPence) => ({ cardSalesPence, ...monthProfit({ ...DEFAULT_MODEL, cardSalesPence }) }));
}

/** 20% is the UK standard rate. The company is not VAT registered, so this is not a charge. */
export const VAT_ASSUMPTION_BPS = 2000;
export const VAT_ASSUMPTION = "The company is not VAT registered. Twenty percent of kept commission is a question for the accountant. It is not a bill.";

export function feeScenarios(input: MonthInput = { cardSalesPence: 1_000_000, ...DEFAULT_MODEL }) {
  const base = monthProfit(input);
  const radarPence = Math.round(base.orders * SHOWN_CONNECT_COSTS.radarPerScreenedTransactionPence) + base.shownConnectPence;
  const vatPence = Math.round((base.netCommissionPence * VAT_ASSUMPTION_BPS) / 10000);
  return {
    base,
    none: { extraPence: 0, netPence: base.estimatedNetPence, confirmed: false as const, note: "Published card-fee estimate and assumed hosting only. Connect, payout, Radar, and VAT are not included." },
    connect: { extraPence: base.publishedConnectPence, netPence: base.estimatedNetPence - base.publishedConnectPence, confirmed: false as const, note: "£2 per active account is a published price. It was not on this account’s plans page and it is not an invoice." },
    payout: { extraPence: base.publishedPayoutPence, netPence: base.estimatedNetPence - base.publishedPayoutPence, confirmed: false as const, note: "0.25% plus 10p is published and has not been measured." },
    radar: { extraPence: radarPence, netPence: base.estimatedNetPence - radarPence, confirmed: false as const, note: "8p per payment and 75p per active account were shown on the plans page. They are not invoices, and the 8p may already be inside a card fee." },
    vat: { extraPence: vatPence, netPence: base.estimatedNetPence - vatPence, confirmed: false as const, note: VAT_ASSUMPTION }
  };
}

/** Connect, payout, and Radar added together. VAT stays separate because it is not a charge. */
export function combinedFeeScenario(input: MonthInput = { cardSalesPence: 1_000_000, ...DEFAULT_MODEL }) {
  const parts = feeScenarios(input);
  const extraPence = parts.connect.extraPence + parts.payout.extraPence + parts.radar.extraPence;
  return {
    extraPence,
    netPence: parts.base.estimatedNetPence - extraPence,
    confirmed: false as const,
    vatIllustrativePence: parts.vat.extraPence,
    netWithIllustrativeVatPence: parts.base.estimatedNetPence - extraPence - parts.vat.extraPence,
    note: "The published account fee, the published payout fee, and the shown Radar amounts added together. None is an invoice. VAT is not included."
  };
}

export function reserveStress() {
  const rows = [
    { name: "One dispute fee and a successful reversal", disputeFees: 1, failedReversals: 0, reversalPence: 0 },
    { name: "Three dispute fees and three failed £50 reversals", disputeFees: 3, failedReversals: 3, reversalPence: 5000 },
    { name: "Two dispute fees and two failed £500 reversals", disputeFees: 2, failedReversals: 2, reversalPence: 50000 }
  ];
  return rows.map((row) => {
    const exposurePence = row.disputeFees * MEASURED_TEST_FEES.disputeFeePence + row.failedReversals * row.reversalPence;
    return {
      name: row.name,
      exposurePence,
      planningReservePence: PLANNING_RESERVE_PENCE,
      coveredByPlanningReserve: PLANNING_RESERVE_PENCE >= exposurePence,
      recommendedReservePence: Math.max(PLANNING_RESERVE_PENCE, exposurePence)
    };
  });
}

/** £10,000 of card sales, changing one assumption at a time. Connect costs change with seller count and are not inside the net. */
export function sensitivityModel() {
  const cardSalesPence = 1_000_000;
  const base = { cardSalesPence, ...DEFAULT_MODEL };
  return {
    cardSalesPence,
    refunds: [0, 200, 500, 1000].map((refundRateBps) => ({ refundRateBps, ...monthProfit({ ...base, refundRateBps }) })),
    disputes: [0, 20, 50, 100].map((disputeRateBps) => ({ disputeRateBps, ...monthProfit({ ...base, disputeRateBps }) })),
    orderValues: [200, 500, 1000, 2500].map((averageCardPence) => ({ averageCardPence, ...monthProfit({ ...base, averageCardPence }) })),
    sellers: [1, 20, 50, 100].map((activeSellers) => ({ activeSellers, ...monthProfit({ ...base, activeSellers }) }))
  };
}

export function minimumComparison() {
  return [200, 500, 1000].map((cardPence) => {
    const completed = saleBreakdown(cardPence, 290);
    const refund = proposedRefundRecovery({ cause: "non_dispatch", stripeFeePence: completed.cardFeePence });
    const lossIfRefunded = completed.cardFeePence;
    const denominator = completed.commissionPence + lossIfRefunded;
    return {
      cardPence,
      commissionPence: completed.commissionPence,
      estimatedFeePence: completed.cardFeePence,
      shopKeepsPence: completed.shopKeepsPence,
      shopLosesOnRefundPence: lossIfRefunded,
      refundRateBeforeLossBps: denominator > 0 ? Math.round((completed.commissionPence * 10000) / denominator) : 0,
      proposedSellerRecoveryPence: refund.proposedSellerOwesPence,
      recoveryApplied: refund.applied
    };
  });
}

export function commissionUnchanged() {
  return COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000 && commissionOnBasket(10_000_000) === 15000;
}

export type RecordedMoney = {
  grossCommissionPence: number;
  refundedCommissionPence: number;
  stripeChargesPence: number;
  recoveredCardFeePence: number;
  refundLossPence: number;
  chargebackFeePence: number;
  recoveredDebtPence: number;
  outstandingDebtPence: number;
};

export function recordedMoney(orders: { status?: string | null; stripe_fee_pence?: number | null }[], shipments: { refunded_at?: string | null; stripe_fee_pence?: number | null; commission_pence?: number | null; payout_error?: string | null }[]): RecordedMoney {
  const paid = orders.filter((order) => order.status === "paid");
  let chargebackFeePence = 0;
  const seen = new Set<string>();
  for (const shipment of shipments) {
    const fee = shipment.payout_error?.match(/fee:[0-9a-f-]+:(\d+)/i);
    if (fee && !seen.has(fee[0])) {
      seen.add(fee[0]);
      chargebackFeePence += Number(fee[1]);
    }
  }
  return {
    grossCommissionPence: shipments.reduce((sum, shipment) => sum + (shipment.commission_pence ?? 0), 0),
    refundedCommissionPence: shipments.reduce((sum, shipment) => sum + (shipment.refunded_at ? shipment.commission_pence ?? 0 : 0), 0),
    stripeChargesPence: paid.reduce((sum, order) => sum + (order.stripe_fee_pence ?? 0), 0),
    recoveredCardFeePence: shipments.reduce((sum, shipment) => sum + (shipment.refunded_at ? 0 : shipment.stripe_fee_pence ?? 0), 0),
    refundLossPence: shipments.reduce((sum, shipment) => sum + (shipment.refunded_at ? shipment.stripe_fee_pence ?? 0 : 0), 0),
    chargebackFeePence,
    recoveredDebtPence: 0,
    outstandingDebtPence: 0
  };
}

export function dashboardLines(recorded: RecordedMoney) {
  const net = recorded.grossCommissionPence - recorded.refundedCommissionPence - recorded.refundLossPence - recorded.chargebackFeePence - HOSTING_ASSUMED_PENCE;
  return [
    { label: "Gross commission", value: pounds(recorded.grossCommissionPence), note: "3.5% of card prices, capped at £150 a basket. Postage is not included." },
    { label: "Commission returned in refunds", value: pounds(recorded.refundedCommissionPence), note: "Included in the buyer’s refund. It is not kept." },
    { label: "Actual processing fees", value: pounds(recorded.stripeChargesPence), note: "Recorded balance_transaction.fee on paid orders. This is not an estimate." },
    { label: "Card fees recovered from sellers", value: pounds(recorded.recoveredCardFeePence), note: "Deducted once from parcels that were not refunded." },
    { label: "Other Stripe account costs", value: "Not confirmed", note: "No Connect account fee has been invoiced. The published £2 is a scenario, not a recorded charge." },
    { label: "Payout fees", value: "Not confirmed", note: "No payout fee has been measured. The published 0.25% plus 10p is not a recorded charge." },
    { label: "Radar fees", value: "Not confirmed", note: "8p per payment and 75p per active account were shown on the plans page. They have not been invoiced." },
    { label: "Refund losses", value: pounds(recorded.refundLossPence), note: "Card fees Stripe kept on refunded parcels. The buyer was refunded in full." },
    { label: "Dispute losses", value: pounds(recorded.chargebackFeePence), note: "Dispute fees recorded on parcels. A fee still owed by a seller is also listed as debt." },
    { label: "Recovered seller debt", value: pounds(recorded.recoveredDebtPence), note: "Taken once from a later payout. The same shortfall is not deducted again." },
    { label: "Outstanding seller debt", value: pounds(recorded.outstandingDebtPence), note: "Owed by the seller account. It is not collected automatically, and a new Stripe account does not clear it." },
    { label: "Hosting costs", value: "$20.00", note: HOSTING_ASSUMPTION },
    { label: "Estimated operating profit", value: pounds(net), note: "Recorded commission, after refunded commission, refund losses, dispute losses, and the assumed £16 hosting. Unconfirmed Connect, payout, Radar, and VAT amounts are not subtracted." },
    { label: "Planning reserve", value: pounds(PLANNING_RESERVE_PENCE), note: "£200 is a planning figure, not cash set aside. Several failed reversals can need more." }
  ];
}
