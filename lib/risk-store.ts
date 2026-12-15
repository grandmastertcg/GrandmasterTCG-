import { additionalConnectedExposure, exposureWithReserves } from "@/lib/exposure";
import { ledgerTag } from "@/lib/payment-guards";
import {
  decideNewOrder,
  DISPUTE_WINDOW_DAYS,
  exposureTotal,
  unconfirmedExposureBlocksNewOrder,
  newOrderTailPence,
  normaliseSchedule,
  parcelReserveOverlap,
  parcelTailParts,
  PROPOSED_RISK_SCHEDULE,
  sellerOrderLimit,
  type OpenParcel,
  type RiskSchedule,
  type SellerRecord
} from "@/lib/risk-controls";
import { readConnectedExposure } from "@/lib/stripe-balances";
import { POSTAGE_SIZES, parcelQuote } from "@/lib/shipping";
import { authoritativeDebt } from "@/lib/seller-debt";
import { sellerOwedPence } from "@/lib/seller-payout";
import { sellerDebtReport, sellerDebtState } from "@/lib/shop-settings";
import { supabaseAdmin } from "@/lib/supabase";

const SETTING_COLUMNS = "risk_controls_enabled,risk_budget_pence,seller_limit_new_pence,seller_limit_10_pence,seller_limit_25_pence,seller_limit_50_pence,seller_limit_approved_pence,risk_warning_bps,risk_review_bps";

export type RiskControlState = {
  enabled: boolean;
  stored: boolean;
  schedule: RiskSchedule;
};

export type RiskPart = {
  sellerId: string | null;
  sellerName: string;
  cardPence: number;
  postagePence: number;
  offerId?: string | null;
};

type ShipmentRow = {
  id: string;
  seller_id: string | null;
  proceeds_pence: number | null;
  commission_pence: number | null;
  stripe_fee_pence: number | null;
  released_at: string | null;
  refunded_at: string | null;
  hold_kind: string | null;
  transfer_id: string | null;
  received_at: string | null;
  payout_error: string | null;
};

function missingRisk(message: string) {
  return /risk_controls_enabled|seller_limit_|risk_budget_pence|risk_warning_bps|risk_review_bps|seller_approvals|risk_reservations|risk_reviews|risk_reserve|schema cache/i.test(message);
}

function scheduleFromRow(row: Record<string, unknown>): RiskSchedule {
  return normaliseSchedule({
    tiers: [
      { successfulOrders: 0, limitPence: Number(row.seller_limit_new_pence) },
      { successfulOrders: 10, limitPence: Number(row.seller_limit_10_pence) },
      { successfulOrders: 25, limitPence: Number(row.seller_limit_25_pence) },
      { successfulOrders: 50, limitPence: Number(row.seller_limit_50_pence) }
    ],
    approvedLimitPence: Number(row.seller_limit_approved_pence),
    budgetPence: Number(row.risk_budget_pence),
    warningBps: Number(row.risk_warning_bps),
    reviewBps: Number(row.risk_review_bps)
  });
}

/** Missing columns leave the control off, so checkout is unchanged before the SQL is approved. */
export async function readRiskControls(): Promise<RiskControlState> {
  const { data, error } = await supabaseAdmin().from("shop_settings").select(SETTING_COLUMNS).eq("id", 1).maybeSingle();
  if (error) {
    if (missingRisk(error.message)) return { enabled: false, stored: false, schedule: PROPOSED_RISK_SCHEDULE };
    throw new Error(error.message);
  }
  if (!data) return { enabled: false, stored: true, schedule: PROPOSED_RISK_SCHEDULE };
  const schedule = scheduleFromRow(data);
  return { enabled: data.risk_controls_enabled === true && schedule.budgetPence > 0, stored: true, schedule };
}

