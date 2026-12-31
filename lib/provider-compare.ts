export type ProviderFeeModel = {
  id: string;
  name: string;
  status: "in-use" | "declined" | "pending" | "enquiry" | "unconfirmed";
  cardRateBps: number | null;
  cardFixedPence: number | null;
  monthlyAccountPence: number | null;
  payoutRateBps: number | null;
  payoutFixedPence: number | null;
  notes: string;
};

export const PROVIDER_MODELS: ProviderFeeModel[] = [
  {
    id: "stripe",
    name: "Stripe",
    status: "in-use",
    cardRateBps: 150,
    cardFixedPence: 20,
    monthlyAccountPence: 200,
    payoutRateBps: 25,
    payoutFixedPence: 10,
    notes: "Live provider. Published UK card rate 1.5% + 20p. Connect fees stay unconfirmed on this account. Stripe specialist consultation pending."
  },
  {
    id: "mangopay",
    name: "Mangopay",
    status: "declined",
    cardRateBps: null,
    cardFixedPence: null,
    monthlyAccountPence: null,
    payoutRateBps: null,
    payoutFixedPence: null,
    notes: "Mangopay declined the current application. No rate is assumed."
  },
  {
    id: "adyen",
    name: "Adyen",
    status: "enquiry",
    cardRateBps: null,
    cardFixedPence: 11,
    monthlyAccountPence: null,
    payoutRateBps: null,
    payoutFixedPence: null,
    notes: "Public pages show interchange++ lines. A complete marketplace price is not confirmed."
  },
  {
    id: "wise",
    name: "Wise",
    status: "unconfirmed",
    cardRateBps: null,
    cardFixedPence: null,
    monthlyAccountPence: null,
    payoutRateBps: null,
    payoutFixedPence: null,
    notes: "Wise is not assumed to replace the complete marketplace payment infrastructure."
  },
  {
    id: "paypal",
    name: "PayPal",
    status: "unconfirmed",
    cardRateBps: null,
    cardFixedPence: null,
    monthlyAccountPence: null,
    payoutRateBps: null,
    payoutFixedPence: null,
    notes: "PayPal is not assumed to replace the complete marketplace payment infrastructure."
  }
];

export function estimateProviderCost(model: ProviderFeeModel, transactions: number, averagePence: number, activeSellers: number) {
  if (model.cardRateBps == null || model.cardFixedPence == null) {
    return { confirmed: false, processingPence: null as number | null, accountPence: null as number | null, payoutPence: null as number | null };
  }
  const processingPence = transactions * (Math.round((averagePence * model.cardRateBps) / 10000) + model.cardFixedPence);
  const accountPence = model.monthlyAccountPence == null ? null : activeSellers * model.monthlyAccountPence;
  const payoutPence = model.payoutRateBps == null || model.payoutFixedPence == null
    ? null
    : activeSellers * (Math.round((averagePence * model.payoutRateBps) / 10000) + model.payoutFixedPence);
  return { confirmed: false, processingPence, accountPence, payoutPence };
}
