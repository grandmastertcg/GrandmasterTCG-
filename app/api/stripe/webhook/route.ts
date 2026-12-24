import { NextRequest, NextResponse } from "next/server";
import { stripeClient } from "@/lib/stripe";
import { finalizeCheckout, holdChargeback, recoverPaidSellers, reopenFailedRefund, repayChargeback, syncDisputeFee } from "@/lib/fulfillment";
import { releaseCheckoutStock, releaseExpiredCheckoutStock } from "@/lib/checkout-holds";
import { releaseOfferSession } from "@/lib/offer-store";
import { claimStripeEvent, disputeIsStale, failStripeEvent, finishStripeEvent, newerDisputeEvents, type StripeEventRecord } from "@/lib/stripe-events";
import { webhookRequestRejection } from "@/lib/payment-guards";

type StripeEvent = {
  id: string;
  type: string;
  created: number;
  livemode: boolean;
  data: { object: Record<string, unknown> };
};

function chargeIdOf(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof value.id === "string") return value.id;
  return null;
}

function eventRecord(event: StripeEvent): StripeEventRecord {
  const object = event.data.object;
  const dispute = event.type.startsWith("charge.dispute.");
  return {
    id: event.id,
    type: event.type,
    objectId: typeof object.id === "string" ? object.id : null,
    chargeId: dispute ? chargeIdOf(object.charge) : null,
    detail: typeof object.status === "string" ? object.status : typeof object.payment_status === "string" ? object.payment_status : null,
    created: event.created,
    livemode: event.livemode
  };
}

async function applyEvent(event: StripeEvent): Promise<"applied" | "skipped"> {
  if (event.type.startsWith("charge.dispute.")) {
    const dispute = event.data.object;
    const chargeId = chargeIdOf(dispute.charge);
    const disputeId = typeof dispute.id === "string" ? dispute.id : "";
    if (!chargeId || !disputeId) return "applied";
    const later = await newerDisputeEvents(disputeId, event.created);
    if (disputeIsStale(event.type, later)) return "skipped" as const;
    const status = typeof dispute.status === "string" ? dispute.status : "";
    const won = status === "won" || status === "warning_closed";
    if (event.type === "charge.dispute.created") await holdChargeback(chargeId);
    if (event.type === "charge.dispute.funds_withdrawn") {
      const amount = typeof dispute.amount === "number" ? dispute.amount : undefined;
      await recoverPaidSellers(chargeId, amount);
      await syncDisputeFee(chargeId, disputeId);
    }
    if (event.type === "charge.dispute.funds_reinstated" || (event.type === "charge.dispute.closed" && won)) {
      await repayChargeback(chargeId, disputeId);
      await syncDisputeFee(chargeId, disputeId);
    }
    if (event.type === "charge.dispute.closed" && status === "lost") await syncDisputeFee(chargeId, disputeId);
    return "applied" as const;
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;
    const delayedPayment = event.type === "checkout.session.async_payment_succeeded";
    if ((delayedPayment || session.payment_status === "paid") && typeof session.id === "string") {
      await finalizeCheckout(session.id, event.created);
    }
  }
  if ((event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") && typeof event.data.object.id === "string") {
    await releaseOfferSession(event.data.object.id);
    await releaseCheckoutStock(event.data.object.id);
  }
  if (event.type === "refund.failed") {
    await reopenFailedRefund(event.data.object);
  }
  await releaseExpiredCheckoutStock();
  return "applied" as const;
}

export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  const rejection = webhookRequestRejection(secret, signature);
  if (rejection || !secret || !signature) {
    return NextResponse.json({ error: rejection?.error ?? "Invalid webhook signature." }, { status: rejection?.status ?? 400 });
  }

  const payload = await request.text();
  let event: StripeEvent;
  try {
    event = stripeClient().webhooks.constructEvent(payload, signature, secret) as unknown as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  let claim: "process" | "skip" | "busy" | "untracked";
  try {
    claim = await claimStripeEvent(eventRecord(event));
  } catch (error) {
    const message = error instanceof Error ? error.message : "The webhook event could not be recorded.";
    console.error(`[stripe-webhook] ${event.id} ${message}`);
    return NextResponse.json({ error: message }, { status: 500 });
  }
  if (claim === "skip") return NextResponse.json({ received: true, duplicate: true });
  if (claim === "busy") return NextResponse.json({ error: "This webhook event is already being processed." }, { status: 500 });

  try {
    const result = await applyEvent(event);
    if (claim === "process") await finishStripeEvent(event.id, result);
    return NextResponse.json({ received: true });
  } catch (error) {
    const message = claim === "process" ? await failStripeEvent(event.id, error) : (error instanceof Error ? error.message : "The webhook could not be completed.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
