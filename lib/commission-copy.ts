import { activeRates, formatRate, type CommissionSchedule } from "@/lib/commission";

export function publishedRates(schedule: CommissionSchedule) {
  const rates = activeRates(schedule);
  return {
    privateBps: rates.privateBps,
    businessBps: rates.businessBps,
    sameRate: rates.privateBps === rates.businessBps,
    capPence: rates.capPence
  };
}

export function commissionHeadline(schedule: CommissionSchedule) {
  const rates = publishedRates(schedule);
  if (rates.sameRate) return `${formatRate(rates.privateBps)} commission`;
  return `${formatRate(rates.privateBps)} private, ${formatRate(rates.businessBps)} verified business`;
}

export function commissionSummary(schedule: CommissionSchedule) {
  const rates = publishedRates(schedule);
  if (rates.sameRate) {
    return `${formatRate(rates.privateBps)} of the card price, capped at £150. It is not added on top.`;
  }
  return `Private sellers pay ${formatRate(rates.privateBps)}. Verified business sellers pay ${formatRate(rates.businessBps)} after the shop approves the discounted rate. The fee is capped at £150 on the basket. It is not added on top.`;
}

export function sellerCommissionSentence(schedule: CommissionSchedule, sellerRateBps?: number) {
  const rates = publishedRates(schedule);
  const rate = sellerRateBps ?? rates.privateBps;
  if (!schedule.published || rates.sameRate) {
    return `The shop keeps ${formatRate(rate)} of the cards in a basket, once, up to £150.`;
  }
  return `The shop keeps ${formatRate(rate)} of this seller’s cards, once, up to £150 on the basket. Private sellers pay ${formatRate(rates.privateBps)}. A verified business seller pays ${formatRate(rates.businessBps)} only after the shop approves that discounted rate.`;
}

export function termsCommissionParagraphs(schedule: CommissionSchedule) {
  const rates = publishedRates(schedule);
  if (!schedule.published || rates.sameRate) {
    return [
      "GrandmasterTCG keeps 3.5% of the cards in a basket, once, and never more than £150 on that basket. The card prices are added together first, then the 3.5% is worked out. Two copies are part of that one total. Postage is not included. The buyer is not charged the 3.5% on top of the price. If the basket has cards from more than one seller, that one fee is split by each seller’s share of the card prices.",
      "The seller also pays the card processing fee Stripe charges on the payment. That fee is Stripe’s real charge for the buyer’s card, not a fixed rate set by the shop. If the basket includes cards from more than one seller, the card fee is split by each seller’s share of the order, including that seller’s postage. A seller’s payout is the card prices, minus that seller’s share of the 3.5% on the basket, plus the one postage charge for their parcel, minus that seller’s share of the card fee. The amount for one card, before the card fee, is shown when the seller sets the price, as if that card were the only one in the basket. The card fee is shown on the sale after the buyer has paid."
    ];
  }
  return [
    `GrandmasterTCG keeps ${formatRate(rates.privateBps)} of a private seller’s cards, and ${formatRate(rates.businessBps)} of a verified business seller’s cards after the shop approves that discounted rate. Each seller’s cards are worked out separately. The basket fee is never more than £150. Postage is not included. The buyer is not charged the commission on top of the price. A seller whose business verification is still pending keeps the private rate. That pending check does not change the seller’s legal business classification. A card already paid for keeps the rate and the commission saved on that order.`,
    "The seller also pays the card processing fee Stripe charges on the payment. That fee is Stripe’s real charge for the buyer’s card, not a fixed rate set by the shop. If the basket includes cards from more than one seller, the card fee is split by each seller’s share of the order, including that seller’s postage. A seller’s payout is the card prices, minus that seller’s saved commission, plus the one postage charge for their parcel, minus that seller’s share of the card fee. The amount for one card, before the card fee, is shown when the seller sets the price, as if that card were the only one in the basket. The card fee is shown on the sale after the buyer has paid."
  ];
}
