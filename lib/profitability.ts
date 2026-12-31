import { commissionOnCards, CONNECT_ACCOUNT_FEE_NOTE, HOLDING_PERIOD_NOTE, LIVE_COMMISSION, PROPOSED_COMMISSION } from "@/lib/finance-definitions";
import { publishedDomesticCardFee, PUBLISHED_CONNECT_COSTS, SHOWN_CONNECT_COSTS } from "@/lib/loss-prevention";

export const SCENARIO_BASKETS_PENCE = [100, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 500000];

export type ProfitScenarioInput = {
  privateBps: number;
  businessBps: number;
  capPence: number;
  businessShareBps: number;
  averageBasketPence: number;
  monthlyTransactions: number;
  monthlyActiveSellers: number;
  payoutsPerSeller: number;
  averagePayoutPence: number;
  cardRateBps: number;
  cardFixedPence: number;
  connectedAccountFeePence: number;
  radarFeePence: number;
  payoutRateBps: number;
  payoutFixedPence: number;
  refundRateBps: number;
  disputeRateBps: number;
  unrecoverableChargebackPence: number;
  hostingPence: number;
  otherOperatingPence: number;
  payByBankRateBps: number;
  payByBankFixedPence: number;
  method: "card" | "pay_by_bank";
};

export type ProfitScenarioResult = {
  gmvPence: number;
  commissionPence: number;
  processingPence: number;
  connectedAccountPence: number;
  radarPence: number;
  payoutFeePence: number;
  refundCostPence: number;
  disputeCostPence: number;
  operatingPence: number;
  expensesPence: number;
  profitPence: number;
  marginBps: number;
  breakEvenTransactions: number | null;
  confirmedFeesSeparated: true;
  notes: string[];
};

export const DEFAULT_PROFIT_INPUT: ProfitScenarioInput = {
  privateBps: LIVE_COMMISSION.privateBps,
  businessBps: LIVE_COMMISSION.businessBps,
  capPence: LIVE_COMMISSION.capPence,
  businessShareBps: 0,
  averageBasketPence: 2500,
  monthlyTransactions: 100,
  monthlyActiveSellers: 10,
  payoutsPerSeller: 1,
  averagePayoutPence: 2000,
  cardRateBps: 150,
  cardFixedPence: 20,
  connectedAccountFeePence: PUBLISHED_CONNECT_COSTS.activeAccountPence,
  radarFeePence: SHOWN_CONNECT_COSTS.radarPerScreenedTransactionPence,
  payoutRateBps: PUBLISHED_CONNECT_COSTS.payoutRateBps,
  payoutFixedPence: PUBLISHED_CONNECT_COSTS.payoutFixedPence,
  refundRateBps: 200,
  disputeRateBps: 20,
  unrecoverableChargebackPence: 2000,
  hostingPence: 1600,
  otherOperatingPence: 0,
  payByBankRateBps: 0,
  payByBankFixedPence: 0,
  method: "card"
};

