import { supabaseAdmin } from "@/lib/supabase";
import { decideStripeClaim, skipStaleDispute, type DisputeFact } from "@/lib/payment-guards";

const LEASE_MS = 2 * 60 * 1000;

export type StripeEventRecord = {
  id: string;
  type: string;
  objectId: string | null;
  chargeId: string | null;
  detail: string | null;
  created: number;
  livemode: boolean;
};

type ClaimRow = { status: "processing" | "processed" | "failed"; attempt_count: number; updated_at: string };

export function trackingUnavailable(message: string) {
  return /stripe_events/i.test(message) && /does not exist|schema cache|could not find|relation/i.test(message);
}

function uniqueViolation(message: string) {
  return /duplicate key|stripe_events_pkey|23505/i.test(message);
}

function clip(error: unknown) {
  const message = error instanceof Error ? error.message : "The webhook could not be completed.";
  return message.slice(0, 500);
}

export async function claimStripeEvent(event: StripeEventRecord) {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const inserted = await db.from("stripe_events").insert({
    id: event.id,
    event_type: event.type,
    object_id: event.objectId,
    charge_id: event.chargeId,
    detail: event.detail,
    stripe_created: event.created,
    livemode: event.livemode,
    status: "processing",
    attempt_count: 1,
    updated_at: now
  }).select("id").maybeSingle();
  if (inserted.data) return "process" as const;
  if (inserted.error && trackingUnavailable(inserted.error.message)) return "untracked" as const;
  if (inserted.error && !uniqueViolation(inserted.error.message)) throw new Error(inserted.error.message);

  const existing = await db.from("stripe_events").select("status,attempt_count,updated_at").eq("id", event.id).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  const row = existing.data as ClaimRow | null;
  if (!row) throw new Error("The webhook event could not be claimed.");
  const decision = decideStripeClaim({ status: row.status, updatedAt: new Date(row.updated_at).getTime() }, Date.now(), LEASE_MS);
  if (decision !== "process") return decision;

  const claim = db.from("stripe_events").update({
    status: "processing",
    attempt_count: row.attempt_count + 1,
    last_error: null,
    detail: event.detail,
    updated_at: now
  }).eq("id", event.id);
  const narrowed = row.status === "failed"
    ? claim.eq("status", "failed")
    : claim.eq("status", "processing").eq("updated_at", row.updated_at);
  const { data, error } = await narrowed.select("id").maybeSingle();
  if (error) throw new Error(error.message);
  return data ? "process" as const : "busy" as const;
}

export async function newerDisputeEvents(objectId: string, created: number): Promise<DisputeFact[]> {
  const db = supabaseAdmin();
  const { data, error } = await db.from("stripe_events").select("event_type,detail").eq("object_id", objectId).eq("status", "processed").gt("stripe_created", created);
  if (error) {
    if (trackingUnavailable(error.message)) return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => ({ type: row.event_type, detail: row.detail }));
}

export function disputeIsStale(eventType: string, later: DisputeFact[]) {
  return skipStaleDispute(eventType, later);
}

export async function finishStripeEvent(id: string, result: "applied" | "skipped") {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const { error } = await db.from("stripe_events").update({
    status: "processed",
    last_error: result === "skipped" ? "A newer dispute event was already applied." : null,
    processed_at: now,
    updated_at: now
  }).eq("id", id);
  if (error && !trackingUnavailable(error.message)) throw new Error(error.message);
}

export async function failStripeEvent(id: string, error: unknown) {
  const message = clip(error);
  console.error(`[stripe-webhook] ${id} ${message}`);
  const db = supabaseAdmin();
  const saved = await db.from("stripe_events").update({
    status: "failed",
    last_error: message,
    updated_at: new Date().toISOString()
  }).eq("id", id);
  if (saved.error && !trackingUnavailable(saved.error.message)) console.error(`[stripe-webhook] ${id} could not record the failure`);
  return message;
}
