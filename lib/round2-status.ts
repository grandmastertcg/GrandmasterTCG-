import { DELIVERY_PAYOUT_DAYS, PAYOUT_REVIEW_PENCE } from "@/lib/commission";

export const ORDER_PAYMENT_STATUSES = ["pending", "paid"] as const;
export type OrderPaymentStatus = (typeof ORDER_PAYMENT_STATUSES)[number];

export const PARCEL_DELIVERY_STATUSES = ["awaiting_dispatch", "posted", "delayed", "delivered", "received", "refunded"] as const;
export type ParcelDeliveryStatus = (typeof PARCEL_DELIVERY_STATUSES)[number];

export const HOLD_KINDS = ["refund", "dispute", "chargeback", "refund_failed", "unposted", "oversold"] as const;
export type HoldKind = (typeof HOLD_KINDS)[number];

export const CASE_KINDS = ["missing_card", "incorrect_card", "condition", "damaged", "counterfeit", "undelivered", "support"] as const;
export type CaseKind = (typeof CASE_KINDS)[number];

export const CASE_STATUSES = ["open", "seller_responded", "awaiting_admin", "decided_refund", "decided_partial_refund", "decided_release", "closed"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const PAYOUT_STATUSES = ["not_due", "waiting_receipt", "waiting_delivery", "waiting_review", "held", "paid", "refunded"] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const RECEIVE_UNDO_MS = 60 * 60 * 1000;
export const DELIVERY_PAYOUT_MS = DELIVERY_PAYOUT_DAYS * 24 * 60 * 60 * 1000;

export type ParcelSnapshot = {
  orderStatus?: string | null;
  trackingNumber?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  receivedAt?: string | null;
  refundedAt?: string | null;
  arrivalAskedAt?: string | null;
  holdAt?: string | null;
  holdKind?: string | null;
  transferId?: string | null;
  releasedAt?: string | null;
  payoutApprovedAt?: string | null;
  cardPence?: number;
  unresolvedCase?: boolean;
};

const CASE_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  open: ["seller_responded", "awaiting_admin", "closed"],
  seller_responded: ["awaiting_admin", "closed"],
  awaiting_admin: ["decided_refund", "decided_partial_refund", "decided_release", "closed"],
  decided_refund: ["closed"],
  decided_partial_refund: ["closed"],
  decided_release: ["closed"],
  closed: []
};

export function isHoldKind(value: string | null | undefined): value is HoldKind {
  return Boolean(value && (HOLD_KINDS as readonly string[]).includes(value));
}

export function parcelDeliveryStatus(parcel: ParcelSnapshot): ParcelDeliveryStatus {
  if (parcel.refundedAt) return "refunded";
  if (parcel.receivedAt) return "received";
  if (parcel.deliveredAt) return "delivered";
  if (parcel.trackingNumber && parcel.arrivalAskedAt) return "delayed";
  if (parcel.trackingNumber) return "posted";
  return "awaiting_dispatch";
}

export function parcelDeliveryLabel(status: ParcelDeliveryStatus) {
  if (status === "awaiting_dispatch") return "Awaiting dispatch";
  if (status === "posted") return "Posted";
  if (status === "delayed") return "Delayed";
  if (status === "delivered") return "Delivered";
  if (status === "received") return "Buyer confirmed receipt";
  return "Refunded";
}

export function parcelPaymentLabel(parcel: ParcelSnapshot) {
  if (parcel.refundedAt) return "Refunded";
  if (parcel.holdKind === "refund_failed") return "Refund failed";
  if (parcel.holdKind === "refund") return "Refund requested";
  if (parcel.orderStatus === "pending") return "Unpaid";
  return "Paid";
}

export function disputeLabel(parcel: ParcelSnapshot) {
  if (parcel.holdKind === "chargeback") return "Chargeback";
  if (parcel.holdKind === "dispute") return "Dispute open";
  if (parcel.holdKind === "refund") return "Refund hold";
  if (parcel.holdKind === "refund_failed") return "Failed refund";
  if (parcel.holdKind === "unposted") return "Not posted in 5 days";
  if (parcel.holdKind === "oversold") return "Oversold";
  if (parcel.unresolvedCase) return "Protection case open";
  return "No dispute";
}

