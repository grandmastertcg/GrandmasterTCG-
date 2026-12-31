import { environmentLabel } from "@/lib/finance-ledger";
import { supabaseAdmin } from "@/lib/supabase";

export type ReconciliationIssue = {
  kind: string;
  record: string;
  detail: string;
};

export type ReconciliationReport = {
  environment: "local" | "sandbox" | "production" | "unknown";
  stripeApiQueried: false;
  paidOrders: number;
  ordersMissingFee: number;
  ordersMissingSource: number;
  incomplete: boolean;
  parcelsMissingTransfer: number;
  refundsMissingId: number;
  failedWebhooks: number;
  duplicateEventIds: number;
  issues: ReconciliationIssue[];
  notes: string[];
};

function stripeCheckoutId(value: string | null | undefined) {
  return /^cs_(test|live)_[A-Za-z0-9]+$/.test(value ?? "");
}

function stripeChargeId(value: string | null | undefined) {
  return /^ch_[A-Za-z0-9]+$/.test(value ?? "");
}

export async function loadStripeReconciliation(): Promise<ReconciliationReport> {
  const db = supabaseAdmin();
  const orders = await db.from("orders").select("id,status,stripe_fee_pence,stripe_session_id,charge_id");
  const shipments = await db.from("shipments").select("id,order_id,refunded_at,stripe_refund_id,transfer_id,released_at,payout_error");
  const events = await db.from("stripe_events").select("id,status,last_error");
  const orderRows = orders.error ? [] : orders.data ?? [];
  const shipmentRows = shipments.error ? [] : shipments.data ?? [];
  const eventRows = events.error ? [] : events.data ?? [];
  const paid = orderRows.filter((row) => row.status === "paid");
  const issues: ReconciliationIssue[] = [];

  for (const order of paid) {
    if (order.stripe_fee_pence == null) {
      issues.push({ kind: "missing-fee", record: order.id, detail: "Paid order has no recorded Stripe fee." });
    }
    if (!order.stripe_session_id) {
      issues.push({ kind: "missing-session", record: order.id, detail: "Paid order has no checkout session id." });
    }
    if (!stripeCheckoutId(order.stripe_session_id) && !stripeChargeId(order.charge_id)) {
      issues.push({ kind: "missing-source", record: order.id, detail: "Paid order has no Stripe checkout or charge source. No amount or fee was invented." });
    }
  }
  for (const parcel of shipmentRows) {
    if (parcel.released_at && !parcel.transfer_id) {
      issues.push({ kind: "missing-transfer", record: parcel.id, detail: "Released parcel has no transfer id." });
    }
    if (parcel.refunded_at && !parcel.stripe_refund_id) {
      issues.push({ kind: "missing-refund", record: parcel.id, detail: "Refunded parcel has no Stripe refund id." });
    }
    if (parcel.payout_error?.toLowerCase().includes("revers") && !parcel.transfer_id) {
      issues.push({ kind: "reversal-without-transfer", record: parcel.id, detail: "A reversal is recorded without a transfer id." });
    }
  }
  const seen = new Set<string>();
  let duplicateEventIds = 0;
  for (const event of eventRows) {
    if (seen.has(event.id)) duplicateEventIds += 1;
    seen.add(event.id);
    if (event.status === "failed" || event.last_error) {
      issues.push({ kind: "webhook-error", record: event.id, detail: "Webhook event is failed or has a stored error." });
    }
  }

  const environment = environmentLabel();
  const ordersMissingFee = paid.filter((row) => row.stripe_fee_pence == null).length;
  const ordersMissingSource = paid.filter((row) => !stripeCheckoutId(row.stripe_session_id) && !stripeChargeId(row.charge_id)).length;
  const incomplete = ordersMissingFee > 0 || ordersMissingSource > 0;
  return {
    environment,
    stripeApiQueried: false,
    paidOrders: paid.length,
    ordersMissingFee,
    ordersMissingSource,
    incomplete,
    parcelsMissingTransfer: shipmentRows.filter((row) => row.released_at && !row.transfer_id).length,
    refundsMissingId: shipmentRows.filter((row) => row.refunded_at && !row.stripe_refund_id).length,
    failedWebhooks: eventRows.filter((row) => row.status === "failed" || row.last_error).length,
    duplicateEventIds,
    issues: issues.slice(0, 100),
    notes: [
      `Environment: ${environment}. Sandbox and production figures stay separate.`,
      "This reconciliation compares stored shop records. It does not call the Stripe API.",
      "A missing Stripe reading is not treated as a zero fee.",
      incomplete ? "Incomplete reconciliation is flagged. Missing source records and missing fees stay blank." : "Stored paid orders have a Stripe source and a recorded fee.",
      "Live Stripe balance transactions were not queried from this local workspace."
    ]
  };
}

export function reconciliationCsv(report: ReconciliationReport) {
  return [
    ["reconciliation", "Incomplete reconciliation", report.incomplete ? "yes" : "no", report.incomplete ? "unconfirmed" : "recorded", "Missing Stripe sources and missing fees are not invented."],
    ["reconciliation", "Paid orders missing a fee", String(report.ordersMissingFee), report.ordersMissingFee ? "unconfirmed" : "recorded", "A missing fee is not treated as zero."],
    ["reconciliation", "Paid orders missing a Stripe source", String(report.ordersMissingSource), report.ordersMissingSource ? "unconfirmed" : "recorded", "A local order without a Stripe checkout or charge stays unmatched."]
  ];
}
