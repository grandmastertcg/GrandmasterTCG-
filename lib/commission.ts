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
