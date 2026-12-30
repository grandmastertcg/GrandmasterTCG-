import { supabaseAdmin } from "@/lib/supabase";
import {
  disputeLabel,
  nextParcelActions,
  parcelDeliveryLabel,
  parcelDeliveryStatus,
  parcelPaymentLabel,
  payoutEligible,
  payoutLabel,
  payoutStatus,
  type ParcelSnapshot
} from "@/lib/round2-status";

export type OrderDeskQuery = {
  q?: string;
  role?: "buyer" | "seller" | "all";
  delivery?: string;
  payout?: string;
};

type ShipmentRow = {
  id: string;
  order_id: string;
  seller_key: string;
  seller_id: string | null;
  seller_name: string | null;
  carrier: string | null;
  tracking_number: string | null;
  shipped_at: string | null;
  received_at: string | null;
  delivered_at: string | null;
  refunded_at: string | null;
  arrival_asked_at: string | null;
  hold_kind: string | null;
  hold_reason: string | null;
  hold_at: string | null;
  proceeds_pence: number;
  commission_pence: number | null;
  transfer_id: string | null;
  released_at: string | null;
  payout_approved_at: string | null;
  created_at: string | null;
  orders: { id: string; buyer_id: string | null; status: string; created_at: string; paid_at?: string | null; shipping_name: string | null; shipping_address: Record<string, string> | null } | Array<{ id: string; buyer_id: string | null; status: string; created_at: string; paid_at?: string | null; shipping_name: string | null; shipping_address: Record<string, string> | null }>;
};

function orderOf(row: ShipmentRow) {
  return Array.isArray(row.orders) ? row.orders[0] : row.orders;
}

function snapshot(row: ShipmentRow, cardPence: number, unresolvedCase: boolean): ParcelSnapshot {
  const order = orderOf(row);
  return {
    orderStatus: order?.status,
    trackingNumber: row.tracking_number,
    shippedAt: row.shipped_at,
    deliveredAt: row.delivered_at,
    receivedAt: row.received_at,
    refundedAt: row.refunded_at,
    arrivalAskedAt: row.arrival_asked_at,
    holdAt: row.hold_at,
    holdKind: row.hold_kind,
    transferId: row.transfer_id,
    releasedAt: row.released_at,
    payoutApprovedAt: row.payout_approved_at,
    cardPence,
    unresolvedCase
  };
}

export async function recordOrderEvent(input: { orderId: string; shipmentId?: string | null; actorId?: string | null; kind: string; detail: string }) {
  const db = supabaseAdmin();
  const inserted = await db.from("order_events").insert({
    order_id: input.orderId,
    shipment_id: input.shipmentId ?? null,
    actor_id: input.actorId ?? null,
    kind: input.kind.slice(0, 40),
    detail: input.detail.slice(0, 500)
  });
  if (inserted.error && !/order_events|schema cache|does not exist/i.test(inserted.error.message)) {
    throw new Error(inserted.error.message);
  }
}

function derivedTimeline(row: ShipmentRow) {
  const order = orderOf(row);
  const events = [
    { kind: "paid", at: order?.paid_at || order?.created_at || row.created_at, detail: "Payment recorded." },
    row.shipped_at ? { kind: "dispatch", at: row.shipped_at, detail: `Posted${row.tracking_number ? ` with tracking ${row.tracking_number}` : ""}.` } : null,
    row.arrival_asked_at ? { kind: "delayed", at: row.arrival_asked_at, detail: "The buyer was asked if this parcel arrived." } : null,
    row.delivered_at ? { kind: "delivered", at: row.delivered_at, detail: "Courier shows this parcel delivered." } : null,
    row.received_at ? { kind: "received", at: row.received_at, detail: "Buyer confirmed receipt." } : null,
    row.hold_at ? { kind: "hold", at: row.hold_at, detail: row.hold_reason || "Payout is on hold." } : null,
    row.refunded_at ? { kind: "refunded", at: row.refunded_at, detail: "Parcel refunded." } : null,
    row.released_at || row.transfer_id ? { kind: "payout", at: row.released_at, detail: "Seller payout recorded." } : null
  ].filter((event): event is { kind: string; at: string | null; detail: string } => Boolean(event));
  return events;
}

