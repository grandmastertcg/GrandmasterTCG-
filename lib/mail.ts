import { companyEmailFooter } from "@/lib/company";
import { DELIVERY_PAYOUT_DAYS, PAYOUT_REVIEW_PENCE } from "@/lib/commission";
import { deliveryResult, retryAllowed } from "@/lib/email-delivery";
import { parcelRefundPence, postingStart } from "@/lib/payment-guards";
import { carrierTrackUrl } from "@/lib/shipping";
import { supabaseAdmin } from "@/lib/supabase";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://grandmastertcg.co.uk";

function gbp(pence: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
}

function addressText(name: string | null, address: { line1?: string; line2?: string; city?: string; postal_code?: string; country?: string } | null) {
  return [name, address?.line1, address?.line2, address?.city, address?.postal_code, address?.country].filter(Boolean).join(", ");
}

const NAMED_CARRIERS = ["Royal Mail", "Parcelforce", "Evri", "DPD", "UPS", "DHL", "FedEx"];

export function trackingText(carrier: string | null, trackingNumber: string) {
  const number = trackingNumber.trim();
  if (carrier && NAMED_CARRIERS.includes(carrier)) return `${carrier}: ${number}\n${carrierTrackUrl(carrier, number)}`;
  return `${carrier || "Courier"}: ${number}`;
}

export function sellerAmountText(proceedsPence: number, feePence: number | null | undefined, commissionPence?: number | null) {
  const commission = commissionPence && commissionPence > 0 ? ` The marketplace commission of ${gbp(commissionPence)} is separate and is not added to the buyer’s price.` : "";
  if (feePence == null) return `You receive ${gbp(proceedsPence)} before the card processing fee. That fee comes off once Stripe reports it.${commission}`;
  if (feePence > 0) return `You receive ${gbp(proceedsPence)} after a card processing fee of ${gbp(feePence)}.${commission}`;
  return `You receive ${gbp(proceedsPence)}.${commission}`;
}

export function refundedAmountText(pence: number) {
  return `${gbp(pence)} has been refunded to the card.`;
}

function references(orderId: string, shipmentId?: string) {
  return shipmentId ? `Order ${orderId}\nParcel ${shipmentId}` : `Order ${orderId}`;
}

async function claimDelivery(idempotencyKey: string, kind: string, refId: string) {
  const db = supabaseAdmin();
  const inserted = await db.from("email_deliveries").insert({
    kind,
    ref_id: refId,
    idempotency_key: idempotencyKey,
    status: "sending"
  }).select("id").maybeSingle();
  if (!inserted.error && inserted.data) return true;
  if (inserted.error && inserted.error.code !== "23505") return false;
  const replay = await db.from("email_deliveries").update({
    status: "sending",
    updated_at: new Date().toISOString()
  }).eq("idempotency_key", idempotencyKey).eq("status", "replaying").is("provider_id", null).select("id");
  return !replay.error && (replay.data?.length ?? 0) === 1;
}

async function recordDelivery(idempotencyKey: string, status: "sent" | "failed" | "uncertain", providerId: string | null, httpStatus: number | null) {
  const saved = await supabaseAdmin().from("email_deliveries").update({
    status,
    provider_id: providerId,
    http_status: httpStatus,
    updated_at: new Date().toISOString()
  }).eq("idempotency_key", idempotencyKey).eq("status", "sending");
  if (saved.error) return;
}

async function deliver(to: string, subject: string, text: string, kind: string, refId: string, idempotencyRef = refId) {
  const idempotencyKey = `${kind}:${idempotencyRef}`;
  if (idempotencyKey.length < 1 || idempotencyKey.length > 256) return;
  if (!(await claimDelivery(idempotencyKey, kind, refId))) return;
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) {
    await recordDelivery(idempotencyKey, "failed", null, null);
    return;
  }
  const from = process.env.ORDER_FROM_EMAIL || "GrandmasterTCG <orders@grandmastertcg.co.uk>";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ from, to: [to], reply_to: "GrandmasterTCG Customer Support <support@grandmastertcg.co.uk>", subject, text: `${text}\n\n${companyEmailFooter()}` }),
      signal: AbortSignal.timeout(12000)
    });
    const payload = await response.json().catch(() => null);
    const providerId = payload && typeof payload.id === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(payload.id) ? payload.id : null;
    await recordDelivery(idempotencyKey, deliveryResult(response.status, providerId), providerId, response.status);
  } catch {
    await recordDelivery(idempotencyKey, "uncertain", null, null);
  }
}

async function userEmail(userId: string) {
  const { data } = await supabaseAdmin().auth.admin.getUserById(userId);
  return data.user?.email ?? "";
}

