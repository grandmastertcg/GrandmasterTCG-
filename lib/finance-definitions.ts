import { COMMISSION_CAP_PENCE, LIVE_BUSINESS_BPS, LIVE_PRIVATE_BPS, PROPOSED_BUSINESS_BPS, PROPOSED_PRIVATE_BPS } from "@/lib/commission";

/** Shared Round 3 money labels. Admin dashboards and reports must use these names. */
export const FINANCE_LABELS = {
  gmv: "Gross merchandise value",
  commission: "Gross commission revenue",
  postage: "Customer postage payments",
  sellerProceeds: "Seller proceeds",
  processingFees: "Actual payment processing fees",
  connectedAccountFees: "Connected-account fees",
  radarFees: "Radar fees",
  payoutFees: "Payout fees",
  refundCosts: "Refund costs",
  disputeFees: "Dispute fees",
  transferReversals: "Transfer reversals",
  recoveredDebt: "Recovered seller debt",
  outstandingDebt: "Outstanding seller debt",
  unrecoverableLosses: "Unrecoverable platform losses",
  operatingCosts: "Operating costs",
  estimatedProfit: "Estimated profit",
  recordedResults: "Actual recorded financial results"
} as const;

export type MoneyStatus = "recorded" | "estimated" | "assumption" | "unconfirmed";

export type MoneyLine = {
  key: keyof typeof FINANCE_LABELS;
  label: string;
  pence: number | null;
  status: MoneyStatus;
  note: string;
};

export const LIVE_COMMISSION = {
  privateBps: LIVE_PRIVATE_BPS,
  businessBps: LIVE_BUSINESS_BPS,
  capPence: COMMISSION_CAP_PENCE,
  published: false
} as const;

export const PROPOSED_COMMISSION = {
  privateBps: PROPOSED_PRIVATE_BPS,
  businessBps: PROPOSED_BUSINESS_BPS,
  capPence: COMMISSION_CAP_PENCE,
  published: false
} as const;

export const CONNECT_ACCOUNT_FEE_NOTE =
  "Stripe has confirmed that the £2 monthly active connected-account fee is triggered by payouts to the seller's bank account or debit card, not merely a platform transfer into their Stripe balance.";

export const HOLDING_PERIOD_NOTE =
  "Longer holding periods and consolidated payouts are not assumed to be permitted until Stripe confirms them.";

export function commissionOnCards(cardPence: number, rateBps: number, capPence = COMMISSION_CAP_PENCE) {
  if (!Number.isInteger(cardPence) || cardPence <= 0) return 0;
  if (!Number.isInteger(rateBps) || rateBps < 0) return 0;
  return Math.min(Math.round((cardPence * rateBps) / 10000), capPence);
}

export function postageFromTotals(totalPence: number, cardPence: number) {
  if (!Number.isInteger(totalPence) || !Number.isInteger(cardPence)) return 0;
  return Math.max(0, totalPence - cardPence);
}

export function poundsFromPence(pence: number | null) {
  if (pence == null) return "Not confirmed";
  const sign = pence < 0 ? "-" : "";
  const abs = Math.abs(Math.round(pence));
  return `${sign}£${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function line(key: keyof typeof FINANCE_LABELS, pence: number | null, status: MoneyStatus, note: string): MoneyLine {
  return { key, label: FINANCE_LABELS[key], pence, status, note };
}
