import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { userFromRequest } from "@/lib/require-user";

type Address = { line1?: string; line2?: string; city?: string; state?: string; postal_code?: string; country?: string };

type OrderRow = {
  id: string;
  customer_email: string | null;
  total_pence: number;
  commission_pence: number | null;
  shipping_name: string | null;
  shipping_address: Address | null;
  paid_at: string | null;
  created_at: string | null;
};

type ShipmentRow = {
  id: string;
  order_id: string;
  seller_id: string | null;
  seller_name: string | null;
  carrier: string | null;
  tracking_number: string | null;
  received_at: string | null;
  delivered_at: string | null;
  refunded_at: string | null;
  transfer_id: string | null;
  released_at: string | null;
  hold_at: string | null;
  hold_kind: string | null;
  proceeds_pence: number;
  commission_pence: number;
  stripe_fee_pence: number | null;
};

function addressText(name: string | null, address: Address | null) {
  const lines = [name, address?.line1, address?.line2, address?.city, address?.state, address?.postal_code, address?.country];
  return lines.filter(Boolean).join(", ");
}

function parcelState(shipment: ShipmentRow) {
  const paid = Boolean(shipment.transfer_id || shipment.released_at);
  const pay = paid ? "The seller has been paid." : "The seller has not been paid.";
  if (shipment.refunded_at) return "Refunded to the buyer.";
  if (shipment.hold_at) {
    const reason = shipment.hold_kind === "refund" ? "The buyer asked for a refund." : shipment.hold_kind === "unposted" ? "No tracking number within 5 days." : shipment.hold_kind === "oversold" ? "The card sold out at payment." : "The buyer opened a dispute.";
    return `${reason} ${pay}`;
  }
  if (!shipment.tracking_number) return `Waiting for a tracking number. ${pay}`;
  if (shipment.received_at) return `The buyer confirmed this. ${pay}`;
  if (shipment.delivered_at) return `The courier shows this delivered. ${pay}`;
  return `In the post${shipment.carrier ? ` with ${shipment.carrier}` : ""}. ${pay}`;
}

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return null;
  const { data } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return data ? user : null;
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });

  const db = supabaseAdmin();
  const first = await db.from("orders").select("id,customer_email,total_pence,commission_pence,shipping_name,shipping_address,paid_at,created_at").eq("status", "paid").order("paid_at", { ascending: false }).limit(1000);
  const orders = first.error && /paid_at|shipping_name|shipping_address/.test(first.error.message)
    ? await db.from("orders").select("id,customer_email,total_pence,commission_pence,created_at").eq("status", "paid").order("created_at", { ascending: false }).limit(1000)
    : first;
  if (orders.error) return NextResponse.json({ error: orders.error.message }, { status: 500 });

  const rows = (orders.data ?? []) as OrderRow[];
  const ids = rows.map((order) => order.id);
  const shipments: ShipmentRow[] = [];
  const items: { order_id: string; seller_id: string | null; product_name: string; quantity: number }[] = [];
  for (let index = 0; index < ids.length; index += 100) {
    const chunk = ids.slice(index, index + 100);
    const loaded = await db.from("shipments").select("id,order_id,seller_id,seller_name,carrier,tracking_number,received_at,delivered_at,refunded_at,transfer_id,released_at,hold_at,hold_kind,proceeds_pence,commission_pence,stripe_fee_pence").in("order_id", chunk);
    const usable = loaded.error && /received_at|delivered_at|refunded_at|transfer_id|released_at|hold_at|hold_kind|stripe_fee_pence/.test(loaded.error.message)
      ? await db.from("shipments").select("id,order_id,seller_id,seller_name,carrier,tracking_number,proceeds_pence,commission_pence").in("order_id", chunk)
      : loaded;
    if (usable.error) return NextResponse.json({ error: usable.error.message }, { status: 500 });
    shipments.push(...((usable.data ?? []) as ShipmentRow[]).map((shipment) => ({
      ...shipment,
      received_at: shipment.received_at ?? null,
      delivered_at: shipment.delivered_at ?? null,
      refunded_at: shipment.refunded_at ?? null,
      transfer_id: shipment.transfer_id ?? null,
      released_at: shipment.released_at ?? null,
      hold_at: shipment.hold_at ?? null,
      hold_kind: shipment.hold_kind ?? null,
      stripe_fee_pence: shipment.stripe_fee_pence ?? null
    })));
    const itemRows = await db.from("order_items").select("order_id,seller_id,product_name,quantity").in("order_id", chunk);
    if (itemRows.error) return NextResponse.json({ error: itemRows.error.message }, { status: 500 });
    items.push(...(itemRows.data ?? []));
  }

  const transactions = rows.map((order) => {
    const parcels = shipments.filter((shipment) => shipment.order_id === order.id);
    const refundedPence = parcels.filter((shipment) => shipment.refunded_at).reduce((sum, shipment) => sum + shipment.proceeds_pence + shipment.commission_pence + (shipment.stripe_fee_pence ?? 0), 0);
    const keptCommission = parcels.some((shipment) => !shipment.refunded_at)
      ? parcels.filter((shipment) => !shipment.refunded_at).reduce((sum, shipment) => sum + shipment.commission_pence, 0)
      : refundedPence > 0 ? 0 : order.commission_pence ?? 0;
    return {
      id: order.id,
      created: order.paid_at || order.created_at || new Date(0).toISOString(),
      email: order.customer_email,
      name: order.shipping_name ?? null,
      address: addressText(order.shipping_name ?? null, order.shipping_address ?? null),
      amountPence: order.total_pence,
      refundedPence,
      commissionPence: keptCommission,
      currency: "gbp",
      items: items.filter((item) => item.order_id === order.id).map((item) => ({ name: item.product_name, quantity: item.quantity })),
      parcels: parcels.map((shipment) => ({
        id: shipment.id,
        sellerName: shipment.seller_name || "GrandmasterTCG",
        carrier: shipment.carrier,
        trackingNumber: shipment.tracking_number,
        status: parcelState(shipment),
        refunded: Boolean(shipment.refunded_at),
        paid: Boolean(shipment.transfer_id),
        canRefund: !shipment.refunded_at && Boolean(shipment.transfer_id),
        open: !shipment.refunded_at && !shipment.received_at && !shipment.delivered_at
      }))
    };
  });

  const parcels = shipments.filter((shipment) => !shipment.refunded_at && !shipment.received_at && !shipment.delivered_at).flatMap((shipment) => {
    const order = rows.find((row) => row.id === shipment.order_id);
    if (!order) return [];
    return [{
      id: shipment.id,
      sellerName: shipment.seller_name || "GrandmasterTCG",
      carrier: shipment.carrier,
      trackingNumber: shipment.tracking_number,
      status: parcelState(shipment),
      refunded: false,
      open: true,
      orderId: order.id,
      email: order.customer_email,
      address: addressText(order.shipping_name ?? null, order.shipping_address ?? null),
      items: items.filter((item) => item.order_id === order.id && (item.seller_id ?? "shop") === (shipment.seller_id ?? "shop")).map((item) => ({ name: item.product_name, quantity: item.quantity }))
    }];
  });

  return NextResponse.json({ transactions, parcels });
}