const DAY = 24 * 60 * 60 * 1000;

function payDate(deliveredAt: string) {
  return new Date(new Date(deliveredAt).getTime() + DELIVERY_PAYOUT_DAYS * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

async function parcelContext(shipmentId: string) {
  const db = supabaseAdmin();
  const { data: shipment } = await db.from("shipments").select("id,seller_id,seller_key,seller_name,carrier,tracking_number,proceeds_pence,commission_pence,stripe_fee_pence,hold_kind,hold_reason,delivered_at,order_id").eq("id", shipmentId).maybeSingle();
  if (!shipment) return null;
  const { data: order } = await db.from("orders").select("customer_email,shipping_name,shipping_address,created_at").eq("id", shipment.order_id).maybeSingle();
  const { data: items } = await db.from("order_items").select("product_name,quantity,seller_id").eq("order_id", shipment.order_id);
  const related = (items ?? []).filter((item) => (item.seller_id ?? "shop") === (shipment.seller_id ?? "shop"));
  const cards = related.map((item) => `${item.quantity} × ${item.product_name}`).join("\n");
  return { shipment, order, cards };
}

export async function sendTrackingEmail(shipmentId: string) {
  try {
    const context = await parcelContext(shipmentId);
    const buyer = context?.order?.customer_email || "";
    if (!context || !buyer || !context.shipment.tracking_number) return;
    await deliver(
      buyer,
      "Your GrandmasterTCG parcel has a tracking number",
      `Your parcel has been posted.\n\n${references(context.shipment.order_id, context.shipment.id)}\n\n${context.cards || "Your cards"}\n\n${trackingText(context.shipment.carrier, context.shipment.tracking_number)}\n\n${SITE}/account`,
      "tracking",
      context.shipment.id
    );
  } catch {
    // A missed email must not undo the tracking number.
  }
}

export async function sendDeliveredEmail(shipmentId: string) {
  try {
    const context = await parcelContext(shipmentId);
    const buyer = context?.order?.customer_email || "";
    const deliveredAt = context?.shipment.delivered_at;
    if (!context || !buyer || !deliveredAt) return;
    await deliver(
      buyer,
      "Your GrandmasterTCG parcel shows as delivered",
      `The courier shows this parcel delivered.\n\n${references(context.shipment.order_id, context.shipment.id)}\n\n${context.cards || "Your cards"}\n\nThe seller is paid on ${payDate(deliveredAt)} unless you dispute the parcel or request a refund before then. Paying the seller does not remove a legal right. Email orders@grandmastertcg.co.uk after that.\n\n${SITE}/account`,
      "delivered",
      context.shipment.id
    );
  } catch {
    // A missed email must not undo the delivery scan.
  }
}

export async function sendArrivalEmail(shipmentId: string) {
  try {
    const context = await parcelContext(shipmentId);
    const buyer = context?.order?.customer_email || "";
    if (!context || !buyer) return;
    await deliver(
      buyer,
      "Has your GrandmasterTCG parcel arrived?",
      `The courier has not shown this parcel as delivered.\n\n${references(context.shipment.order_id, context.shipment.id)}\n\n${context.cards || "Your cards"}\n\nIf it has arrived and matches the listing, press “I received this” on your account. If it has not arrived, or the card is wrong, open a dispute or request a refund. The seller is not paid because you have not replied. Not replying does not mean the parcel has arrived.\n\n${SITE}/account`,
      "arrival",
      context.shipment.id
    );
  } catch {
    // A missed email must not undo the payout clock.
  }
}

export async function sendUnpostedRefundEmail(shipmentId: string) {
  try {
    const context = await parcelContext(shipmentId);
    if (!context) return;
    const buyer = context.order?.customer_email || "";
    const cards = context.cards || "Your cards";
    const refunded = refundedAmountText(parcelRefundPence(context.shipment));
    const ref = references(context.shipment.order_id, context.shipment.id);
    if (buyer) {
      await deliver(
        buyer,
        "Your GrandmasterTCG parcel has been refunded",
        `The seller did not add a tracking number within 5 days.\n\n${ref}\n\n${cards}\n\n${refunded}\n\n${SITE}/account`,
        "refund-buyer",
        context.shipment.id
      );
    }
    const text = `No tracking number was added within 5 days, so this sale has been refunded.\n\n${ref}\n\n${cards}\n\n${refunded}\n\nYou are not paid for this parcel.\n\n${SITE}/account`;
    if (context.shipment.seller_id) {
      const email = await userEmail(context.shipment.seller_id);
      if (email) await deliver(email, "A GrandmasterTCG sale was refunded", text, "refund-seller", context.shipment.id);
    } else {
      const admins = await supabaseAdmin().from("admin_users").select("user_id");
      for (const admin of admins.data ?? []) {
        const email = await userEmail(admin.user_id);
        if (email) await deliver(email, "A GrandmasterTCG shop sale was refunded", text, "refund-shop", context.shipment.id, `${context.shipment.id}:${admin.user_id}`);
      }
    }
  } catch {
    // A missed email must not undo the refund.
  }
}

export async function sendHoldEmail(shipmentId: string) {
  try {
    const context = await parcelContext(shipmentId);
    if (!context) return;
    const kind = context.shipment.hold_kind === "refund" ? "Refund request" : context.shipment.hold_kind === "oversold" ? "Sold out at payment" : context.shipment.hold_kind === "unposted" ? "Not posted" : "Dispute";
    const text = `${kind} on a parcel from ${context.shipment.seller_name || "GrandmasterTCG"}.\n\n${references(context.shipment.order_id, context.shipment.id)}\n\n${context.cards || "Cards"}\n\n${context.shipment.hold_reason || ""}\n\nOpen the shop admin page to refund the buyer or release the payout.\n\n${SITE}/admin`;
    const admins = await supabaseAdmin().from("admin_users").select("user_id");
    for (const admin of admins.data ?? []) {
      const email = await userEmail(admin.user_id);
      if (email) await deliver(email, `GrandmasterTCG ${kind.toLowerCase()}`, text, "hold", context.shipment.id, `${context.shipment.id}:${admin.user_id}`);
    }
  } catch {
    // A missed email must not undo the hold.
  }
}

export async function remindUnpostedSales() {
  try {
    const db = supabaseAdmin();
    const now = Date.now();
    const earliest = new Date(now - 4 * DAY).toISOString();
    const latest = new Date(now - 3 * DAY).toISOString();
    const first = await db.from("shipments").select("id,seller_id,seller_key,proceeds_pence,order_id,orders!inner(status,created_at,paid_at,shipping_name,shipping_address)").is("tracking_number", null).is("hold_at", null).is("refunded_at", null).eq("orders.status", "paid");
    const rows: { id: string; seller_id: string | null; proceeds_pence: number; order_id: string; started: string; shipping_name: string | null; shipping_address: { line1?: string; line2?: string; city?: string; postal_code?: string; country?: string } | null }[] = [];
    const paidAtColumn = !first.error;
    const source = first.error && /paid_at/.test(first.error.message)
      ? await db.from("shipments").select("id,seller_id,seller_key,proceeds_pence,order_id,orders!inner(status,created_at,shipping_name,shipping_address)").is("tracking_number", null).is("hold_at", null).is("refunded_at", null).eq("orders.status", "paid")
      : first;
    if (source.error) return;
    for (const shipment of source.data ?? []) {
      const order = Array.isArray(shipment.orders) ? shipment.orders[0] : shipment.orders;
      const started = postingStart(order, paidAtColumn);
      if (!started) continue;
      rows.push({
        id: shipment.id,
        seller_id: shipment.seller_id,
        proceeds_pence: shipment.proceeds_pence,
        order_id: shipment.order_id,
        started,
        shipping_name: order?.shipping_name ?? null,
        shipping_address: order?.shipping_address ?? null
      });
    }
    const { data: items } = await db.from("order_items").select("order_id,product_name,quantity,seller_id");
    for (const shipment of rows) {
      const started = shipment.started;
      if (!started || started <= earliest || started > latest) continue;
      const related = (items ?? []).filter((item) => item.order_id === shipment.order_id && (item.seller_id ?? "shop") === (shipment.seller_id ?? "shop"));
      const cards = related.map((item) => `${item.quantity} × ${item.product_name}`).join("\n");
      const deadline = new Date(new Date(started).getTime() + 5 * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
      const shipTo = addressText(shipment.shipping_name, shipment.shipping_address);
      const text = `This sale still has no tracking number.\n\n${references(shipment.order_id, shipment.id)}\n\n${cards || "Cards"}\n\nAdd the tracking number by ${deadline}. After that the buyer is refunded and you are not paid.\n\nShip to: ${shipTo || "the address on your account"}\nYou receive ${gbp(shipment.proceeds_pence)}.\n\n${SITE}/account`;
      if (shipment.seller_id) {
        const email = await userEmail(shipment.seller_id);
        if (email) await deliver(email, "GrandmasterTCG sale still needs tracking", text, "reminder", shipment.id);
      } else {
        const admins = await supabaseAdmin().from("admin_users").select("user_id");
        for (const admin of admins.data ?? []) {
          const email = await userEmail(admin.user_id);
          if (email) await deliver(email, "A GrandmasterTCG shop sale still needs tracking", text, "reminder-shop", shipment.id, `${shipment.id}:${admin.user_id}`);
        }
      }
    }
  } catch {
    // A missed reminder must not stop payouts.
  }
}

export async function sendPaidEmail(shipmentId: string, paidPence?: number) {
  try {
    const context = await parcelContext(shipmentId);
    if (!context) return;
    const cards = context.cards || "Your cards";
    if (context.shipment.seller_id) {
      const email = await userEmail(context.shipment.seller_id);
      if (!email) return;
      const sale = context.shipment.proceeds_pence;
      const paid = paidPence == null ? sale : paidPence;
      const repayment = paid < sale ? ` ${gbp(sale - paid)} of this sale repaid an earlier refund or chargeback.` : "";
      await deliver(
        email,
        paid > 0 ? "You have been paid for a GrandmasterTCG sale" : "A GrandmasterTCG sale repaid a refund",
        paid > 0
          ? `This sale has been paid.\n\n${references(context.shipment.order_id, context.shipment.id)}\n\n${cards}\n\n${gbp(paid)} has been sent to your Stripe payout account. Stripe then pays your bank on its own schedule.${repayment}\n\n${SITE}/account`
          : `This sale repaid an earlier refund or chargeback.\n\n${references(context.shipment.order_id, context.shipment.id)}\n\n${cards}\n\nNothing from this sale was sent to your bank. ${gbp(sale)} covered the amount still owed.\n\n${SITE}/account`,
        "payout",
        context.shipment.id
      );
      return;
    }
    const text = `This shop sale is complete.\n\n${references(context.shipment.order_id, context.shipment.id)}\n\n${cards}\n\nThe payment stays with GrandmasterTCG.\n\n${SITE}/admin`;
    const admins = await supabaseAdmin().from("admin_users").select("user_id");
    for (const admin of admins.data ?? []) {
      const email = await userEmail(admin.user_id);
      if (email) await deliver(email, "A GrandmasterTCG shop sale is complete", text, "payout-shop", context.shipment.id, `${context.shipment.id}:${admin.user_id}`);
    }
  } catch {
    // A missed email must not undo the payout.
  }
}

export async function sendSaleEmails(orderId: string) {
  try {
    const db = supabaseAdmin();
    const { data: order } = await db.from("orders").select("id,customer_email,total_pence,shipping_name,shipping_address").eq("id", orderId).maybeSingle();
    if (!order) return;
    const { data: items } = await db.from("order_items").select("product_name,quantity,seller_id,unit_price_pence").eq("order_id", orderId);
    const { data: shipments } = await db.from("shipments").select("id,seller_id,seller_key,seller_name,proceeds_pence,commission_pence,stripe_fee_pence,hold_kind,refunded_at").eq("order_id", orderId);
    const lines = (items ?? []).map((item) => `${item.quantity} × ${item.product_name}`);
    const shipTo = addressText(order.shipping_name, order.shipping_address as { line1?: string; line2?: string; city?: string; postal_code?: string; country?: string } | null);
    const buyer = order.customer_email || "";
    const oversold = (shipments ?? []).some((shipment) => shipment.hold_kind === "oversold");
    const parcelRefs = (shipments ?? []).map((shipment) => `Parcel ${shipment.id}`).join("\n");
    if (buyer) {
      await deliver(
        buyer,
        "Your GrandmasterTCG order",
        `Payment received for ${gbp(order.total_pence)}.\n\n${references(order.id)}\n${parcelRefs}\n\n${lines.join("\n")}\n\n${oversold ? "A card sold out before payment finished. That parcel is refunded to your card." : "The seller has 5 days to add a tracking number."} If the seller is a business, or the card is sold by GrandmasterTCG, you can cancel for 14 days after the parcel arrives. A private seller is not covered by that right. The card still has to match the listing.\n\n${SITE}/account\n${SITE}/terms`,
        "order-buyer",
        order.id
      );
    }

    const { data: admins } = await db.from("admin_users").select("user_id");
    for (const shipment of shipments ?? []) {
      const related = (items ?? []).filter((item) => (item.seller_id ?? "shop") === (shipment.seller_id ?? "shop"));
      const cards = related.map((item) => `${item.quantity} × ${item.product_name}`).join("\n");
      const cardPence = related.reduce((sum, item) => sum + item.unit_price_pence * item.quantity, 0);
      const review = cardPence > PAYOUT_REVIEW_PENCE
        ? "\n\nThe cards in this parcel are over £500. The shop has to approve the payout. Approval still waits until an hour after the buyer confirms, or 14 days after delivery."
        : "";
      const text = shipment.hold_kind === "oversold"
        ? `This sale cannot be posted. The card sold out before payment finished.\n\n${references(order.id, shipment.id)}\n\n${cards || lines.join("\n")}\n\n${shipment.refunded_at ? "The buyer has been refunded." : "The buyer is being refunded."} You are not paid for this parcel.\n\n${SITE}/account`
        : `You sold:\n${references(order.id, shipment.id)}\n\n${cards || lines.join("\n")}\n\nPost within 5 days of this payment. Add the tracking number on your account, or the buyer is refunded and you are not paid.\n\nShip to: ${shipTo || "the address on your account"}\n${sellerAmountText(shipment.proceeds_pence, shipment.stripe_fee_pence, shipment.commission_pence)}${review}\n\n${SITE}/account`;
      const subject = shipment.hold_kind === "oversold"
        ? "A GrandmasterTCG sale sold out before payment"
        : shipment.seller_id
          ? "You have a GrandmasterTCG sale to post"
          : "A GrandmasterTCG shop sale needs posting";
      if (shipment.seller_id) {
        const email = await userEmail(shipment.seller_id);
        if (email) await deliver(email, subject, text, "order-seller", shipment.id);
      } else {
        for (const admin of admins ?? []) {
          const email = await userEmail(admin.user_id);
          if (email) await deliver(email, subject, text, "order-shop", shipment.id, `${shipment.id}:${admin.user_id}`);
        }
      }
      if (review && shipment.seller_id) {
        for (const admin of admins ?? []) {
          const email = await userEmail(admin.user_id);
          if (email) await deliver(email, "A GrandmasterTCG sale over £500 needs approval", `${references(order.id, shipment.id)}\n\n${shipment.seller_name || "A seller"} sold cards over £500.\n\n${cards}\n\nApprove it on the admin page. The seller is still paid an hour after the buyer confirms, or 14 days after delivery.\n\n${SITE}/admin`, "order-review", shipment.id, `${shipment.id}:${admin.user_id}`);
        }
      }
    }
  } catch {
    // A missed email must not undo a paid order.
  }
}

export async function retryFailedEmail(deliveryId: string) {
  const db = supabaseAdmin();
  const { data, error } = await db.from("email_deliveries").select("id,kind,ref_id,status,provider_id,created_at").eq("id", deliveryId).maybeSingle();
  if (error || !data) return { ok: false as const, error: "That email record was not found." };
  if (data.provider_id || data.status === "sent") return { ok: false as const, error: "This email has already been accepted." };
  if (!retryAllowed(data.status, data.provider_id, data.created_at)) {
    return { ok: false as const, error: "This send may already have been accepted. It is not sent again." };
  }
  const claimed = await db.from("email_deliveries").update({
    status: "replaying",
    updated_at: new Date().toISOString()
  }).eq("id", data.id).eq("status", data.status).is("provider_id", null).select("id");
  if (claimed.error || (claimed.data?.length ?? 0) !== 1) {
    return { ok: false as const, error: "Another send is already in progress. No payment was repeated." };
  }
  const ref = String(data.ref_id);
  if (data.kind === "order-buyer") await sendSaleEmails(ref);
  else if (data.kind === "tracking") await sendTrackingEmail(ref);
  else if (data.kind === "delivered") await sendDeliveredEmail(ref);
  else if (data.kind === "arrival") await sendArrivalEmail(ref);
  else if (data.kind === "refund-buyer" || data.kind === "refund-seller" || data.kind === "refund-shop") await sendUnpostedRefundEmail(ref);
  else if (data.kind === "hold") await sendHoldEmail(ref);
  else if (data.kind === "payout" || data.kind === "payout-shop") await sendPaidEmail(ref);
  else if (data.kind === "order-seller" || data.kind === "order-shop" || data.kind === "order-review") {
    const { data: shipment } = await db.from("shipments").select("order_id").eq("id", ref).maybeSingle();
    if (shipment?.order_id) await sendSaleEmails(shipment.order_id);
  } else if (data.kind === "reminder" || data.kind === "reminder-shop") await remindUnpostedSales();
  else return { ok: false as const, error: "This email cannot be retried." };
  const { data: after } = await db.from("email_deliveries").select("status").eq("id", deliveryId).maybeSingle();
  if (after?.status === "sent") return { ok: true as const };
  return { ok: false as const, error: "The email was not accepted. No payment was repeated." };
}
