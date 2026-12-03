import { NextRequest, NextResponse } from "next/server";
import { PAYOUT_REVIEW_PENCE } from "@/lib/commission";
import { supabaseAdmin } from "@/lib/supabase";
import { userFromRequest } from "@/lib/require-user";
import { holdUnpostedSales } from "@/lib/fulfillment";

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return null;
  const { data } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return data ? user : null;
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });

  try {
    await holdUnpostedSales();
  } catch {
    // The list below still shows holds that were saved earlier.
  }
  const db = supabaseAdmin();
  const { data: shipments, error } = await db.from("shipments").select("id,seller_id,seller_name,hold_kind,hold_reason,hold_at,proceeds_pence,commission_pence,stripe_fee_pence,carrier,tracking_number,order_id,orders!inner(customer_email,status)").not("hold_at", "is", null).is("refunded_at", null).eq("orders.status", "paid").order("hold_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const waitingQuery = await db.from("shipments").select("id,seller_id,seller_name,proceeds_pence,commission_pence,stripe_fee_pence,carrier,tracking_number,arrival_asked_at,order_id,orders!inner(customer_email,status)").not("tracking_number", "is", null).not("arrival_asked_at", "is", null).is("delivered_at", null).is("received_at", null).is("hold_at", null).is("refunded_at", null).is("transfer_id", null).is("released_at", null).eq("orders.status", "paid");
  const waiting = waitingQuery.error && /arrival_asked_at|delivered_at|received_at|released_at/.test(waitingQuery.error.message) ? [] : (waitingQuery.data ?? []);
  const reviewQuery = await db.from("shipments").select("id,seller_id,seller_name,proceeds_pence,commission_pence,stripe_fee_pence,carrier,tracking_number,order_id,orders!inner(customer_email,status)").is("payout_approved_at", null).is("hold_at", null).is("refunded_at", null).is("transfer_id", null).is("released_at", null).eq("orders.status", "paid");
  const reviewRows = reviewQuery.error && /payout_approved_at|released_at/.test(reviewQuery.error.message) ? [] : (reviewQuery.data ?? []);
  const heldIds = new Set((shipments ?? []).map((shipment) => shipment.id));
  const listed = new Set([...(shipments ?? []).map((shipment) => shipment.id), ...waiting.map((shipment) => shipment.id)]);
  const orderIds = [...new Set([...(shipments ?? []), ...waiting, ...reviewRows].map((shipment) => shipment.order_id))];
  const { data: items } = orderIds.length
    ? await db.from("order_items").select("order_id,seller_id,product_name,quantity,unit_price_pence").in("order_id", orderIds)
    : { data: [] };
  function cardPence(shipment: { order_id: string; seller_id: string | null }) {
    return (items ?? [])
      .filter((item) => item.order_id === shipment.order_id && (item.seller_id ?? "shop") === (shipment.seller_id ?? "shop"))
      .reduce((sum, item) => sum + item.unit_price_pence * item.quantity, 0);
  }
  const review = reviewRows.filter((shipment) => !listed.has(shipment.id) && cardPence(shipment) > PAYOUT_REVIEW_PENCE);
  const all = [...(shipments ?? []), ...waiting.filter((shipment) => !heldIds.has(shipment.id)), ...review];

  return NextResponse.json({
    requests: all.map((shipment) => {
      const order = Array.isArray(shipment.orders) ? shipment.orders[0] : shipment.orders;
      const related = (items ?? []).filter((item) => item.order_id === shipment.order_id && (item.seller_id ?? "shop") === (shipment.seller_id ?? "shop"));
      const overReview = cardPence(shipment) > PAYOUT_REVIEW_PENCE;
      const held = "hold_kind" in shipment && shipment.hold_kind ? shipment.hold_kind : "";
      return {
        id: shipment.id,
        sellerName: shipment.seller_name || "GrandmasterTCG",
        email: order?.customer_email ?? null,
        kind: held || (overReview ? "review" : "check"),
        reason: held && "hold_reason" in shipment && shipment.hold_reason
          ? shipment.hold_reason
          : overReview
            ? "The cards in this parcel are over £500. The seller is not paid until you approve the payout."
            : "The courier has not shown a delivery, and the buyer has not confirmed the parcel.",
        askedAt: "hold_at" in shipment && shipment.hold_at ? shipment.hold_at : ("arrival_asked_at" in shipment ? shipment.arrival_asked_at : null),
        carrier: shipment.carrier,
        trackingNumber: shipment.tracking_number,
        refundPence: shipment.proceeds_pence + shipment.commission_pence + (shipment.stripe_fee_pence ?? 0),
        items: related.map((item) => ({ name: item.product_name, quantity: item.quantity }))
      };
    })
  });
}
