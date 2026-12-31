import { shopFinance, type FinanceShipment } from "@/lib/finance-report";
import { recordedMoney } from "@/lib/loss-prevention";
import { HOSTING_ASSUMED_PENCE, HOSTING_ASSUMPTION } from "@/lib/loss-prevention";
import {
  CONNECT_ACCOUNT_FEE_NOTE,
  HOLDING_PERIOD_NOTE,
  line,
  postageFromTotals,
  type MoneyLine
} from "@/lib/finance-definitions";
import { sellerDebtReport } from "@/lib/shop-settings";
import { supabaseAdmin } from "@/lib/supabase";

export type LedgerOrder = {
  id: string;
  status: string | null;
  total_pence: number | null;
  commission_pence: number | null;
  stripe_fee_pence: number | null;
  paid_at: string | null;
};

export type LedgerItem = {
  order_id: string;
  quantity: number;
  unit_price_pence: number;
};

export type LedgerShipment = FinanceShipment & {
  order_id?: string | null;
  commission_pence?: number | null;
  proceeds_pence?: number | null;
  released_at?: string | null;
  stripe_refund_id?: string | null;
};

export type FinanceLedger = {
  environment: "local" | "sandbox" | "production" | "unknown";
  orderCount: number;
  paidOrderCount: number;
  lines: MoneyLine[];
  monthly: { month: string; gmvPence: number; commissionPence: number; postagePence: number; orderCount: number }[];
  annual: { year: string; gmvPence: number; commissionPence: number; postagePence: number; orderCount: number }[];
  notes: string[];
};

function monthKey(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function taggedDebt(rows: LedgerShipment[], tag: "owed" | "recovered") {
  const seen = new Set<string>();
  let total = 0;
  for (const row of rows) {
    const match = row.payout_error?.match(new RegExp(`${tag}:[0-9a-f-]+:(\\d+)`, "i"));
    if (!match || seen.has(match[0])) continue;
    seen.add(match[0]);
    total += Number(match[1]);
  }
  return total;
}

export function environmentLabel(siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "", stripeContext = process.env.STRIPE_ACCOUNT_CONTEXT ?? "") {
  if (/grandmastertcg\.co\.uk/i.test(siteUrl)) return "production" as const;
  if (stripeContext) return "sandbox" as const;
  if (/127\.0\.0\.1|localhost/i.test(siteUrl)) return "local" as const;
  return "unknown" as const;
}

export function buildFinanceLedger(input: {
  orders: LedgerOrder[];
  items: LedgerItem[];
  shipments: LedgerShipment[];
  recoveredDebtPence?: number;
  environment?: FinanceLedger["environment"];
}): FinanceLedger {
  const paid = input.orders.filter((order) => order.status === "paid");
  const paidIds = new Set(paid.map((order) => order.id));
  const cardByOrder = new Map<string, number>();
  for (const item of input.items) {
    if (!paidIds.has(item.order_id)) continue;
    cardByOrder.set(item.order_id, (cardByOrder.get(item.order_id) ?? 0) + item.quantity * item.unit_price_pence);
  }
  let gmv = 0;
  let postage = 0;
  const monthly = new Map<string, { gmvPence: number; commissionPence: number; postagePence: number; orderCount: number }>();
  const annual = new Map<string, { gmvPence: number; commissionPence: number; postagePence: number; orderCount: number }>();
  for (const order of paid) {
    const cards = cardByOrder.get(order.id) ?? 0;
    const ship = postageFromTotals(order.total_pence ?? 0, cards);
    gmv += cards;
    postage += ship;
    const month = monthKey(order.paid_at);
    if (month) {
      const current = monthly.get(month) ?? { gmvPence: 0, commissionPence: 0, postagePence: 0, orderCount: 0 };
      current.gmvPence += cards;
      current.commissionPence += order.commission_pence ?? 0;
      current.postagePence += ship;
      current.orderCount += 1;
      monthly.set(month, current);
      const year = month.slice(0, 4);
      const yearRow = annual.get(year) ?? { gmvPence: 0, commissionPence: 0, postagePence: 0, orderCount: 0 };
      yearRow.gmvPence += cards;
      yearRow.commissionPence += order.commission_pence ?? 0;
      yearRow.postagePence += ship;
      yearRow.orderCount += 1;
      annual.set(year, yearRow);
    }
  }

  const recorded = recordedMoney(input.orders, input.shipments);
  const missingFeeCount = paid.filter((order) => order.stripe_fee_pence == null).length;
  const knownFeePence = paid.reduce((sum, order) => sum + (order.stripe_fee_pence ?? 0), 0);
  const finance = shopFinance(input.shipments);
  const sellerProceeds = input.shipments.reduce((sum, row) => sum + (row.refunded_at ? 0 : row.proceeds_pence ?? 0), 0);
  const pendingTransfers = input.shipments.filter((row) => !row.refunded_at && !row.released_at && !row.transfer_id).length;
  const reversalRows = input.shipments.filter((row) => Boolean(row.payout_error?.toLowerCase().includes("revers")));
  const reversalPence = reversalRows.reduce((sum, row) => sum + Math.max(0, row.proceeds_pence ?? 0), 0);
  const recoveredDebt = input.recoveredDebtPence ?? taggedDebt(input.shipments, "recovered");
  const outstandingDebt = finance.outstandingDebtPence || taggedDebt(input.shipments, "owed");
  const recordedProfit = recorded.grossCommissionPence - recorded.refundedCommissionPence - recorded.refundLossPence - recorded.chargebackFeePence;
  const estimatedProfit = recordedProfit - HOSTING_ASSUMED_PENCE;

  const lines: MoneyLine[] = [
    line("gmv", gmv, "recorded", "Card prices on paid orders. Seller proceeds and postage are not included."),
    line("commission", recorded.grossCommissionPence, "recorded", "Commission saved on parcels. Historical orders keep the rate stored at payment."),
    line("postage", postage, "recorded", "Buyer total minus card prices. Postage is not marketplace commission revenue."),
    line("sellerProceeds", sellerProceeds, "recorded", "Amounts owed to sellers. These funds are not marketplace revenue."),
    line(
      "processingFees",
      missingFeeCount ? null : knownFeePence,
      missingFeeCount ? "unconfirmed" : "recorded",
      missingFeeCount
        ? `${missingFeeCount} paid orders have no recorded Stripe fee. The complete processing-fee total is withheld. A missing fee is not treated as zero.`
        : "Uses orders.stripe_fee_pence when Stripe has recorded the fee. A missing fee is not treated as zero."
    ),
    line("connectedAccountFees", null, "unconfirmed", CONNECT_ACCOUNT_FEE_NOTE),
    line("radarFees", null, "unconfirmed", "Radar fees have not been confirmed on an invoice."),
    line("payoutFees", null, "unconfirmed", "Payout fees have not been confirmed on an invoice."),
    line("refundCosts", recorded.refundLossPence, "recorded", "Card fees kept on refunded parcels. Counted once."),
    line("disputeFees", recorded.chargebackFeePence, "recorded", "Dispute fees recorded on parcel ledgers. Counted once."),
    line("transferReversals", reversalPence, "recorded", `Proceeds on ${reversalRows.length} parcels whose ledger mentions a reversal. Counted once from the parcel record.`),
    line("recoveredDebt", recoveredDebt, "recorded", "Debt already recovered. Outstanding debt is not treated as recovered money."),
    line("outstandingDebt", outstandingDebt, "recorded", "Still owed by sellers. This is not cash already received."),
    line("unrecoverableLosses", finance.unrecoveredFeePence, "recorded", "Unrecovered fees on refunded parcels. A missing Stripe reading is not treated as zero platform loss."),
    line("operatingCosts", HOSTING_ASSUMED_PENCE, "assumption", HOSTING_ASSUMPTION),
    line("estimatedProfit", estimatedProfit, "estimated", "Recorded commission after refunded commission, refund losses, dispute fees and assumed hosting. Unconfirmed Connect, Radar and payout fees are not subtracted."),
    line("recordedResults", recordedProfit, "recorded", "Recorded commission after recorded refund and dispute costs. Seller proceeds are excluded.")
  ];

  return {
    environment: input.environment ?? environmentLabel(),
    orderCount: input.orders.length,
    paidOrderCount: paid.length,
    lines,
    monthly: [...monthly.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, row]) => ({ month, ...row })),
    annual: [...annual.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([year, row]) => ({ year, ...row })),
    notes: [
      "Seller funds are not counted as marketplace revenue.",
      "Outstanding seller debt is not counted as money already recovered.",
      "Fees, refunds and losses are counted once from the stored records.",
      HOLDING_PERIOD_NOTE,
      `Pending seller transfers: ${pendingTransfers}.`,
      `Environment: ${input.environment ?? environmentLabel()}. Sandbox and production figures stay separate.`,
      missingFeeCount ? `Incomplete reconciliation: ${missingFeeCount} paid orders have no recorded Stripe fee.` : "Every paid order has a recorded Stripe fee."
    ]
  };
}

