export const MESSAGE_LIMIT = 2000;
export const REVIEW_NOTE_LIMIT = 500;
export const REVIEW_BODY_LIMIT = 1000;
export const RESPONSE_LIMIT = 1000;
export const REPORT_NOTE_LIMIT = 500;

export const TRUST_WARNING = "Keep payment on GrandmasterTCG. Do not share card numbers, passwords, or ask to pay somewhere else.";
export const REDACTED_NOTE = "Contact details were removed from that message.";

const REPORT_REASONS = new Set(["spam", "scam", "abuse", "other"]);

export function trustStorageMissing(message: string | undefined) {
  return !!message && /conversations|messages|seller_reviews|user_blocks|message_reports|review_reports|user_restrictions|moderation_actions|trust_notifications/i.test(message) && /does not exist|schema cache|could not find|relation/i.test(message);
}

export function publicName(name: string) {
  const clean = name.replace(/<[^>]*>/g, " ").split("@")[0].replace(/\s+/g, " ").trim().slice(0, 40);
  return clean || "Member";
}

export function cleanMessage(raw: string) {
  const stripped = String(raw ?? "").replace(/<[^>]*>/g, " ").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  let redacted = false;
  const text = stripped
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, () => {
      redacted = true;
      return "[removed]";
    })
    .replace(/(?:\+?\d[\d\s().-]{8,}\d)/g, () => {
      redacted = true;
      return "[removed]";
    })
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MESSAGE_LIMIT);
  return { text, redacted };
}

export function cleanNote(raw: string, limit: number) {
  return String(raw ?? "").replace(/<[^>]*>/g, " ").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/\s+/g, " ").trim().slice(0, limit);
}

export function reportReason(value: unknown) {
  const reason = String(value ?? "");
  return REPORT_REASONS.has(reason) ? reason as "spam" | "scam" | "abuse" | "other" : null;
}

export function reviewStars(value: unknown) {
  const stars = Number(value);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return null;
  return stars;
}

export function moderationNote(raw: string) {
  const text = cleanNote(raw, REPORT_NOTE_LIMIT);
  return text.length >= 3 ? text : null;
}

export type ReviewGate = {
  buyerId: string;
  sellerId: string | null;
  orderStatus: string;
  deliveredAt: string | null;
  receivedAt: string | null;
  refundedAt: string | null;
  existing: boolean;
};

/** Paid card sales count every paid card quantity that is not on a refunded parcel. */
export function paidCardSaleCount(rows: { order_id?: string | null; quantity?: number | null }[], refundedOrders: Set<string>) {
  return rows.reduce((sum, row) => {
    if (!row.order_id || refundedOrders.has(row.order_id)) return sum;
    const quantity = Number(row.quantity);
    return sum + (Number.isInteger(quantity) && quantity > 0 ? quantity : 1);
  }, 0);
}

/** A paid parcel is a paid, unrefunded seller shipment that belongs to a paid card sale. */
export function paidSaleParcels<T extends { order_id?: string | null; refunded_at?: string | null }>(parcels: T[], soldOrders: Set<string>) {
  return parcels.filter((row) => Boolean(row.order_id) && !row.refunded_at && soldOrders.has(row.order_id as string));
}

export function reviewDecision(input: ReviewGate) {
  if (!input.sellerId) return "missing" as const;
  if (input.buyerId === input.sellerId) return "self" as const;
  if (input.orderStatus !== "paid") return "unpaid" as const;
  if (input.refundedAt) return "refunded" as const;
  if (!input.deliveredAt && !input.receivedAt) return "open" as const;
  if (input.existing) return "duplicate" as const;
  return "ok" as const;
}

/** A review that has already been saved stays in place if the parcel is later refunded or disputed. */
export function publishedReviewRemains() {
  return true;
}

export function reviewError(code: string) {
  if (code === "self") return "You cannot review your own sale.";
  if (code === "unpaid") return "A review waits until the order is paid.";
  if (code === "refunded") return "A refunded parcel cannot be reviewed.";
  if (code === "open") return "A review waits until the parcel is delivered.";
  if (code === "duplicate") return "You have already reviewed this order.";
  return "That parcel cannot be reviewed.";
}

export function sendDecision(input: { participant: boolean; blocked: boolean; restricted: boolean; body: string }) {
  if (!input.participant) return "forbidden" as const;
  if (input.restricted) return "restricted" as const;
  if (input.blocked) return "blocked" as const;
  if (!input.body) return "empty" as const;
  return "ok" as const;
}

export function sendError(code: string) {
  if (code === "restricted") return "Messaging is restricted on this account.";
  if (code === "blocked") return "You cannot message this person.";
  if (code === "empty") return "Write a message first.";
  return "That conversation is not available.";
}

export function unreadCount(messages: { senderId: string; createdAt: string }[], viewerId: string, readAt: string | null) {
  const read = readAt ? new Date(readAt).getTime() : 0;
  return messages.filter((message) => message.senderId !== viewerId && new Date(message.createdAt).getTime() > read).length;
}

export function reputationSummary(input: {
  stars: number[];
  completedSales: number;
  business: boolean;
  memberSince: string | null;
  paidParcels: number;
  dispatchedParcels: number;
}) {
  const stars = input.stars.filter((star) => Number.isInteger(star) && star >= 1 && star <= 5);
  const count = stars.length;
  const positive = stars.filter((star) => star >= 4).length;
  return {
    newSeller: count === 0,
    average: count === 0 ? null : Math.round((stars.reduce((sum, star) => sum + star, 0) / count) * 10) / 10,
    reviewCount: count,
    positivePercent: count === 0 ? null : Math.round((positive / count) * 100),
    completedSales: Math.max(0, input.completedSales),
    business: input.business,
    memberSince: input.memberSince,
    dispatch: input.paidParcels > 0 ? { dispatched: Math.max(0, input.dispatchedParcels), paid: input.paidParcels } : null
  };
}

/** Planning figure for one text message row. It is not a reading of the live disk. */
export function planMessageBytes(count: number, bodyChars: number) {
  const chars = Math.max(0, Math.min(MESSAGE_LIMIT, bodyChars));
  return count * (72 + chars);
}