export function runProfitScenario(input: ProfitScenarioInput): ProfitScenarioResult {
  const businessShare = Math.min(10000, Math.max(0, input.businessShareBps)) / 10000;
  const privateCommission = commissionOnCards(input.averageBasketPence, input.privateBps, input.capPence);
  const businessCommission = commissionOnCards(input.averageBasketPence, input.businessBps, input.capPence);
  const commissionEach = Math.round(privateCommission * (1 - businessShare) + businessCommission * businessShare);
  const processingEach = input.method === "pay_by_bank"
    ? Math.round((input.averageBasketPence * input.payByBankRateBps) / 10000) + input.payByBankFixedPence
    : Math.round((input.averageBasketPence * input.cardRateBps) / 10000) + input.cardFixedPence;
  const commissionPence = commissionEach * input.monthlyTransactions;
  const processingPence = processingEach * input.monthlyTransactions;
  const payingSellers = Math.round(input.monthlyActiveSellers * Math.min(1, input.payoutsPerSeller));
  const connectedAccountPence = payingSellers * input.connectedAccountFeePence;
  const radarPence = input.monthlyTransactions * input.radarFeePence;
  const payoutFeePence = Math.round(input.monthlyActiveSellers * input.payoutsPerSeller * (Math.round((input.averagePayoutPence * input.payoutRateBps) / 10000) + input.payoutFixedPence));
  const refundCostPence = Math.round(input.monthlyTransactions * input.refundRateBps / 10000) * processingEach;
  const disputeCount = Math.round(input.monthlyTransactions * input.disputeRateBps / 10000);
  const disputeCostPence = disputeCount * input.unrecoverableChargebackPence;
  const operatingPence = input.hostingPence + input.otherOperatingPence;
  const expensesPence = processingPence + connectedAccountPence + radarPence + payoutFeePence + refundCostPence + disputeCostPence + operatingPence;
  const profitPence = commissionPence - expensesPence;
  const marginBps = commissionPence > 0 ? Math.round((profitPence * 10000) / commissionPence) : 0;
  const contribution = commissionEach - processingEach - input.radarFeePence;
  const breakEvenTransactions = contribution > 0 ? Math.ceil((connectedAccountPence + payoutFeePence + operatingPence) / contribution) : null;
  return {
    gmvPence: input.averageBasketPence * input.monthlyTransactions,
    commissionPence,
    processingPence,
    connectedAccountPence,
    radarPence,
    payoutFeePence,
    refundCostPence,
    disputeCostPence,
    operatingPence,
    expensesPence,
    profitPence,
    marginBps,
    breakEvenTransactions,
    confirmedFeesSeparated: true,
    notes: [
      "These figures are scenarios. They are not confirmed financial results.",
      "Published card fees stay separate from measured sandbox fees and from recorded invoice fees.",
      CONNECT_ACCOUNT_FEE_NOTE,
      HOLDING_PERIOD_NOTE,
      input.method === "pay_by_bank" ? "Pay by Bank remains disabled. This line is a comparison only." : "Card payments use the configured processing fees."
    ]
  };
}

export function compareCommissionScenarios(base: ProfitScenarioInput = DEFAULT_PROFIT_INPUT) {
  return {
    live: runProfitScenario({ ...base, privateBps: LIVE_COMMISSION.privateBps, businessBps: LIVE_COMMISSION.businessBps }),
    proposed: runProfitScenario({ ...base, privateBps: PROPOSED_COMMISSION.privateBps, businessBps: PROPOSED_COMMISSION.businessBps }),
    card: runProfitScenario({ ...base, method: "card" }),
    payByBank: runProfitScenario({ ...base, method: "pay_by_bank" }),
    baskets: SCENARIO_BASKETS_PENCE.map((averageBasketPence) => ({
      averageBasketPence,
      live: runProfitScenario({ ...base, averageBasketPence, monthlyTransactions: 1 }),
      proposed: runProfitScenario({ ...base, averageBasketPence, monthlyTransactions: 1, privateBps: PROPOSED_COMMISSION.privateBps, businessBps: PROPOSED_COMMISSION.businessBps })
    })),
    payouts: [
      { label: "One payout per active seller", permitted: "current-assumption", result: runProfitScenario({ ...base, payoutsPerSeller: 1 }) },
      { label: "Weekly payouts, four per seller", permitted: "unconfirmed", result: runProfitScenario({ ...base, payoutsPerSeller: 4 }) },
      { label: "Consolidated monthly payout", permitted: "unconfirmed", result: runProfitScenario({ ...base, payoutsPerSeller: 1, averagePayoutPence: Math.max(base.averagePayoutPence, base.averageBasketPence * 4) }) }
    ],
    sensitivity: [
      { label: "Refunds 2%", result: runProfitScenario({ ...base, refundRateBps: 200 }) },
      { label: "Refunds 8%", result: runProfitScenario({ ...base, refundRateBps: 800 }) },
      { label: "Disputes 0.2%", result: runProfitScenario({ ...base, disputeRateBps: 20 }) },
      { label: "Disputes 1%", result: runProfitScenario({ ...base, disputeRateBps: 100 }) }
    ]
  };
}

export function publishedCardFeeExample(basketPence: number) {
  return publishedDomesticCardFee(basketPence);
}
