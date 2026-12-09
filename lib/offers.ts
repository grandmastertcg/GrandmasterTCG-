import { MAX_CARD_MESSAGE, MAX_CARD_PENCE } from "@/lib/commission";

export const OFFER_EXPIRY_DEFAULT_HOURS = 48;
export const OFFER_EXPIRY_MAX_HOURS = 168;
export const PAYMENT_WINDOW_HOURS = 24;
export const BELOW_MINIMUM_NOTE = "Below your minimum offer.";
export const OFFER_COOLDOWN_MESSAGE = "You can make another offer on this card tomorrow.";

export const OFFER_STATUSES = ["pending", "countered", "accepted", "declined", "withdrawn", "expired", "paid"] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

const OPEN_STATUSES = new Set<OfferStatus>(["pending", "countered", "accepted"]);

export function offerStorageMissing(message: string) {
  return /listing_offer_settings|offer_notifications|offer_checkouts|offer_events|offer_blocks|public\.offers|offer_try_accept|offer_place|offer_begin_payment|offer_bind_payment|offer_release_payment|offer_release_session|offer_reserved_count|offer_is_reserved|take_listing_stock|schema cache/i.test(message);
}

export function offerPence(amount: string): { pence: number } | { error: string } {
  const text = amount.trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return { error: "Enter an offer in pounds and pence." };
  const [pounds, pennies = ""] = text.split(".");
  const pence = Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
  if (!Number.isInteger(pence) || pence < 1) return { error: "Enter an offer in pounds and pence." };
  if (pence > MAX_CARD_PENCE) return { error: MAX_CARD_MESSAGE };
  return { pence };
}

export function optionalOfferPence(amount: string): { pence: number | null } | { error: string } {
  if (!amount.trim()) return { pence: null };
  const parsed = offerPence(amount);
  if ("error" in parsed) return parsed;
  return { pence: parsed.pence };
}

export function expiryHours(value: unknown) {
  const hours = Number(value);
  if (!Number.isInteger(hours) || hours < 1 || hours > OFFER_EXPIRY_MAX_HOURS) return null;
  return hours;
}

export function offerExpiry(hours: number, from: Date) {
  const safe = expiryHours(hours) ?? OFFER_EXPIRY_DEFAULT_HOURS;
  return new Date(from.getTime() + safe * 60 * 60 * 1000).toISOString();
}

