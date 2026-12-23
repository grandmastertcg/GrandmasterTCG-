export const COMMISSION_RATE = 0.035;
export const COMMISSION_CAP_PENCE = 15000;
/** A seller's cards in one parcel above this are paid only after the shop approves. */
export const PAYOUT_REVIEW_PENCE = 50000;
/** Royal Mail Special Delivery cover stops here. */
export const MAX_CARD_PENCE = 250000;
/** A delivery scan pays the seller only after this many days, unless the buyer confirms sooner. */
export const DELIVERY_PAYOUT_DAYS = 14;
export const MAX_CARD_MESSAGE = "A card, and one seller’s cards in a parcel, cannot be more than £2,500. That is the most the postage cover pays.";

/** 3.5% of the card prices in one basket, never more than £150. Postage is not included. */
export function commissionOnBasket(cardPence: number) {
  if (!Number.isInteger(cardPence) || cardPence <= 0) return 0;
  return Math.min(Math.round((cardPence * 35) / 1000), COMMISSION_CAP_PENCE);
}

/** Fee for a basket that contains only this card. */
export function commissionOnSale(unitPence: number) {
  return commissionOnBasket(unitPence);
}

export const LIVE_PRIVATE_BPS = 350;
export const LIVE_BUSINESS_BPS = 350;
export const PROPOSED_PRIVATE_BPS = 500;
export const PROPOSED_BUSINESS_BPS = 400;
export const MAX_COMMISSION_BPS = 2000;

export type CommissionSchedule = {
  livePrivateBps: number;
  liveBusinessBps: number;
  proposedPrivateBps: number;
  proposedBusinessBps: number;
  published: boolean;
  capPence: number;
  stored: boolean;
};

export const DEFAULT_COMMISSION_SCHEDULE: CommissionSchedule = {
  livePrivateBps: LIVE_PRIVATE_BPS,
  liveBusinessBps: LIVE_BUSINESS_BPS,
  proposedPrivateBps: PROPOSED_PRIVATE_BPS,
  proposedBusinessBps: PROPOSED_BUSINESS_BPS,
  published: false,
  capPence: COMMISSION_CAP_PENCE,
  stored: false
};

/** Checkout and public pages use these rates. Proposed rates stay inactive until a later activation. */
export function activeRates(schedule: CommissionSchedule) {
  if (!schedule.published) {
    return { privateBps: LIVE_PRIVATE_BPS, businessBps: LIVE_BUSINESS_BPS, capPence: COMMISSION_CAP_PENCE };
  }
  return {
    privateBps: schedule.livePrivateBps,
    businessBps: schedule.liveBusinessBps,
    capPence: schedule.capPence
  };
}

export function readRateBps(value: unknown) {
  const rate = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(rate) || rate < 0 || rate > MAX_COMMISSION_BPS) return null;
  return rate;
}

export function formatRate(bps: number) {
  if (!Number.isInteger(bps) || bps < 0) return "3.5%";
  const whole = Math.floor(bps / 100);
  const fraction = bps % 100;
  if (fraction === 0) return `${whole}%`;
  if (fraction % 10 === 0) return `${whole}.${fraction / 10}%`;
  return `${whole}.${String(fraction).padStart(2, "0")}%`;
}

/** Commission on one seller’s cards at a stored rate. Postage is not included. */
export function commissionAtRate(cardPence: number, rateBps: number, capPence = COMMISSION_CAP_PENCE) {
  if (!Number.isInteger(cardPence) || cardPence <= 0) return 0;
  if (!Number.isInteger(rateBps) || rateBps <= 0) return 0;
  const cap = Number.isInteger(capPence) && capPence > 0 ? capPence : COMMISSION_CAP_PENCE;
  return Math.min(Math.round((cardPence * rateBps) / 10000), cap);
}

/**
 * A verified business seller keeps the business rate only after an administrator
 * approves the discounted rate. Pending verification does not change the legal
 * classification and does not unlock the discount.
 */
export function sellerRateBps(input: {
  sellerBusiness: boolean;
  discountedApproved: boolean;
  privateBps: number;
  businessBps: number;
}) {
  if (input.sellerBusiness && input.discountedApproved) return input.businessBps;
  return input.privateBps;
}

export type SellerCommissionInput = {
  sellerKey: string;
  goodsPence: number;
  rateBps: number;
};

export type SellerCommissionShare = {
  sellerKey: string;
  goodsPence: number;
  rateBps: number;
  commissionPence: number;
};

/** Calculate each seller separately, then keep the existing £150 basket cap. */
export function commissionForSellers(sellers: SellerCommissionInput[], capPence = COMMISSION_CAP_PENCE) {
  const cap = Number.isInteger(capPence) && capPence > 0 ? capPence : COMMISSION_CAP_PENCE;
  const raw = sellers.map((seller) => ({
    sellerKey: seller.sellerKey,
    goodsPence: Number.isInteger(seller.goodsPence) && seller.goodsPence > 0 ? seller.goodsPence : 0,
    rateBps: Number.isInteger(seller.rateBps) && seller.rateBps > 0 ? seller.rateBps : 0,
    commissionPence: commissionAtRate(seller.goodsPence, seller.rateBps, cap)
  }));
  const total = raw.reduce((sum, seller) => sum + seller.commissionPence, 0);
  if (total <= cap) {
    return { commissionPence: total, sellers: raw };
  }
  const shares = splitCommission(cap, raw.map((seller) => seller.commissionPence));
  return {
    commissionPence: cap,
    sellers: raw.map((seller, index) => ({ ...seller, commissionPence: shares[index] ?? 0 }))
  };
}

/** Refund a share of the commission stored on the order. The current rates are not used. */
export function commissionRefundShare(storedCommission: number, storedGoods: number, refundedGoods: number) {
  if (!Number.isInteger(storedCommission) || storedCommission <= 0) return 0;
  if (!Number.isInteger(storedGoods) || storedGoods <= 0) return 0;
  if (!Number.isInteger(refundedGoods) || refundedGoods <= 0) return 0;
  if (refundedGoods >= storedGoods) return storedCommission;
  return Math.min(storedCommission, Math.round((storedCommission * refundedGoods) / storedGoods));
}

/** Split one basket fee across weights. The shares add up to the fee. */
export function splitCommission(feePence: number, weights: number[]) {
  if (!Number.isInteger(feePence) || feePence <= 0) return weights.map(() => 0);
  const safe = weights.map((weight) => (Number.isInteger(weight) && weight > 0 ? weight : 0));
  const total = safe.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return weights.map(() => 0);
  const shares = safe.map((weight) => Math.floor((weight * feePence) / total));
  let leftover = feePence - shares.reduce((sum, share) => sum + share, 0);
  const order = safe.map((weight, index) => ({ index, weight })).sort((a, b) => b.weight - a.weight);
  for (const entry of order) {
    if (leftover <= 0) break;
    if (entry.weight <= 0) continue;
    shares[entry.index] += 1;
    leftover -= 1;
  }
  return shares;
}
