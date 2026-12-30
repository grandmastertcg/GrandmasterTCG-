import { stripPersonalMetadata } from "@/lib/photo-metadata";
import { photoKind } from "@/lib/photos";
import { parcelRefundPence } from "@/lib/payment-guards";
import { refundShipment, reopenFailedRefund } from "@/lib/fulfillment";
import { stripeClient } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { canTransitionCase, caseKindLabel, type CaseKind, type CaseStatus } from "@/lib/round2-status";
import { notifyOrderParties, recordAccountNotice } from "@/lib/account-notifications";

export const CASE_KINDS = ["missing_card", "incorrect_card", "condition", "damaged", "counterfeit", "undelivered", "support"] as const;

type CaseRow = {
  id: string;
  shipment_id: string;
  order_id: string;
  buyer_id: string;
  seller_id: string | null;
  kind: CaseKind;
  status: CaseStatus;
  reason: string;
  seller_response: string;
  decision: string;
  refund_pence: number | null;
  created_at: string;
  updated_at: string;
};

function publicCase(row: CaseRow, events: { kind: string; detail: string; created_at: string }[]) {
  return {
    id: row.id,
    shipmentId: row.shipment_id,
    orderId: row.order_id,
    kind: row.kind,
    kindLabel: caseKindLabel(row.kind),
    status: row.status,
    reason: row.reason,
    sellerResponse: row.seller_response,
    decision: row.decision,
    refundPence: row.refund_pence,
    timeline: events.map((event) => ({ kind: event.kind, detail: event.detail, at: event.created_at }))
  };
}

async function addEvent(caseId: string, actorId: string | null, kind: string, detail: string) {
  const db = supabaseAdmin();
  const inserted = await db.from("protection_events").insert({ case_id: caseId, actor_id: actorId, kind, detail: detail.slice(0, 500) });
  if (inserted.error && !/protection_events|schema cache/i.test(inserted.error.message)) throw new Error(inserted.error.message);
}

export async function listCases(userId: string) {
  const db = supabaseAdmin();
  const loaded = await db.from("protection_cases").select("id,shipment_id,order_id,buyer_id,seller_id,kind,status,reason,seller_response,decision,refund_pence,created_at,updated_at").or(`buyer_id.eq.${userId},seller_id.eq.${userId}`).order("created_at", { ascending: false });
  if (loaded.error) {
    if (/protection_cases|schema cache/i.test(loaded.error.message)) return [];
    throw new Error(loaded.error.message);
  }
  const rows = (loaded.data ?? []) as CaseRow[];
  const ids = rows.map((row) => row.id);
  const events = ids.length
    ? await db.from("protection_events").select("case_id,kind,detail,created_at").in("case_id", ids).order("created_at", { ascending: true })
    : { data: [] as { case_id: string; kind: string; detail: string; created_at: string }[], error: null };
  return rows.map((row) => publicCase(row, (events.error ? [] : events.data ?? []).filter((event) => event.case_id === row.id)));
}

export async function openCase(input: { userId: string; shipmentId: string; kind: string; reason: string }) {
  if (!(CASE_KINDS as readonly string[]).includes(input.kind)) throw new Error("Choose the problem that matches this parcel.");
  const reason = input.reason.trim();
  if (reason.length < 8 || reason.length > 500) throw new Error("Explain the problem in a short message.");
  const db = supabaseAdmin();
  const shipment = await db.from("shipments").select("id,order_id,seller_id,refunded_at,orders!inner(buyer_id,status)").eq("id", input.shipmentId).maybeSingle();
  if (shipment.error || !shipment.data) throw new Error("Unknown parcel.");
  const order = Array.isArray(shipment.data.orders) ? shipment.data.orders[0] : shipment.data.orders;
  if (order?.buyer_id !== input.userId) throw new Error("Only the buyer can open this case.");
  if (order?.status !== "paid") throw new Error("This order is not paid yet.");
  if (shipment.data.refunded_at) throw new Error("This parcel has already been refunded.");
  const existing = await db.from("protection_cases").select("id,status").eq("shipment_id", input.shipmentId).not("status", "in", "(closed,decided_release)").maybeSingle();
  if (existing.data) throw new Error("This parcel already has an open case.");
  const inserted = await db.from("protection_cases").insert({
    shipment_id: input.shipmentId,
    order_id: shipment.data.order_id,
    buyer_id: input.userId,
    seller_id: shipment.data.seller_id,
    kind: input.kind,
    reason
  }).select("id").single();
  if (inserted.error || !inserted.data) {
    if (inserted.error?.code === "23505") throw new Error("This parcel already has an open case.");
    throw new Error(inserted.error?.message || "The case could not be opened.");
  }
  await db.from("shipments").update({
    hold_kind: "dispute",
    hold_reason: reason,
    hold_at: new Date().toISOString(),
    payout_error: "Payout is on hold because the buyer opened a protection case."
  }).eq("id", input.shipmentId).is("transfer_id", null).is("released_at", null).is("hold_at", null);
  await addEvent(inserted.data.id, input.userId, "opened", caseKindLabel(input.kind as CaseKind));
  await notifyOrderParties({
    orderId: shipment.data.order_id,
    shipmentId: input.shipmentId,
    kind: "dispute_opened",
    title: "Protection case opened",
    body: "A buyer opened a protection case. The seller payout is on hold.",
    buyer: true,
    seller: true
  });
  return inserted.data.id as string;
}