export function payoutStatus(parcel: ParcelSnapshot, now = Date.now()): PayoutStatus {
  if (parcel.refundedAt) return "refunded";
  if (parcel.transferId || parcel.releasedAt) return "paid";
  if (parcel.holdAt || parcel.unresolvedCase) return "held";
  const cards = parcel.cardPence ?? 0;
  if (cards > PAYOUT_REVIEW_PENCE && !parcel.payoutApprovedAt) return "waiting_review";
  if (parcel.receivedAt) {
    return now - new Date(parcel.receivedAt).getTime() >= RECEIVE_UNDO_MS ? "not_due" : "waiting_receipt";
  }
  if (parcel.deliveredAt) {
    return now - new Date(parcel.deliveredAt).getTime() >= DELIVERY_PAYOUT_MS ? "not_due" : "waiting_delivery";
  }
  return "not_due";
}

export function payoutEligible(parcel: ParcelSnapshot, now = Date.now()) {
  if (parcel.orderStatus && parcel.orderStatus !== "paid") return false;
  if (parcel.refundedAt || parcel.transferId || parcel.releasedAt) return false;
  if (parcel.holdAt || parcel.unresolvedCase) return false;
  const cards = parcel.cardPence ?? 0;
  if (cards > PAYOUT_REVIEW_PENCE && !parcel.payoutApprovedAt) return false;
  if (parcel.receivedAt) return now - new Date(parcel.receivedAt).getTime() >= RECEIVE_UNDO_MS;
  if (parcel.deliveredAt) return now - new Date(parcel.deliveredAt).getTime() >= DELIVERY_PAYOUT_MS;
  return Boolean(parcel.payoutApprovedAt && cards <= PAYOUT_REVIEW_PENCE);
}

export function payoutLabel(status: PayoutStatus) {
  if (status === "held") return "Payout held";
  if (status === "paid") return "Paid out";
  if (status === "refunded") return "Refunded";
  if (status === "waiting_review") return "Waiting for shop approval";
  if (status === "waiting_receipt") return "Waiting for the receipt hour";
  if (status === "waiting_delivery") return `Waiting ${DELIVERY_PAYOUT_DAYS} days after delivery`;
  return "Not due yet";
}

export function nextParcelActions(parcel: ParcelSnapshot, role: "buyer" | "seller" | "admin") {
  const delivery = parcelDeliveryStatus(parcel);
  const actions: string[] = [];
  if (role === "seller" && delivery === "awaiting_dispatch" && !parcel.holdAt && !parcel.refundedAt) actions.push("confirm_dispatch");
  if (role === "seller" && (delivery === "posted" || delivery === "delayed") && !parcel.refundedAt) actions.push("update_tracking");
  if (role === "seller" && delivery === "awaiting_dispatch") actions.push("print_packing_slip");
  if (role === "buyer" && (delivery === "posted" || delivery === "delayed" || delivery === "delivered") && !parcel.holdAt) actions.push("confirm_receipt");
  if (role === "buyer" && delivery === "received" && !parcel.transferId && !parcel.releasedAt && parcel.receivedAt && Date.now() - new Date(parcel.receivedAt).getTime() < RECEIVE_UNDO_MS) {
    actions.push("undo_receipt");
  }
  if (role === "buyer" && !parcel.holdAt && !parcel.refundedAt && !parcel.transferId && !parcel.releasedAt) actions.push("open_case");
  if (role === "admin" && parcel.holdAt && !parcel.refundedAt) actions.push("review_hold");
  return actions;
}

export function canDispatch(parcel: ParcelSnapshot) {
  return !parcel.refundedAt && !parcel.receivedAt;
}

export function canConfirmReceipt(parcel: ParcelSnapshot) {
  return Boolean(parcel.trackingNumber) && !parcel.holdAt && !parcel.refundedAt;
}

export function canTransitionCase(from: CaseStatus, to: CaseStatus) {
  return CASE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function caseKindLabel(kind: CaseKind) {
  if (kind === "missing_card") return "Missing card";
  if (kind === "incorrect_card") return "Incorrect card";
  if (kind === "condition") return "Condition disagreement";
  if (kind === "damaged") return "Damaged card";
  if (kind === "counterfeit") return "Counterfeit report";
  if (kind === "undelivered") return "Undelivered parcel";
  return "Support request";
}

export function notificationEventKey(kind: string, refId: string, audience: string) {
  return `${kind}:${refId}:${audience}`;
}
