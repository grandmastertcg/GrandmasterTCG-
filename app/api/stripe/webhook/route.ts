import { NextRequest, NextResponse } from "next/server";
import { stripeClient } from "@/lib/stripe";
import { finalizeCheckout, holdChargeback, recoverPaidSellers, repayChargeback, syncDisputeFee } from "@/lib/fulfillment";

export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 500 });
  }

  const payload = await request.text();
  let event;
  try {
    event = stripeClient().webhooks.constructEvent(payload, signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  if (event.type === "charge.dispute.created" || event.type === "charge.dispute.funds_withdrawn" || event.type === "charge.dispute.funds_reinstated" || event.type === "charge.dispute.closed") {
    const dispute = event.data.object;
    const charge = dispute.charge;
    const chargeId = typeof charge === "string" ? charge : charge?.id;
    if (chargeId) {
      try {
        if (event.type === "charge.dispute.created") await holdChargeback(chargeId);
        if (event.type === "charge.dispute.funds_withdrawn") {
          await recoverPaidSellers(chargeId, dispute.amount);
          await syncDisputeFee(chargeId, dispute.id);
        }
        const won = dispute.status === "won" || dispute.status === "warning_closed";
        if (event.type === "charge.dispute.funds_reinstated" || (event.type === "charge.dispute.closed" && won)) {
          await repayChargeback(chargeId, dispute.id);
          await syncDisputeFee(chargeId, dispute.id);
        }
        if (event.type === "charge.dispute.closed" && dispute.status === "lost") await syncDisputeFee(chargeId, dispute.id);
      } catch (error) {
        const message = error instanceof Error ? error.message : "The seller payout could not be recovered.";
        return NextResponse.json({ error: message }, { status: 500 });
      }
    }
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    if (session.payment_status === "paid") {
      try {
        await finalizeCheckout(session.id);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Order could not be finalised.";
        return NextResponse.json({ error: message }, { status: 500 });
      }
    }
  }

  return NextResponse.json({ received: true });
}