export async function respondToCase(input: { userId: string; caseId: string; response: string }) {
  const text = input.response.trim();
  if (text.length < 8 || text.length > 500) throw new Error("Write a short response.");
  const db = supabaseAdmin();
  const loaded = await db.from("protection_cases").select("id,seller_id,status").eq("id", input.caseId).maybeSingle();
  if (!loaded.data || loaded.data.seller_id !== input.userId) throw new Error("Only the seller on this parcel can respond.");
  if (!canTransitionCase(loaded.data.status as CaseStatus, "seller_responded")) throw new Error("That case cannot be updated now.");
  const updated = await db.from("protection_cases").update({ seller_response: text, status: "seller_responded", updated_at: new Date().toISOString() }).eq("id", input.caseId).eq("status", loaded.data.status).select("id").maybeSingle();
  if (!updated.data) throw new Error("That case changed before the response was saved.");
  await addEvent(input.caseId, input.userId, "seller_response", "The seller responded.");
  const parent = await db.from("protection_cases").select("order_id,buyer_id,shipment_id").eq("id", input.caseId).maybeSingle();
  if (parent.data?.buyer_id) {
    await recordAccountNotice({
      ownerId: parent.data.buyer_id,
      kind: "seller_response",
      title: "Seller responded",
      body: "The seller responded to this protection case.",
      refId: input.caseId,
      audience: "buyer"
    });
  }
}

export async function attachEvidence(input: { userId: string; caseId: string; bytes: Uint8Array; mime: string }) {
  const kind = photoKind(input.bytes, input.mime);
  if (!kind) throw new Error("Use a JPG, PNG or WebP photo under 4 MB.");
  const cleaned = stripPersonalMetadata(input.bytes, kind);
  if (!cleaned) throw new Error("Use a JPG, PNG or WebP photo under 4 MB.");
  const db = supabaseAdmin();
  const loaded = await db.from("protection_cases").select("id,buyer_id,seller_id").eq("id", input.caseId).maybeSingle();
  if (!loaded.data || (loaded.data.buyer_id !== input.userId && loaded.data.seller_id !== input.userId)) throw new Error("You cannot add evidence to this case.");
  const path = `${input.userId}/${input.caseId}/${crypto.randomUUID()}.${kind}`;
  const uploaded = await db.storage.from("card-photos").upload(path, cleaned, { contentType: kind === "jpg" ? "image/jpeg" : kind === "png" ? "image/png" : "image/webp", upsert: false });
  if (uploaded.error) throw new Error("The evidence could not be saved.");
  const inserted = await db.from("protection_evidence").insert({ case_id: input.caseId, owner_id: input.userId, storage_path: path });
  if (inserted.error) throw new Error("The evidence could not be recorded.");
  await addEvent(input.caseId, input.userId, "evidence", "Evidence was added.");
}

export async function sendCaseToAdmin(input: { userId: string; caseId: string; isAdmin: boolean }) {
  const db = supabaseAdmin();
  const loaded = await db.from("protection_cases").select("id,buyer_id,seller_id,status").eq("id", input.caseId).maybeSingle();
  if (!loaded.data) throw new Error("Unknown case.");
  if (!input.isAdmin && loaded.data.buyer_id !== input.userId && loaded.data.seller_id !== input.userId) throw new Error("You cannot update this case.");
  if (!canTransitionCase(loaded.data.status as CaseStatus, "awaiting_admin")) throw new Error("That case cannot go to the administrator now.");
  const updated = await db.from("protection_cases").update({ status: "awaiting_admin", updated_at: new Date().toISOString() }).eq("id", input.caseId).eq("status", loaded.data.status).select("id").maybeSingle();
  if (!updated.data) throw new Error("That case changed before it was sent for review.");
  await addEvent(input.caseId, input.userId, "awaiting_admin", "The case is waiting for an administrator.");
}

