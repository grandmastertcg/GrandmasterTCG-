export type AnalyticsItem = {
  name: string;
  quantity: number;
  unitPricePence: number;
  orderId: string;
  createdAt: string;
};

export type AnalyticsShipment = {
  orderId: string;
  proceedsPence: number;
  commissionPence: number;
  stripeFeePence: number | null;
  refundedAt: string | null;
  transferId: string | null;
  releasedAt: string | null;
  createdAt: string;
};

export type SellerAnalytics = {
  grossCardPence: number;
  postagePence: number;
  commissionPence: number;
  stripeFeePence: number;
  stripeFeesMissing: number;
  refundedPence: number;
  pendingPence: number;
  completedPence: number;
  orders: number;
  refundedOrders: number;
  bestsellers: { name: string; quantity: number; grossPence: number }[];
  history: { date: string; orders: number; grossCardPence: number; completedPence: number }[];
};

function inRange(value: string, from: string | null, to: string | null) {
  const day = value.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function summariseSeller(items: AnalyticsItem[], shipments: AnalyticsShipment[], from: string | null, to: string | null): SellerAnalytics {
  const chosenItems = items.filter((item) => inRange(item.createdAt, from, to));
  const chosenShipments = shipments.filter((shipment) => inRange(shipment.createdAt, from, to));
  const linesByOrder = new Map<string, number>();
  const names = new Map<string, { quantity: number; grossPence: number }>();
  const days = new Map<string, { orders: Set<string>; grossCardPence: number; completedPence: number }>();
  let grossCardPence = 0;
  for (const item of chosenItems) {
    const line = item.unitPricePence * item.quantity;
    grossCardPence += line;
    linesByOrder.set(item.orderId, (linesByOrder.get(item.orderId) ?? 0) + line);
    const card = names.get(item.name) ?? { quantity: 0, grossPence: 0 };
    card.quantity += item.quantity;
    card.grossPence += line;
    names.set(item.name, card);
    const day = days.get(item.createdAt.slice(0, 10)) ?? { orders: new Set<string>(), grossCardPence: 0, completedPence: 0 };
    day.orders.add(item.orderId);
    day.grossCardPence += line;
    days.set(item.createdAt.slice(0, 10), day);
  }
  let postagePence = 0;
  let commissionPence = 0;
  let stripeFeePence = 0;
  let stripeFeesMissing = 0;
  let refundedPence = 0;
  let pendingPence = 0;
  let completedPence = 0;
  let refundedOrders = 0;
  const orders = new Set(chosenItems.map((item) => item.orderId));
  for (const shipment of chosenShipments) {
    const cards = linesByOrder.get(shipment.orderId) ?? 0;
    const postage = shipment.proceedsPence - cards + shipment.commissionPence;
    postagePence += postage;
    commissionPence += shipment.commissionPence;
    if (shipment.stripeFeePence == null) stripeFeesMissing += 1;
    else stripeFeePence += shipment.stripeFeePence;
    if (shipment.refundedAt) {
      refundedOrders += 1;
      refundedPence += cards + postage;
      continue;
    }
    if (shipment.transferId || shipment.releasedAt) {
      completedPence += shipment.proceedsPence;
      const day = days.get(shipment.createdAt.slice(0, 10));
      if (day) day.completedPence += shipment.proceedsPence;
    } else {
      pendingPence += shipment.proceedsPence;
    }
  }
  return {
    grossCardPence,
    postagePence,
    commissionPence,
    stripeFeePence,
    stripeFeesMissing,
    refundedPence,
    pendingPence,
    completedPence,
    orders: orders.size,
    refundedOrders,
    bestsellers: [...names.entries()]
      .map(([name, card]) => ({ name, quantity: card.quantity, grossPence: card.grossPence }))
      .sort((a, b) => b.quantity - a.quantity || b.grossPence - a.grossPence)
      .slice(0, 8),
    history: [...days.entries()]
      .map(([date, day]) => ({ date, orders: day.orders.size, grossCardPence: day.grossCardPence, completedPence: day.completedPence }))
      .sort((a, b) => a.date.localeCompare(b.date))
  };
}