export async function loadOrderDesk(userId: string, isAdmin: boolean, query: OrderDeskQuery) {
  const db = supabaseAdmin();
  const columns = "id,order_id,seller_key,seller_id,seller_name,carrier,tracking_number,shipped_at,received_at,delivered_at,refunded_at,arrival_asked_at,hold_kind,hold_reason,hold_at,proceeds_pence,commission_pence,transfer_id,released_at,payout_approved_at,created_at,orders!inner(id,buyer_id,status,created_at,paid_at,shipping_name,shipping_address)";
  const sellerRows = await db.from("shipments").select(columns).eq("seller_id", userId).eq("orders.status", "paid").order("created_at", { ascending: false });
  const buyerRows = await db.from("shipments").select(columns).eq("orders.buyer_id", userId).eq("orders.status", "paid").order("created_at", { ascending: false });
  const shopRows = isAdmin
    ? await db.from("shipments").select(columns).eq("seller_key", "shop").eq("orders.status", "paid").order("created_at", { ascending: false })
    : { data: [] as ShipmentRow[], error: null };
  if (sellerRows.error || buyerRows.error || shopRows.error) {
    throw new Error(sellerRows.error?.message || buyerRows.error?.message || shopRows.error?.message || "Orders could not be loaded.");
  }
  const merged = [...(sellerRows.data ?? []), ...(buyerRows.data ?? []), ...(shopRows.data ?? [])] as ShipmentRow[];
  const seen = new Set<string>();
  const rows = merged.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
  const orderIds = [...new Set(rows.map((row) => row.order_id))];
  const { data: items } = orderIds.length
    ? await db.from("order_items").select("order_id,seller_id,product_name,quantity,unit_price_pence").in("order_id", orderIds)
    : { data: [] };
  const shipmentIds = rows.map((row) => row.id);
  const cases = shipmentIds.length
    ? await db.from("protection_cases").select("shipment_id,status").in("shipment_id", shipmentIds)
    : { data: [] as { shipment_id: string; status: string }[], error: null };
  const openCases = new Set((cases.error ? [] : cases.data ?? []).filter((row) => !["closed", "decided_release"].includes(row.status)).map((row) => row.shipment_id));
  const storedEvents = orderIds.length
    ? await db.from("order_events").select("order_id,shipment_id,kind,detail,created_at").in("order_id", orderIds).order("created_at", { ascending: false })
    : { data: [] as { order_id: string; shipment_id: string | null; kind: string; detail: string; created_at: string }[], error: null };

  const parcels = rows.flatMap((row) => {
    const order = orderOf(row);
    const isSeller = row.seller_id === userId || (row.seller_key === "shop" && isAdmin);
    const isBuyer = order?.buyer_id === userId;
    if (!isSeller && !isBuyer) return [];
    const related = (items ?? []).filter((item) => item.order_id === row.order_id && (item.seller_id ?? "shop") === (row.seller_id ?? "shop"));
    const cardPence = related.reduce((sum, item) => sum + item.unit_price_pence * item.quantity, 0);
    const snap = snapshot(row, cardPence, openCases.has(row.id));
    const delivery = parcelDeliveryStatus(snap);
    const payout = payoutStatus(snap);
    const role = isSeller && isBuyer ? "both" : isSeller ? "seller" : "buyer";
    const haystack = [row.id, row.order_id, row.seller_name, row.tracking_number, row.carrier, ...related.map((item) => item.product_name)].join(" ").toLowerCase();
    return [{
      id: row.id,
      orderId: row.order_id,
      role,
      sellerName: row.seller_name || "GrandmasterTCG",
      carrier: row.carrier,
      trackingNumber: row.tracking_number,
      shippedAt: row.shipped_at,
      deliveredAt: row.delivered_at,
      receivedAt: row.received_at,
      refundedAt: row.refunded_at,
      holdKind: row.hold_kind,
      holdReason: row.hold_reason,
      cardPence,
      proceedsPence: row.proceeds_pence,
      commissionPence: row.commission_pence ?? 0,
      createdAt: order?.created_at || row.created_at,
      items: related.map((item) => ({ name: item.product_name, quantity: item.quantity, unitPricePence: item.unit_price_pence })),
      delivery,
      deliveryLabel: parcelDeliveryLabel(delivery),
      paymentLabel: parcelPaymentLabel(snap),
      disputeLabel: disputeLabel(snap),
      payout,
      payoutLabel: payoutLabel(payout),
      payoutEligible: payoutEligible(snap),
      nextActions: nextParcelActions(snap, isSeller ? "seller" : "buyer"),
      haystack,
      timeline: [
        ...derivedTimeline(row),
        ...((storedEvents.error ? [] : storedEvents.data ?? []).filter((event) => event.shipment_id === row.id || (!event.shipment_id && event.order_id === row.order_id)).map((event) => ({
          kind: event.kind,
          at: event.created_at,
          detail: event.detail
        })))
      ]
    }];
  });

  const q = (query.q ?? "").trim().toLowerCase();
  const filtered = parcels.filter((parcel) => {
    if (query.role === "buyer" && parcel.role === "seller") return false;
    if (query.role === "seller" && parcel.role === "buyer") return false;
    if (query.delivery && parcel.delivery !== query.delivery) return false;
    if (query.payout && parcel.payout !== query.payout) return false;
    if (q && !parcel.haystack.includes(q)) return false;
    return true;
  });

  const orders = [...new Set(filtered.map((parcel) => parcel.orderId))].map((orderId) => {
    const group = filtered.filter((parcel) => parcel.orderId === orderId);
    const posted = group.filter((parcel) => parcel.delivery !== "awaiting_dispatch" && parcel.delivery !== "refunded").length;
    return {
      orderId,
      parcelCount: group.length,
      partial: posted > 0 && posted < group.length,
      parcels: group
    };
  });

  return {
    orders,
    parcels: filtered,
    counts: {
      awaitingDispatch: parcels.filter((parcel) => parcel.role !== "buyer" && parcel.delivery === "awaiting_dispatch").length,
      delayed: parcels.filter((parcel) => parcel.delivery === "delayed").length,
      held: parcels.filter((parcel) => parcel.payout === "held").length
    }
  };
}