async function executePartialRefund(caseId: string, shipmentId: string, amount: number) {
  const db = supabaseAdmin();
  const shipment = await db.from("shipments").select("id,proceeds_pence,commission_pence,stripe_fee_pence,refunded_at,hold_at,order_id").eq("id", shipmentId).maybeSingle();
  if (shipment.error || !shipment.data) throw new Error("Unknown parcel.");
  if (shipment.data.refunded_at) throw new Error("This parcel has already been refunded.");
  if (!shipment.data.hold_at) throw new Error("A partial refund needs an open hold.");
  const maximum = parcelRefundPence(shipment.data);
  if (!Number.isInteger(amount) || amount <= 0 || amount >= maximum) throw new Error("A partial refund must be less than the parcel total.");
  const { data: order } = await db.from("orders").select("charge_id").eq("id", shipment.data.order_id).maybeSingle();
  if (!order?.charge_id) throw new Error("The card payment is not ready to refund.");
  const stripe = stripeClient();
  const existingRefunds = await stripe.refunds.list({ charge: order.charge_id, limit: 100 });
  const caseRefunds = existingRefunds.data.filter((refund) => refund.metadata?.case_id === caseId);
  const existingRefund = caseRefunds.find((refund) => refund.status !== "failed" && refund.status !== "canceled");
  if (existingRefund) return existingRefund.id;
  if (existingRefunds.has_more) throw new Error("The existing refund could not be confirmed, so another one was not sent.");
  try {
    const refund = await stripe.refunds.create({
      charge: order.charge_id,
      amount,
      metadata: { shipment_id: shipmentId, case_id: caseId, partial: "1" }
    }, { idempotencyKey: `refund_partial_${caseId}` });
    if (refund.status === "failed" || refund.status === "canceled") {
      await reopenFailedRefund({ id: refund.id, metadata: { shipment_id: shipmentId }, failure_reason: refund.failure_reason ?? "failed" });
      throw new Error("The card refund failed. The buyer is still owed this parcel.");
    }
    return refund.id;
  } catch (error) {
    if (error instanceof Error && /still owed/.test(error.message)) throw error;
    await db.from("shipments").update({
      hold_at: shipment.data.hold_at,
      hold_kind: "refund_failed",
      hold_reason: "The card refund failed. The buyer is still owed this parcel.",
      payout_error: "The card refund failed. The buyer is still owed this parcel."
    }).eq("id", shipmentId);
    throw new Error("The card refund failed. The buyer is still owed this parcel.");
  }
}

export async function decideCase(input: { adminId: string; caseId: string; status: CaseStatus; decision: string; refundPence?: number | null }) {
  const decision = input.decision.trim();
  if (decision.length < 8 || decision.length > 500) throw new Error("Record a short decision.");
  const db = supabaseAdmin();
  const loaded = await db.from("protection_cases").select("id,status,shipment_id").eq("id", input.caseId).maybeSingle();
  if (!loaded.data) throw new Error("Unknown case.");
  if (!canTransitionCase(loaded.data.status as CaseStatus, input.status)) throw new Error("That decision is not available from the current case status.");
  if (input.status === "decided_partial_refund" && (!Number.isInteger(input.refundPence) || (input.refundPence ?? 0) <= 0)) throw new Error("Enter the partial refund amount.");
  if (input.status === "decided_refund") await refundShipment(loaded.data.shipment_id);
  if (input.status === "decided_partial_refund") await executePartialRefund(input.caseId, loaded.data.shipment_id, input.refundPence ?? 0);
  const updated = await db.from("protection_cases").update({
    status: input.status,
    decision,
    refund_pence: input.refundPence ?? null,
    updated_at: new Date().toISOString()
  }).eq("id", input.caseId).eq("status", loaded.data.status).select("id").maybeSingle();
  if (!updated.data) throw new Error("That case changed before the decision was saved.");
  if (input.status === "decided_release") {
    await db.from("shipments").update({ hold_at: null, hold_kind: null, hold_reason: null, payout_error: null }).eq("id", loaded.data.shipment_id).eq("hold_kind", "dispute");
  }
  await addEvent(input.caseId, input.adminId, "decision", decision);
  const parent = await db.from("protection_cases").select("order_id,shipment_id").eq("id", input.caseId).maybeSingle();
  if (parent.data?.order_id) {
    await notifyOrderParties({
      orderId: parent.data.order_id,
      shipmentId: parent.data.shipment_id,
      kind: "admin_decision",
      title: "Administrator decision",
      body: "An administrator recorded a decision on this case.",
      buyer: true,
      seller: true
    });
  }
}

export async function loadEvidencePath(userId: string, caseId: string, evidenceId: string, isAdmin: boolean) {
  const db = supabaseAdmin();
  const loaded = await db.from("protection_evidence").select("id,storage_path,case_id,protection_cases!inner(buyer_id,seller_id)").eq("id", evidenceId).eq("case_id", caseId).maybeSingle();
  if (!loaded.data) throw new Error("Unknown evidence.");
  const parent = Array.isArray(loaded.data.protection_cases) ? loaded.data.protection_cases[0] : loaded.data.protection_cases;
  if (!isAdmin && parent?.buyer_id !== userId && parent?.seller_id !== userId) throw new Error("You cannot view this evidence.");
  return loaded.data.storage_path as string;
}
