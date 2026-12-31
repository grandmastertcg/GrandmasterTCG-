export type FraudSignal = {
  key: string;
  label: string;
  count: number;
  recommendation: string;
};

export type FraudSnapshot = {
  enabled: false;
  signals: FraudSignal[];
  recommendations: string[];
  blockers: string[];
};

export const FRAUD_BLOCKERS = [
  "Genuine Stripe dispute first appearing after transfer.",
  "Stripe reversal refused for insufficient seller balance.",
  "Unrecoverable seller funds following a lost dispute.",
  "Actual unrecoverable platform-loss remainder."
];

export function buildFraudSnapshot(input: {
  highValueOrders: number;
  rapidSellers: number;
  newSellerExposure: number;
  repeatedRefunds: number;
  repeatedDisputes: number;
  suspiciousPayouts: number;
  outstandingDebt: number;
  duplicateAccounts: number;
  highValueTransactions: number;
  counterfeitComplaints: number;
}): FraudSnapshot {
  const signals: FraudSignal[] = [
    { key: "order-value", label: "Unusual order values", count: input.highValueOrders, recommendation: "Review orders above the configured high-value threshold before any new limit is activated." },
    { key: "rapid-selling", label: "Rapid selling activity", count: input.rapidSellers, recommendation: "Watch sellers who list or sell many cards in a short period." },
    { key: "new-seller", label: "New seller exposure", count: input.newSellerExposure, recommendation: "Keep the existing new-seller limits unchanged until a later approval." },
    { key: "refunds", label: "Repeated refunds", count: input.repeatedRefunds, recommendation: "Review sellers with repeated refunds. Do not suspend a real user from this page." },
    { key: "disputes", label: "Repeated disputes", count: input.repeatedDisputes, recommendation: "Review repeated disputes separately from ordinary refunds." },
    { key: "payouts", label: "Suspicious payout requests", count: input.suspiciousPayouts, recommendation: "Keep payout release behind fresh administrator MFA." },
    { key: "debt", label: "Outstanding seller debt", count: input.outstandingDebt, recommendation: "Outstanding debt is not recovered money." },
    { key: "duplicates", label: "Duplicate accounts", count: input.duplicateAccounts, recommendation: "Investigate matching identity signals without exposing private details." },
    { key: "high-value", label: "High-value transactions", count: input.highValueTransactions, recommendation: "Keep the existing £500 payout review unchanged." },
    { key: "counterfeit", label: "Counterfeit complaints", count: input.counterfeitComplaints, recommendation: "Route counterfeit reports to protection cases and listing moderation." }
  ];
  return {
    enabled: false,
    signals,
    recommendations: [
      "Do not automatically activate new financial limits.",
      "Do not change existing controls.",
      "Do not suspend real users from this monitor.",
      "Emergency trading controls stay closed until a separate approval."
    ],
    blockers: FRAUD_BLOCKERS
  };
}