export async function loadFinanceLedger() {
  const db = supabaseAdmin();
  const orders = await db.from("orders").select("id,status,total_pence,commission_pence,stripe_fee_pence,paid_at");
  if (orders.error) throw new Error("Orders could not be loaded for the financial report.");
  const items = await db.from("order_items").select("order_id,quantity,unit_price_pence");
  if (items.error) throw new Error("Order items could not be loaded for the financial report.");
  const shipments = await db.from("shipments").select("id,order_id,refunded_at,stripe_fee_pence,commission_pence,proceeds_pence,transfer_id,released_at,payout_error,hold_kind,stripe_refund_id");
  if (shipments.error) throw new Error("Parcels could not be loaded for the financial report.");
  const debt = await sellerDebtReport();
  const ledger = buildFinanceLedger({
    orders: (orders.data ?? []) as LedgerOrder[],
    items: (items.data ?? []) as LedgerItem[],
    shipments: (shipments.data ?? []) as LedgerShipment[],
    recoveredDebtPence: debt.recoveredPence,
    environment: environmentLabel()
  });
  const outstanding = ledger.lines.find((item) => item.key === "outstandingDebt");
  if (outstanding) outstanding.pence = Math.max(outstanding.pence ?? 0, debt.outstandingPence);
  return ledger;
}

export function ledgerCsv(ledger: FinanceLedger) {
  const rows = [
    ["section", "label", "pence", "status", "note"],
    ...ledger.lines.map((item) => ["line", item.label, item.pence == null ? "" : String(item.pence), item.status, item.note]),
    ...ledger.monthly.map((item) => ["month", item.month, String(item.gmvPence), "recorded", `commission ${item.commissionPence}; postage ${item.postagePence}; orders ${item.orderCount}`]),
    ...ledger.annual.map((item) => ["year", item.year, String(item.gmvPence), "recorded", `commission ${item.commissionPence}; postage ${item.postagePence}; orders ${item.orderCount}`])
  ];
  return rows;
}