export async function loadAdminOrders(query: OrderDeskQuery) {
  const db = supabaseAdmin();
  const columns = "id,order_id,seller_key,seller_id,seller_name,carrier,tracking_number,shipped_at,received_at,delivered_at,refunded_at,arrival_asked_at,hold_kind,hold_reason,hold_at,proceeds_pence,commission_pence,transfer_id,released_at,payout_approved_at,created_at,orders!inner(id,buyer_id,status,created_at,paid_at,shipping_name,shipping_address)";
  const loaded = await db.from("shipments").select(columns).eq("orders.status", "paid").order("created_at", { ascending: false }).limit(500);
  if (loaded.error) throw new Error(loaded.error.message);
  const rows = (loaded.data ?? []) as ShipmentRow[];
  const orderIds = [...new Set(rows.map((row) => row.order_id))];
  const { data: items } = orderIds.length
    ? await db.from("order_items").select("order_id,seller_id,product_name,quantity,unit_price_pence").in("order_id", orderIds)
    : { data: [] };
  const q = (query.q ?? "").trim().toLowerCase();
  return rows.flatMap((row) => {
    const related = (items ?? []).filter((item) => item.order_id === row.order_id && (item.seller_id ?? "shop") === (row.seller_id ?? "shop"));
    const cardPence = related.reduce((sum, item) => sum + item.unit_price_pence * item.quantity, 0);
    const snap = snapshot(row, cardPence, false);
    const delivery = parcelDeliveryStatus(snap);
    const payout = payoutStatus(snap);
    const haystack = [row.id, row.order_id, row.seller_name, row.tracking_number, ...related.map((item) => item.product_name)].join(" ").toLowerCase();
    if (query.delivery && delivery !== query.delivery) return [];
    if (query.payout && payout !== query.payout) return [];
    if (q && !haystack.includes(q)) return [];
    return [{
      id: row.id,
      orderId: row.order_id,
      sellerName: row.seller_name || "GrandmasterTCG",
      trackingNumber: row.tracking_number,
      delivery,
      deliveryLabel: parcelDeliveryLabel(delivery),
      paymentLabel: parcelPaymentLabel(snap),
      disputeLabel: disputeLabel(snap),
      payout,
      payoutLabel: payoutLabel(payout),
      payoutEligible: payoutEligible(snap),
      items: related.map((item) => item.product_name)
    }];
  });
}