export async function writeRiskControls(enabled: boolean, schedule: RiskSchedule) {
  const safe = normaliseSchedule(schedule);
  const { error } = await supabaseAdmin().from("shop_settings").upsert({
    id: 1,
    risk_controls_enabled: enabled,
    risk_budget_pence: safe.budgetPence,
    seller_limit_new_pence: safe.tiers[0].limitPence,
    seller_limit_10_pence: safe.tiers[1].limitPence,
    seller_limit_25_pence: safe.tiers[2].limitPence,
    seller_limit_50_pence: safe.tiers[3].limitPence,
    seller_limit_approved_pence: safe.approvedLimitPence,
    risk_warning_bps: safe.warningBps,
    risk_review_bps: safe.reviewBps
  }, { onConflict: "id" });
  if (error) {
    if (missingRisk(error.message)) return { stored: false as const };
    throw new Error(error.message);
  }
  return { stored: true as const };
}

export async function writeSellerApproval(userId: string, approved: boolean, note: string) {
  const { error } = await supabaseAdmin().from("seller_approvals").upsert({
    user_id: userId,
    approved,
    note: note.slice(0, 500),
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id" });
  if (error) {
    if (missingRisk(error.message)) return { stored: false as const };
    throw new Error(error.message);
  }
  return { stored: true as const };
}

function windowOpen(receivedAt: string | null) {
  if (!receivedAt) return true;
  const then = Date.parse(receivedAt);
  if (!Number.isFinite(then)) return true;
  return Date.now() - then <= DISPUTE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

function asParcel(row: ShipmentRow, disputeFeeRecorded: boolean): OpenParcel {
  const reversalFailed = (row.payout_error ?? "").includes("could not take this payout back");
  const confirmed = (row.payout_error ?? "").includes(`ledger:${row.id}:`);
  return {
    refunded: Boolean(row.refunded_at),
    paidOut: Boolean(row.released_at || row.transfer_id),
    openDispute: row.hold_kind === "chargeback",
    reversalFailed,
    withinWindow: windowOpen(row.received_at),
    disputeFeeRecorded,
    proceedsPence: Number(row.proceeds_pence) || 0,
    stripeFeePence: Number(row.stripe_fee_pence) || 0,
    recoveredPence: confirmed ? (ledgerTag(row.payout_error, "recovered", row.id) ?? 0) : null
  };
}

async function openShipments() {
  const { data, error } = await supabaseAdmin()
    .from("shipments")
    .select("id,seller_id,proceeds_pence,commission_pence,stripe_fee_pence,released_at,refunded_at,hold_kind,transfer_id,received_at,payout_error")
    .is("refunded_at", null);
  if (error) throw new Error(error.message);
  return (data ?? []) as ShipmentRow[];
}

async function recordedDisputeFees() {
  const { data, error } = await supabaseAdmin().from("seller_debt_events").select("shipment_id").eq("kind", "dispute_fee");
  if (error) {
    if (missingRisk(error.message) || /seller_debt_events/i.test(error.message)) return new Set<string>();
    throw new Error(error.message);
  }
  return new Set((data ?? []).flatMap((row) => row.shipment_id ? [String(row.shipment_id)] : []));
}

type LiveReservation = { seller_id: string | null; card_pence: number; tail_pence: number; offer_id: string | null; created_at: string };
type OpenOffer = { id: string; seller_id: string; amount_pence: number; postage_size: string | null };

function shipmentCoversReservation(shipments: ShipmentRow[], reservation: LiveReservation) {
  const started = Date.parse(reservation.created_at);
  return shipments.some((row) => {
    if ((row.seller_id ?? null) !== (reservation.seller_id ?? null) || row.refunded_at) return false;
    const received = row.received_at ? Date.parse(row.received_at) : NaN;
    return Number.isFinite(received) && Number.isFinite(started) && received >= started;
  });
}

/** Reservations that are not already a shipment, and accepted offers that are not already reserved. */
async function pendingSources(shipments: ShipmentRow[]) {
  const reserved = await supabaseAdmin().from("risk_reservations").select("seller_id,card_pence,tail_pence,offer_id,created_at,expires_at").gt("expires_at", new Date().toISOString());
  if (reserved.error && !missingRisk(reserved.error.message)) throw new Error(reserved.error.message);
  const reservations: LiveReservation[] = (reserved.error ? [] : (reserved.data ?? []) as LiveReservation[]).filter((row) => !shipmentCoversReservation(shipments, row));
  const reservedOffers = new Set(reservations.flatMap((row) => row.offer_id ? [row.offer_id] : []));
  const accepted = await supabaseAdmin().from("offers").select("id,seller_id,amount_pence,listing_id").eq("status", "accepted");
  if (accepted.error && !/offers|schema cache/i.test(accepted.error.message)) throw new Error(accepted.error.message);
  const rows = accepted.error ? [] : accepted.data ?? [];
  const listingIds = [...new Set(rows.map((row) => row.listing_id).filter(Boolean))];
  const products = listingIds.length
    ? await supabaseAdmin().from("products").select("id,postage_size").in("id", listingIds)
    : { data: [], error: null };
  const postage = new Map((products.data ?? []).map((row) => [row.id, row.postage_size as string | null]));
  const offers: OpenOffer[] = rows
    .filter((row) => !reservedOffers.has(row.id))
    .map((row) => ({ id: row.id, seller_id: row.seller_id, amount_pence: row.amount_pence, postage_size: postage.get(row.listing_id) ?? null }));
  const reservationCards = new Map<string, number>();
  const offerCards = new Map<string, number>();
  for (const row of reservations) {
    if (!row.seller_id) continue;
    reservationCards.set(row.seller_id, (reservationCards.get(row.seller_id) ?? 0) + Math.max(0, row.card_pence));
  }
  for (const row of offers) {
    offerCards.set(row.seller_id, (offerCards.get(row.seller_id) ?? 0) + Math.max(0, row.amount_pence));
  }
  const reservationPence = reservations.reduce((sum, row) => sum + Math.max(0, row.tail_pence), 0);
  const acceptedOfferPence = offers.reduce((sum, row) => sum + newOrderTailPence(row.amount_pence, parcelQuote([{ postageSize: row.postage_size, quantity: 1, unitPricePence: row.amount_pence, graded: false, cardsInListing: 1 }]).pence || POSTAGE_SIZES[0].onlinePence), 0);
  return { reservationPence, acceptedOfferPence, reservationCards, offerCards };
}

function parcelsFrom(shipments: ShipmentRow[], fees: Set<string>) {
  return shipments.map((row) => asParcel(row, fees.has(row.id)));
}

async function currentExposure(shipments: ShipmentRow[]) {
  const fees = await recordedDisputeFees();
  const parcels = parcelsFrom(shipments, fees);
  const debt = await sellerDebtReport();
  const pending = await pendingSources(shipments);
  const parts = parcels.reduce((sum, parcel) => {
    const split = parcelTailParts(parcel);
    return { windowPence: sum.windowPence + split.windowPence, olderPence: sum.olderPence + split.olderPence };
  }, { windowPence: 0, olderPence: 0 });
  const parcelPence = parts.windowPence + parts.olderPence;
  const base = exposureTotal({
    parcelPence,
    debtPence: debt.outstandingPence,
    reservationPence: pending.reservationPence,
    acceptedOfferPence: pending.acceptedOfferPence
  });
  const connected = await readConnectedExposure();
  const held = parcels.reduce((sum, parcel) => sum + parcelReserveOverlap(parcel), 0);
  const addition = additionalConnectedExposure(connected?.shortfallPence ?? null, held);
  return {
    ...parts,
    parcelPence,
    debtPence: debt.outstandingPence,
    reservationPence: pending.reservationPence,
    acceptedOfferPence: pending.acceptedOfferPence,
    exposurePence: exposureWithReserves(base, addition),
    stripeKnown: connected != null,
    reservationCards: pending.reservationCards,
    offerCards: pending.offerCards
  };
}

async function sellerApproved(sellerId: string) {
  const { data, error } = await supabaseAdmin().from("seller_approvals").select("approved").eq("user_id", sellerId).maybeSingle();
  if (error) {
    if (missingRisk(error.message)) return false;
    throw new Error(error.message);
  }
  return data?.approved === true;
}

async function sellerRecord(sellerId: string, shipments: ShipmentRow[], extraCards = 0): Promise<SellerRecord> {
  const mine = shipments.filter((row) => row.seller_id === sellerId);
  const released = await supabaseAdmin()
    .from("shipments")
    .select("hold_kind")
    .eq("seller_id", sellerId)
    .not("released_at", "is", null)
    .is("refunded_at", null);
  if (released.error) throw new Error(released.error.message);
  const successfulOrders = (released.data ?? []).filter((row) => row.hold_kind !== "chargeback").length;
  const debt = await sellerDebtState(sellerId);
  let stripeOwed = 0;
  if (!debt.hasRow) {
    const account = await supabaseAdmin().from("seller_payout_accounts").select("stripe_account_id").eq("user_id", sellerId).maybeSingle();
    if (!account.error && account.data?.stripe_account_id) stripeOwed = await sellerOwedPence(account.data.stripe_account_id);
  }
  const outstandingOrderPence = mine.reduce((sum, row) => {
    if (row.refunded_at) return sum;
    return sum + Math.max(0, Number(row.proceeds_pence) || 0) + Math.max(0, Number(row.commission_pence) || 0);
  }, 0) + extraCards;
  return {
    successfulOrders,
    openDisputes: mine.filter((row) => row.hold_kind === "chargeback").length,
    outstandingDebtPence: authoritativeDebt(debt.hasRow, debt.owedPence, stripeOwed),
    outstandingOrderPence,
    adminApproved: await sellerApproved(sellerId)
  };
}

const emptyRecord: SellerRecord = {
  successfulOrders: 0,
  openDisputes: 0,
  outstandingDebtPence: 0,
  outstandingOrderPence: 0,
  adminApproved: false
};

/** Remaining card room after open parcels. Null while the control is off. */
export async function sellerCardLimits(sellerIds: string[]) {
  const controls = await readRiskControls();
  if (!controls.enabled) return null;
  const shipments = await openShipments();
  const pending = await currentExposure(shipments);
  const limits = new Map<string, number>();
  for (const sellerId of [...new Set(sellerIds.filter(Boolean))]) {
    const extra = (pending.reservationCards.get(sellerId) ?? 0) + (pending.offerCards.get(sellerId) ?? 0);
    const record = await sellerRecord(sellerId, shipments, extra);
    const limit = sellerOrderLimit(record, controls.schedule).limitPence;
    limits.set(sellerId, Math.max(0, limit - record.outstandingOrderPence));
  }
  return limits;
}

/** A price above the seller’s own card limit. The platform budget is checked when somebody pays. */
export async function listingLimitMessage(sellerId: string, pricePence: number) {
  const controls = await readRiskControls();
  if (!controls.enabled) return null;
  try {
    const record = await sellerRecord(sellerId, []);
    const limit = sellerOrderLimit({ ...record, outstandingOrderPence: 0 }, controls.schedule);
    if (pricePence <= limit.limitPence) return null;
    return `This seller’s card limit is £${(limit.limitPence / 100).toFixed(2)} until their record allows more. ${limit.reason}`;
  } catch {
    return "The risk check could not be completed, so this price was not saved.";
  }
}

/** Offers use the same seller and budget rules as checkout, without reserving the budget. Checkout reserves it. */
export async function offerLimitMessage(sellerId: string, sellerName: string, cardPence: number, postagePence: number) {
  const controls = await readRiskControls();
  if (!controls.enabled) return null;
  try {
    const decision = await assessParts([{ sellerId, sellerName, cardPence, postagePence }]);
    return decision.error;
  } catch {
    return "The risk check could not be completed, so this offer was not saved.";
  }
}

async function assessParts(parts: RiskPart[]) {
  const controls = await readRiskControls();
  if (!controls.enabled) return { enabled: false as const, error: null, review: false, reviewMessage: "", exposureAfter: 0, controls, exposure: 0, records: new Map<string, SellerRecord>() };
  const shipments = await openShipments();
  const picture = await currentExposure(shipments);
  if (picture.exposurePence == null || unconfirmedExposureBlocksNewOrder(true, picture.exposurePence)) {
    return { enabled: true as const, error: "Stripe balances could not be read, so this order was not taken. You have not been charged.", review: false, reviewMessage: "", exposureAfter: 0, controls, exposure: 0, records: new Map<string, SellerRecord>() };
  }
  const exposure = picture.exposurePence;
  const records = new Map<string, SellerRecord>();
  for (const part of parts) {
    if (!part.sellerId || records.has(part.sellerId)) continue;
    const extra = (picture.reservationCards.get(part.sellerId) ?? 0) + (picture.offerCards.get(part.sellerId) ?? 0);
    records.set(part.sellerId, await sellerRecord(part.sellerId, shipments, extra));
  }
  const addedCards = new Map<string, number>();
  let running = exposure;
  let review = false;
  let reviewMessage = "";
  for (const part of parts) {
    const already = part.sellerId ? addedCards.get(part.sellerId) ?? 0 : 0;
    const base = part.sellerId ? records.get(part.sellerId) ?? emptyRecord : emptyRecord;
    const decision = decideNewOrder({
      enabled: true,
      sellerId: part.sellerId,
      sellerName: part.sellerName,
      cardPence: part.cardPence,
      postagePence: part.postagePence,
      record: { ...base, outstandingOrderPence: base.outstandingOrderPence + already },
      platformExposurePence: running,
      schedule: controls.schedule
    });
    if (!decision.allowed) return { enabled: true as const, error: decision.message, review: false, reviewMessage: "", exposureAfter: running, controls, exposure, records };
    if (decision.budgetReview) {
      review = true;
      reviewMessage = decision.message;
    }
    running += decision.tailPence;
    if (part.sellerId) addedCards.set(part.sellerId, already + part.cardPence);
  }
  return { enabled: true as const, error: null, review, reviewMessage, exposureAfter: running, controls, exposure, records };
}

/**
 * Reserves budget for a new checkout only.
 * Refunds, webhook handling, and payouts that are already due do not call this.
 * While the control is off, this does not read shipments and does not reserve anything.
 */
export async function reserveCheckout(parts: RiskPart[], buyerId: string) {
  const controls = await readRiskControls();
  if (!controls.enabled) return { ok: true as const, review: false };
  try {
    const assessed = await assessParts(parts);
    if (!assessed.enabled) return { ok: true as const, review: false };
    if (assessed.error) return { ok: false as const, error: assessed.error };
    let grantId: number | null = null;
    if (assessed.review) {
      const cards = parts.reduce((sum, part) => sum + part.cardPence, 0);
      grantId = await openRiskGrant(buyerId, cards);
      if (!grantId) {
        await queueRiskReview(buyerId, cards, Math.max(0, assessed.exposureAfter - assessed.exposure), assessed.exposureAfter);
        return { ok: false as const, error: assessed.reviewMessage || "This order reaches the shop’s review line. The shop has to approve it before you pay. You have not been charged." };
      }
    }
    const payload = parts.map((part) => {
      const decision = decideNewOrder({
        enabled: true,
        sellerId: part.sellerId,
        sellerName: part.sellerName,
        cardPence: part.cardPence,
        postagePence: part.postagePence,
        record: part.sellerId ? assessed.records.get(part.sellerId) ?? emptyRecord : emptyRecord,
        platformExposurePence: assessed.exposure,
        schedule: assessed.controls.schedule
      });
      return {
        seller: part.sellerId,
        offer: part.offerId ?? null,
        cards: part.cardPence,
        tail: decision.tailPence,
        outstanding: part.sellerId ? (assessed.records.get(part.sellerId)?.outstandingOrderPence ?? 0) : 0,
        limit: decision.limitPence
      };
    });
    const reserved = await supabaseAdmin().rpc("risk_reserve", {
      p_parts: payload,
      p_platform: assessed.exposure,
      p_budget: assessed.controls.schedule.budgetPence
    });
    if (reserved.error) {
      if (missingRisk(reserved.error.message)) {
        return { ok: false as const, error: "Seller limits are turned on, but the reservation check is not in the database yet. This order was not taken." };
      }
      throw new Error(reserved.error.message);
    }
    if (reserved.data === "off") return { ok: true as const, review: false };
    if (reserved.data === "ok") {
      if (grantId) await supabaseAdmin().from("risk_reviews").update({ consumed_at: new Date().toISOString() }).eq("id", grantId);
      return { ok: true as const, review: false };
    }
    if (reserved.data === "seller") {
      return { ok: false as const, error: assessed.error ?? "This seller’s open orders already use their card limit." };
    }
    return { ok: false as const, error: "The shop’s risk budget is already in use, so this order was not taken." };
  } catch {
    return { ok: false as const, error: "The risk check could not be completed, so this order was not taken." };
  }
}

export async function riskSnapshot() {
  const controls = await readRiskControls();
  try {
    const shipments = controls.stored ? await openShipments() : [];
    const picture = controls.stored ? await currentExposure(shipments) : null;
    return {
      enabled: controls.enabled,
      stored: controls.stored,
      schedule: controls.schedule,
      exposurePence: picture ? picture.exposurePence : (controls.stored ? 0 : null),
      debtPence: picture?.debtPence ?? (controls.stored ? 0 : null),
      parcelTailsPence: picture?.parcelPence ?? (controls.stored ? 0 : null),
      windowPence: picture?.windowPence ?? (controls.stored ? 0 : null),
      olderPence: picture?.olderPence ?? (controls.stored ? 0 : null),
      reservationPence: picture?.reservationPence ?? (controls.stored ? 0 : null),
      acceptedOfferPence: picture?.acceptedOfferPence ?? (controls.stored ? 0 : null)
    };
  } catch {
    return {
      enabled: controls.enabled,
      stored: controls.stored,
      schedule: controls.schedule,
      exposurePence: null,
      debtPence: null,
      parcelTailsPence: null,
      windowPence: null,
      olderPence: null,
      reservationPence: null,
      acceptedOfferPence: null
    };
  }
}

async function openRiskGrant(buyerId: string, cardPence: number) {
  const { data, error } = await supabaseAdmin().from("risk_reviews").select("id,card_pence").eq("buyer_id", buyerId).eq("status", "approved").is("consumed_at", null).order("created_at", { ascending: true }).limit(5);
  if (error) {
    if (missingRisk(error.message)) return null;
    throw new Error(error.message);
  }
  const match = (data ?? []).find((row) => Number(row.card_pence) >= cardPence);
  return match ? Number(match.id) : null;
}

async function queueRiskReview(buyerId: string, cardPence: number, tailPence: number, exposurePence: number) {
  const existing = await supabaseAdmin().from("risk_reviews").select("id").eq("buyer_id", buyerId).eq("status", "pending").eq("card_pence", cardPence).limit(1);
  if (existing.error) throw new Error(existing.error.message);
  if ((existing.data ?? []).length > 0) return;
  const inserted = await supabaseAdmin().from("risk_reviews").insert({
    buyer_id: buyerId,
    summary: "A new order reached the review line. The buyer has not been charged.",
    card_pence: cardPence,
    tail_pence: tailPence,
    exposure_pence: exposurePence,
    status: "pending"
  });
  if (inserted.error) throw new Error(inserted.error.message);
}

export async function pendingRiskReviews() {
  const { data, error } = await supabaseAdmin().from("risk_reviews").select("id,summary,card_pence,tail_pence,exposure_pence,status,created_at").eq("status", "pending").order("created_at", { ascending: false }).limit(20);
  if (error) {
    if (missingRisk(error.message)) return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => ({
    id: Number(row.id),
    summary: String(row.summary ?? ""),
    cardPence: Number(row.card_pence) || 0,
    tailPence: Number(row.tail_pence) || 0,
    exposurePence: Number(row.exposure_pence) || 0,
    status: String(row.status),
    createdAt: String(row.created_at ?? "")
  }));
}

export async function decideRiskReview(id: number, approve: boolean) {
  const { data, error } = await supabaseAdmin().from("risk_reviews").update({
    status: approve ? "approved" : "declined",
    decided_at: new Date().toISOString()
  }).eq("id", id).eq("status", "pending").select("id").maybeSingle();
  if (error) {
    if (missingRisk(error.message)) return { stored: false as const };
    throw new Error(error.message);
  }
  return { stored: true as const, updated: Boolean(data) };
}
