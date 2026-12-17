import { NextRequest, NextResponse } from "next/server";
import { requireFreshAuth, requireShopAdmin } from "@/lib/admin-guard";
import { refundStepAction } from "@/lib/admin-mfa";
import { approvePayout, paySeller, refundShipment, releaseHold } from "@/lib/fulfillment";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown parcel." }, { status: 400 });
  const body = await request.json();
  const action = String(body.action ?? "");
  const step = refundStepAction(action);
  if (!step) return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const confirmed = await requireFreshAuth(request, admin, step);
  if (!confirmed.ok) return confirmed.response;

  try {
    if (action === "refund") {
      await refundShipment(id);
      return NextResponse.json({ ok: true, message: "The buyer has been refunded. If the seller was already paid, Stripe takes that payout back from their balance or their bank." });
    }
    if (action === "release") {
      await releaseHold(id);
      await paySeller(id);
      return NextResponse.json({ ok: true, message: "The request is closed. The seller is paid an hour after the buyer confirms, or 14 days after the courier shows the parcel delivered." });
    }
    if (action === "approve") {
      await approvePayout(id);
      return NextResponse.json({ ok: true, message: "Approved. A parcel over £500 is still paid an hour after the buyer confirms, or 14 days after delivery. A parcel with no delivery scan is paid now." });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "That refund could not be completed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