/** Accepted offers are paid within 24 hours. The listing's negotiation expiry does not change this. */
export function paymentDeadline(from: Date) {
  return new Date(from.getTime() + PAYMENT_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
}

/** Stock stays reserved until the payment deadline, and through an open checkout after that deadline. */
export function reservationActive(input: {
  status: string;
  expiresAt: string;
  holdUntil: string | null;
  releasedAt: string | null;
  now: Date;
}) {
  if (input.status !== "accepted") return false;
  if (!offerExpired(input.expiresAt, input.now)) return true;
  if (input.releasedAt || !input.holdUntil) return false;
  return !offerExpired(input.holdUntil, input.now);
}

export function offerPaymentError(code: string) {
  if (code === "busy") return "This offer already has a checkout open.";
  if (code === "expired") return "This offer has expired.";
  if (code === "paid") return "This offer has already been paid.";
  if (code === "forbidden") return "That offer is not yours.";
  return "Pay from an accepted offer.";
}

export function offerExpired(expiresAt: string, now: Date) {
  const time = Date.parse(expiresAt);
  return !Number.isFinite(time) || time <= now.getTime();
}

export type OfferDecision =
  | { ok: true; outcome: "pending" | "accepted" | "declined"; note: string | null }
  | { ok: false; error: string };

/** The seller's minimum and automatic price stay on the server. A buyer never receives those numbers. */
export function decideSubmission(input: {
  enabled: boolean;
  vacation: boolean;
  paused: boolean;
  active: boolean;
  owner: boolean;
  askingPence: number;
  amountPence: number;
  minimumPence: number | null;
  autoAcceptPence: number | null;
  stock: number;
  holds: number;
}): OfferDecision {
  if (input.owner) return { ok: false, error: "You cannot make an offer on your own card." };
  if (!input.enabled) return { ok: false, error: "This seller is not taking offers on this card." };
  if (input.vacation) return { ok: false, error: "This seller is not taking new orders." };
  if (!input.active || input.paused) return { ok: false, error: "This listing is not available." };
  if (!Number.isInteger(input.askingPence) || input.askingPence < 2) return { ok: false, error: "This listing cannot take an offer." };
  if (!Number.isInteger(input.amountPence) || input.amountPence < 1 || input.amountPence > MAX_CARD_PENCE) return { ok: false, error: MAX_CARD_MESSAGE };
  if (input.amountPence >= input.askingPence) return { ok: false, error: "An offer has to be below the asking price." };
  if (!Number.isInteger(input.stock) || input.stock < 1) return { ok: false, error: "This card is no longer available in that quantity." };
  if (input.minimumPence != null && input.amountPence < input.minimumPence) {
    return { ok: true, outcome: "declined", note: BELOW_MINIMUM_NOTE };
  }
  const available = input.stock - Math.max(0, input.holds);
  if (input.autoAcceptPence != null && input.amountPence >= input.autoAcceptPence && available >= 1) {
    return { ok: true, outcome: "accepted", note: null };
  }
  return { ok: true, outcome: "pending", note: null };
}

export function settingsError(input: {
  askingPence: number;
  minimumPence: number | null;
  autoAcceptPence: number | null;
  hours: number | null;
}) {
  if (input.hours == null) return "Choose how many hours an offer stays open, from 1 to 168.";
  if (input.minimumPence != null && (input.minimumPence < 1 || input.minimumPence > MAX_CARD_PENCE)) return MAX_CARD_MESSAGE;
  if (input.autoAcceptPence != null && (input.autoAcceptPence < 1 || input.autoAcceptPence > MAX_CARD_PENCE)) return MAX_CARD_MESSAGE;
  if (input.minimumPence != null && input.minimumPence >= input.askingPence) return "The minimum offer has to be below the asking price.";
  if (input.autoAcceptPence != null && input.autoAcceptPence >= input.askingPence) return "The automatic acceptance price has to be below the asking price.";
  if (input.minimumPence != null && input.autoAcceptPence != null && input.autoAcceptPence < input.minimumPence) {
    return "The automatic acceptance price has to be at least the minimum offer.";
  }
  return null;
}

export function offerActionError(input: {
  actor: "buyer" | "seller";
  action: "accept" | "decline" | "counter" | "withdraw";
  status: string;
  turn: string;
  expired: boolean;
}) {
  if (input.expired || !OPEN_STATUSES.has(input.status as OfferStatus)) return "That offer cannot be changed.";
  if (input.action === "withdraw") {
    return input.actor === "buyer" ? null : "That offer cannot be changed.";
  }
  if (input.action === "counter") {
    return input.actor === "seller" && input.status === "pending" && input.turn === "seller" ? null : "That offer cannot be changed.";
  }
  if (input.action === "accept" || input.action === "decline") {
    const sellerTurn = input.actor === "seller" && input.status === "pending" && input.turn === "seller";
    const buyerTurn = input.actor === "buyer" && input.status === "countered" && input.turn === "buyer";
    return sellerTurn || buyerTurn ? null : "That offer cannot be changed.";
  }
  return "That offer cannot be changed.";
}

export function counterAmount(amount: string, askingPence: number) {
  const parsed = offerPence(amount);
  if ("error" in parsed) return parsed.error === MAX_CARD_MESSAGE ? parsed : { error: "Enter a counteroffer in pounds and pence." };
  if (parsed.pence >= askingPence) return { error: "A counteroffer has to be below the asking price." };
  return parsed;
}

export function copiesAvailable(stock: number, holds: number, quantity: number) {
  if (!Number.isInteger(stock) || !Number.isInteger(holds) || !Number.isInteger(quantity)) return false;
  if (quantity < 1 || holds < 0 || stock < 0) return false;
  return quantity <= stock - holds;
}

export type AcceptedCheckout = { pricePence: number } | { error: string };

/** The accepted amount is the only price checkout may charge. The basket cannot replace it. */
export function acceptedCheckout(input: {
  offer: { status: string; amountPence: number; buyerId: string; listingId: string; expiresAt: string } | null;
  buyerId: string;
  listingId: string;
  quantity: number;
  stock: number;
  holds: number;
  now: Date;
}): AcceptedCheckout {
  if (!input.offer) return { error: "That offer could not be found." };
  if (input.offer.buyerId !== input.buyerId) return { error: "That offer is not yours." };
  if (input.offer.listingId !== input.listingId) return { error: "That offer does not match this card." };
  if (input.quantity !== 1) return { error: "An accepted offer pays for one copy." };
  if (input.offer.status !== "accepted") return { error: "Pay from an accepted offer." };
  if (offerExpired(input.offer.expiresAt, input.now)) return { error: "This offer has expired." };
  if (!Number.isInteger(input.offer.amountPence) || input.offer.amountPence < 1 || input.offer.amountPence > MAX_CARD_PENCE) return { error: MAX_CARD_MESSAGE };
  if (!copiesAvailable(input.stock, input.holds, 1)) return { error: "This card is no longer available in that quantity." };
  return { pricePence: input.offer.amountPence };
}

export type OfferEventView = { action: string; amountPence: number; createdAt: string; note?: string };

export type OfferView = {
  id: string;
  listingId: string;
  listingName: string;
  role: "buyer" | "seller";
  status: string;
  amountPence: number;
  askingPence: number;
  expiresAt: string;
  turn: string;
  createdAt: string;
  events: OfferEventView[];
};

export function presentOffer(input: {
  id: string;
  listingId: string;
  listingName: string;
  viewerId: string;
  buyerId: string;
  sellerId: string;
  status: string;
  amountPence: number;
  askingPence: number;
  expiresAt: string;
  turn: string;
  createdAt: string;
  events: { action: string; amountPence: number; createdAt: string; note: string }[];
}): OfferView | null {
  const role = input.viewerId === input.buyerId ? "buyer" : input.viewerId === input.sellerId ? "seller" : null;
  if (!role) return null;
  return {
    id: input.id,
    listingId: input.listingId,
    listingName: input.listingName,
    role,
    status: input.status,
    amountPence: input.amountPence,
    askingPence: input.askingPence,
    expiresAt: input.expiresAt,
    turn: input.turn,
    createdAt: input.createdAt,
    events: input.events.map((event) => {
      const view: OfferEventView = { action: event.action, amountPence: event.amountPence, createdAt: event.createdAt };
      if (role === "seller" && event.note) view.note = event.note;
      return view;
    })
  };
}
