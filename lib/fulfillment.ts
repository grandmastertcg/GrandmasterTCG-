import { linkedAfterRestore, linkedAfterSale } from "@/lib/collection";
import { DELIVERY_PAYOUT_DAYS, PAYOUT_REVIEW_PENCE, activeRates, splitCommission, type CommissionSchedule } from "@/lib/commission";
import { applyOrderCommission } from "@/lib/commission-store";
import { ensureSellerBankDebit, sellerOwedPence, sellerPayoutsReady, setSellerOwedPence } from "@/lib/seller-payout";
import { chargebackRepaidKey, disputeFeeDebtKey, payoutDeductionKey, reversalDebtKey, sellerDebtBalance } from "@/lib/seller-debt";
import { commitSellerDebt } from "@/lib/seller-debt-store";
import { recordedSellerDebt } from "@/lib/shop-settings";
import { sendArrivalEmail, sendDeliveredEmail, sendPaidEmail, sendSaleEmails, sendUnpostedRefundEmail } from "@/lib/mail";
import { notifyOrderParties } from "@/lib/account-notifications";
import { gbp, saleCondition } from "@/lib/catalog";
import { isSealedCondition } from "@/lib/sealed";
import { saleFacts } from "@/lib/price-history";
import { bundleSize, deliveryMoment, lookupTracking, parcelQuote } from "@/lib/shipping";
import { supabaseAdmin } from "@/lib/supabase";
import { reversalBooks, type ReversalRefund } from "@/lib/exposure";
import { chargebackNote, debtDeduction, firstPaidAt, liveTransferId, parcelRefundPence, payoutAlreadyRecorded, postingDeadlineDue, postingStart, preservedLedger, refundIdempotencyKey, reinstateIdempotencyKey, reversalAlreadyRecorded, reversalIdempotencyKey, reversalResult, sellerDebtMarker, stripePaidAt, transferAlreadyRecorded, transferIdempotencyKey, withLedgerTag } from "@/lib/payment-guards";
import { connectedBalanceAccepted, readingLivemode, stripeBalanceMode, stripeClient } from "@/lib/stripe";
import { offerStorageMissing } from "@/lib/offers";
import { loadSellerClassifications } from "@/lib/seller-classification-store";
import { checkoutSellerBusiness } from "@/lib/seller-classification";

export function sellerKey(sellerId: string | null | undefined) {
  return sellerId || "shop";
}

const INSPECTION_MS = DELIVERY_PAYOUT_DAYS * 24 * 60 * 60 * 1000;
const RECEIVE_UNDO_MS = 60 * 60 * 1000;
const STALL_ASK_MS = 7 * 24 * 60 * 60 * 1000;

type DueShipment = {
  id: string;
  received_at: string | null;
  delivered_at: string | null;
  refunded_at?: string | null;
  hold_at?: string | null;
  tracking_number?: string | null;
  shipped_at?: string | null;
  arrival_asked_at?: string | null;
  payout_approved_at?: string | null;
  needsReview?: boolean;
};

function payoutDue(shipment: DueShipment) {
  if (shipment.refunded_at) return false;
  if (shipment.hold_at) return false;
  if (shipment.needsReview && !shipment.payout_approved_at) return false;
  if (shipment.received_at) return Date.now() - new Date(shipment.received_at).getTime() >= RECEIVE_UNDO_MS;
  if (shipment.delivered_at) return Date.now() - new Date(shipment.delivered_at).getTime() >= INSPECTION_MS;
  return Boolean(shipment.payout_approved_at && !shipment.needsReview);
}

export async function parcelNeedsReview(orderId: string, sellerId: string | null) {
  const query = supabaseAdmin().from("order_items").select("unit_price_pence,quantity").eq("order_id", orderId);
  const { data, error } = await (sellerId ? query.eq("seller_id", sellerId) : query.is("seller_id", null));
  if (error) return true;
  const cards = (data ?? []).reduce((sum, item) => sum + item.unit_price_pence * item.quantity, 0);
  return cards > PAYOUT_REVIEW_PENCE;
}

function holdMessage(kind: string | null) {
  if (kind === "refund") return "Payout is on hold because the buyer requested a refund.";
  if (kind === "refund_failed") return "The card refund failed. The buyer is still owed this parcel.";
  if (kind === "unposted") return "Payout is on hold because this parcel was not posted within 5 days.";
  if (kind === "oversold") return "Payout is on hold because the card was no longer in stock when payment finished.";
  return "Payout is on hold because the buyer opened a dispute.";
}

type CheckoutItem = { product_id: string; quantity: number };

type ProductRow = {
  id: string;
  name: string;
  price_pence: number;
  stock: number;
  seller_id: string | null;
  seller_name: string | null;
  seller_business?: boolean;
  postage_size?: string | null;
  bundle_size?: number | null;
  condition?: string | null;
  language?: string | null;
  grader?: string | null;
  grade?: string | null;
  catalogue_id?: string | null;
  pack?: { lengthMm: number; widthMm: number; heightMm: number; grams: number } | null;
};

export async function createPendingOrder(input: {
  sessionId: string;
  buyerId: string;
  email: string | null;
  products: ProductRow[];
  items: CheckoutItem[];
  commissionPence: number;
  totalPence: number;
  schedule?: CommissionSchedule;
}) {
  const db = supabaseAdmin();
  const existing = await db.from("orders").select("id").eq("stripe_session_id", input.sessionId).maybeSingle();
  if (existing.data?.id) return existing.data.id;

  const classified = await loadSellerClassifications(input.products.map((product) => product.seller_id));
  const lines = input.items.map((item) => {
    const product = input.products.find((row) => row.id === item.product_id);
    if (!product) throw new Error("A card in this basket no longer exists.");
    const facts = saleFacts(product);
    const classification = product.seller_id ? classified.get(product.seller_id) : undefined;
    return {
      order_id: "",
      product_id: product.id,
      product_name: bundleSize(product.bundle_size) > 1 ? `${product.name} (${bundleSize(product.bundle_size)} cards)` : product.name,
      quantity: item.quantity,
      unit_price_pence: product.price_pence,
      seller_id: product.seller_id,
      seller_name: product.seller_name || "GrandmasterTCG",
      seller_business: classification ? checkoutSellerBusiness(classification.kind) : product.seller_id ? product.seller_business === true : true,
      seller_kind: classification?.kind ?? (product.seller_id ? (product.seller_business === true ? "business" : "private") : "business"),
      commission_pence: 0,
      commission_rate_bps: 350,
      sale_catalogue_id: product.catalogue_id ?? null,
      sale_condition: facts.condition,
      sale_language: facts.language,
      sale_grade: facts.grade,
      lineTotal: product.price_pence * item.quantity
    };
  });
  const charged = await applyOrderCommission(lines, input.schedule);
  const basketFee = charged.commissionPence;
  if (input.schedule && basketFee !== input.commissionPence) throw new Error("The commission changed before this order could be saved.");
  const rates = activeRates(charged.schedule);

  const orderInsert = {
    stripe_session_id: input.sessionId,
    customer_email: input.email,
    total_pence: input.totalPence,
    commission_pence: basketFee,
    commission_private_bps: rates.privateBps,
    commission_business_bps: rates.businessBps,
    status: "pending",
    buyer_id: input.buyerId
  };
  let created = await db.from("orders").insert(orderInsert).select("id").single();
  if (created.error && /commission_private_bps|commission_business_bps/.test(created.error.message)) {
    const { commission_private_bps: _privateRate, commission_business_bps: _businessRate, ...legacy } = orderInsert;
    created = await db.from("orders").insert(legacy).select("id").single();
  }
  const order = created.data;
  if (created.error || !order) throw new Error(created.error?.message || "Order could not be saved.");
  for (const line of lines) line.order_id = order.id;

  const itemRows = lines.map(({ lineTotal: _lineTotal, ...row }) => row);
  let itemError = (await db.from("order_items").insert(itemRows)).error;
  if (itemError && /seller_kind|seller_business/.test(itemError.message)) {
    itemError = (await db.from("order_items").insert(itemRows.map(({ seller_kind: _kind, seller_business: _business, ...row }) => row))).error;
  }
  if (itemError && /commission_rate_bps/.test(itemError.message)) {
    itemError = (await db.from("order_items").insert(itemRows.map(({ seller_kind: _kind, seller_business: _business, commission_rate_bps: _rate, ...row }) => row))).error;
  }
  if (itemError && /sale_catalogue_id|sale_condition|sale_language|sale_grade/.test(itemError.message)) {
    itemError = (await db.from("order_items").insert(itemRows.map(({ seller_kind: _kind, seller_business: _business, sale_catalogue_id: _catalogue, sale_condition: _condition, sale_language: _language, sale_grade: _grade, commission_rate_bps: _rate, ...row }) => row))).error;
  }
  if (itemError) throw new Error(itemError.message);

  const groups = new Map<string, { sellerId: string | null; sellerName: string; proceeds: number; commission: number; rateBps: number }>();
  for (const line of lines) {
    const key = sellerKey(line.seller_id);
    const current = groups.get(key) ?? { sellerId: line.seller_id, sellerName: line.seller_name, proceeds: 0, commission: 0, rateBps: line.commission_rate_bps };
    current.proceeds += line.lineTotal - line.commission_pence;
    current.commission += line.commission_pence;
    current.rateBps = line.commission_rate_bps;
    groups.set(key, current);
  }
  for (const [key, group] of groups) {
    const cards = lines
      .filter((line) => sellerKey(line.seller_id) === key)
      .map((line) => {
        const product = input.products.find((row) => row.id === line.product_id);
        return {
          postageSize: product?.postage_size,
          quantity: line.quantity,
          unitPricePence: line.unit_price_pence,
          graded: isSealedCondition(product?.condition) ? false : saleCondition(product?.condition) == null,
          cardsInListing: isSealedCondition(product?.condition) ? 1 : bundleSize(product?.bundle_size),
          pack: product?.pack ?? null
        };
      });
    group.proceeds += parcelQuote(cards).pence;
  }

  const shipments = [...groups.entries()].map(([key, group]) => ({
    order_id: order.id,
    seller_key: key,
    seller_id: group.sellerId,
    seller_name: group.sellerName,
    proceeds_pence: group.proceeds,
    commission_pence: group.commission,
    commission_rate_bps: group.rateBps
  }));
  let shipmentError = (await db.from("shipments").insert(shipments)).error;
  if (shipmentError && /commission_rate_bps/.test(shipmentError.message)) {
    shipmentError = (await db.from("shipments").insert(shipments.map(({ commission_rate_bps: _rate, ...row }) => row))).error;
  }
  if (shipmentError) throw new Error(shipmentError.message);
  return order.id;
}

export async function finalizeCheckout(sessionId: string, verifiedEventCreated?: number) {
  const stripe = stripeClient();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid") throw new Error("This payment is not complete.");

  const db = supabaseAdmin();
  const withPaidAt = await db.from("orders").select("id,status,paid_at").eq("stripe_session_id", sessionId).maybeSingle();
  const paidAtColumn = !(withPaidAt.error && /paid_at/.test(withPaidAt.error.message));
  const loaded = paidAtColumn
    ? withPaidAt
    : await db.from("orders").select("id,status").eq("stripe_session_id", sessionId).maybeSingle();
  if (loaded.error) throw new Error(loaded.error.message);
  const order = loaded.data;
  if (!order) throw new Error("This checkout has no order record.");
  const existingPaidAt = paidAtColumn && "paid_at" in order && (typeof order.paid_at === "string" || order.paid_at === null) ? order.paid_at : null;

  let chargeId: string | null = null;
  let chargeCreated: number | null = null;
  if (typeof session.payment_intent === "string") {
    const intent = await stripe.paymentIntents.retrieve(session.payment_intent, { expand: ["latest_charge"] });
    const latest = intent.latest_charge;
    if (latest && typeof latest === "object") {
      chargeId = latest.id;
      chargeCreated = latest.created;
    } else if (typeof latest === "string") {
      chargeId = latest;
      const charge = await stripe.charges.retrieve(latest);
      chargeCreated = charge.created;
    }
  }
  const incomingPaidAt = stripePaidAt(chargeCreated) ?? stripePaidAt(verifiedEventCreated);
  if (!incomingPaidAt) throw new Error("Stripe did not provide the payment time.");
  const paidAt = firstPaidAt(existingPaidAt, incomingPaidAt);

  const shipping = session.shipping_details;
  let justPaid = false;
  if (order.status !== "paid") {
    const paidUpdate = {
      status: "paid" as const,
      charge_id: chargeId,
      customer_email: session.customer_details?.email ?? session.customer_email,
      shipping_name: shipping?.name ?? null,
      shipping_address: shipping?.address ?? null,
      livemode: session.livemode,
      ...(paidAtColumn && !existingPaidAt && paidAt ? { paid_at: paidAt } : {})
    };
    let { data: updated, error: updateError } = await db.from("orders").update(paidUpdate).eq("id", order.id).eq("status", "pending").select("id").maybeSingle();
    if (updateError && /livemode/.test(updateError.message)) {
      const { livemode: _livemode, ...withoutMode } = paidUpdate;
      const retryMode = await db.from("orders").update(withoutMode).eq("id", order.id).eq("status", "pending").select("id").maybeSingle();
      updated = retryMode.data;
      updateError = retryMode.error;
    }
    if (updateError && /paid_at/.test(updateError.message)) {
      const { paid_at: _paidAt, ...withoutPaidAt } = paidUpdate;
      const retry = await db.from("orders").update(withoutPaidAt).eq("id", order.id).eq("status", "pending").select("id").maybeSingle();
      if (retry.error) throw new Error(retry.error.message);
      justPaid = Boolean(retry.data);
    } else if (updateError) {
      throw new Error(updateError.message);
    } else {
      justPaid = Boolean(updated);
    }
  } else {
    if (paidAtColumn && !existingPaidAt && paidAt) {
      await db.from("orders").update({ paid_at: paidAt }).eq("id", order.id).is("paid_at", null);
    }
    if (chargeId) await db.from("orders").update({ charge_id: chargeId }).eq("id", order.id).is("charge_id", null);
  }

  const { data: claimed, error: claimError } = await db.from("orders").update({ stock_adjusted: true }).eq("id", order.id).eq("stock_adjusted", false).select("id").maybeSingle();
  if (claimError) throw new Error(claimError.message);
  if (claimed) await takeOrderStock(order.id, sessionId);

  await applyStripeFee(order.id);
  if (justPaid) {
    await sendSaleEmails(order.id);
    await notifyOrderParties({
      orderId: order.id,
      kind: "order_paid",
      title: "Order paid",
      body: "Payment was recorded for this order.",
      buyer: true,
      seller: true
    });
  }
}

export async function paySeller(shipmentId: string) {
  const db = supabaseAdmin();
  const loaded = await db.from("shipments").select("id,seller_id,seller_key,proceeds_pence,stripe_fee_pence,received_at,delivered_at,refunded_at,shipped_at,tracking_number,arrival_asked_at,payout_approved_at,hold_at,hold_kind,transfer_id,released_at,order_id").eq("id", shipmentId).maybeSingle();
  let shipment = loaded.data;
  let error = loaded.error;
  if (error && /arrival_asked_at|payout_approved_at/.test(error.message)) {
    const fallback = await db.from("shipments").select("id,seller_id,seller_key,proceeds_pence,stripe_fee_pence,received_at,delivered_at,refunded_at,shipped_at,tracking_number,hold_at,hold_kind,transfer_id,released_at,order_id").eq("id", shipmentId).maybeSingle();
    shipment = fallback.data ? { ...fallback.data, arrival_asked_at: null, payout_approved_at: null } : null;
    error = fallback.error;
  }
  if (error || !shipment) throw new Error(error?.message || "Shipment not found.");
  if (payoutAlreadyRecorded(shipment)) return;
  if (shipment.hold_at) {
    await db.from("shipments").update({ payout_error: holdMessage(shipment.hold_kind) }).eq("id", shipment.id);
    return;
  }
  const needsReview = await parcelNeedsReview(shipment.order_id, shipment.seller_id);
  if (!payoutDue({ ...shipment, needsReview })) {
    const waiting = needsReview && shipment.payout_approved_at
      ? `Approved. This payout waits until an hour after the buyer confirms, or ${DELIVERY_PAYOUT_DAYS} days after the courier shows it delivered.`
      : needsReview
        ? "This parcel is over £500. The shop approves the payout."
        : null;
    if (waiting) await db.from("shipments").update({ payout_error: waiting }).eq("id", shipment.id);
    return;
  }
  if (shipment.seller_key === "shop") {
    const { data: released } = await db.from("shipments").update({ released_at: new Date().toISOString(), payout_error: null }).eq("id", shipment.id).is("released_at", null).select("id").maybeSingle();
    if (released) {
      await sendPaidEmail(shipment.id);
      await notifyOrderParties({ orderId: shipment.order_id, shipmentId: shipment.id, kind: "payout_status", title: "Payout released", body: "This shop parcel was released.", buyer: false, seller: true });
    }
    return;
  }
  await applyStripeFee(shipment.order_id);

  const { data: current, error: reloadError } = await db.from("shipments").select("id,seller_id,seller_key,proceeds_pence,stripe_fee_pence,refunded_at,hold_at,hold_kind,transfer_id,released_at,payout_error").eq("id", shipmentId).maybeSingle();
  if (reloadError || !current) throw new Error(reloadError?.message || "Shipment not found.");
  if (payoutAlreadyRecorded(current) || current.seller_key === "shop") return;
  if (current.hold_at) {
    await db.from("shipments").update({ payout_error: holdMessage(current.hold_kind) }).eq("id", current.id);
    return;
  }
  if (current.proceeds_pence <= 0) {
    if ((current.stripe_fee_pence ?? 0) > 0) {
      await db.from("shipments").update({ payout_error: "The card processing fee used this payout." }).eq("id", current.id);
    }
    return;
  }

  const { data: account } = await db.from("seller_payout_accounts").select("stripe_account_id").eq("user_id", current.seller_id).maybeSingle();
  if (!account) {
    await db.from("shipments").update({ payout_error: "Connect a Stripe payout account to receive this sale." }).eq("id", current.id);
    return;
  }
  if (!(await sellerPayoutsReady(current.seller_id))) {
    await db.from("shipments").update({ payout_error: "Stripe has not confirmed this payout account yet." }).eq("id", current.id);
    return;
  }
  try {
    if (!(await ensureSellerBankDebit(account.stripe_account_id))) {
      await db.from("shipments").update({ payout_error: "Stripe cannot take a later refund back from this seller’s bank yet." }).eq("id", current.id);
      return;
    }
  } catch {
    await db.from("shipments").update({ payout_error: "Stripe cannot take a later refund back from this seller’s bank yet." }).eq("id", current.id);
    return;
  }

  const { data: order } = await db.from("orders").select("charge_id").eq("id", shipment.order_id).maybeSingle();
  if (!order?.charge_id) throw new Error("The card payment is not ready to transfer yet.");

  const owed = sellerDebtBalance(await sellerOwedPence(account.stripe_account_id), await recordedSellerDebt(current.seller_id));
  const { taken, payout } = debtDeduction(current.proceeds_pence, owed);
  if (payout <= 0) {
    const { data: covered } = await db.from("shipments").update({
      transfer_id: `debt_${current.id}`,
      released_at: new Date().toISOString(),
      payout_error: "This payout repaid a refund or chargeback that Stripe could not take back."
    }).eq("id", current.id).is("transfer_id", null).select("id").maybeSingle();
    if (covered) {
      if (taken > 0) {
        await commitSellerDebt({
          userId: current.seller_id,
          stripeAccountId: account.stripe_account_id,
          shipmentId: current.id,
          kind: "payout_deduction",
          amountPence: -taken,
          eventKey: payoutDeductionKey(current.id, taken),
          note: "Taken from a later payout."
        });
      }
      await sendPaidEmail(current.id, 0);
    }
    return;
  }

  const existingTransfer = await recordedTransfer(account.stripe_account_id, current.id);
  const transfer = existingTransfer
    ? await stripeClient().transfers.retrieve(existingTransfer)
    : await stripeClient().transfers.create({
    amount: payout,
    currency: "gbp",
    destination: account.stripe_account_id,
    source_transaction: order.charge_id,
    metadata: { shipment_id: current.id }
  }, { idempotencyKey: transferIdempotencyKey(current.id, payout) });

  const { data: paid } = await db.from("shipments").update({
    transfer_id: transfer.id,
    released_at: new Date().toISOString(),
    payout_error: [taken > 0 ? `${gbp(taken)} of this payout repaid an earlier refund or chargeback.` : null, preservedLedger(current.payout_error)].filter(Boolean).join(" ") || null
  }).eq("id", current.id).is("transfer_id", null).select("id").maybeSingle();
  if (!paid) return;
  if (taken > 0) {
    await commitSellerDebt({
      userId: current.seller_id,
      stripeAccountId: account.stripe_account_id,
      shipmentId: current.id,
      kind: "payout_deduction",
      amountPence: -taken,
      eventKey: payoutDeductionKey(current.id, taken),
      note: "Taken from a later payout."
    });
  }
  await sendPaidEmail(current.id, payout);
  await notifyOrderParties({ orderId: shipment.order_id, shipmentId: current.id, kind: "payout_status", title: "Seller payout sent", body: "The seller payout for this parcel was recorded.", buyer: false, seller: true });
}

async function reverseSellerTransfer(transferId: string, shipmentId: string, amount: number) {
  if (!transferId.startsWith("tr_") || amount <= 0) return "skipped" as const;
  const stripe = stripeClient();
  const transfer = await stripe.transfers.retrieve(transferId);
  const reversals = await stripe.transfers.listReversals(transferId, { limit: 10 });
  const sameRequestFound = (reversals.data ?? []).some((reversal) => reversal.amount === amount && (!reversal.metadata?.shipment_id || reversal.metadata.shipment_id === shipmentId));
  if (!sameRequestFound && reversals.has_more) throw new Error("Stripe's reversal balance transactions could not be read.");
  const decision = reversalAlreadyRecorded({
    requestedPence: amount,
    transferAmountPence: transfer.amount,
    amountReversedPence: transfer.amount_reversed ?? 0,
    sameRequestFound
  });
  if (decision === "reuse") return "reversed" as const;
  if (decision === "unknown") throw new Error("Stripe's reversal balance transactions could not be read.");
  if (decision === "exceeds") {
    const remaining = ((transfer.amount - (transfer.amount_reversed ?? 0)) / 100).toFixed(2);
    const requested = (amount / 100).toFixed(2);
    throw new Error(`This transfer only has (£${remaining}) remaining to reverse. We cannot reverse (£${requested}).`);
  }
  try {
    await stripe.transfers.createReversal(transferId, {
      amount,
      metadata: { shipment_id: shipmentId }
    }, { idempotencyKey: reversalIdempotencyKey(shipmentId, amount) });
    return "reversed" as const;
  } catch (error) {
    const result = reversalResult(error instanceof Error ? error.message : "");
    if (result === "reversed" || result === "short") return result;
    throw error;
  }
}

async function recordedTransfer(destination: string, shipmentId: string) {
  const listed = await stripeClient().transfers.list({ destination, limit: 100 });
  const existing = listed.data.find((transfer) => transfer.metadata?.shipment_id === shipmentId)?.id ?? null;
  if (transferAlreadyRecorded(existing) === "reuse") return existing;
  if (listed.has_more) throw new Error("The existing payout could not be confirmed, so another one was not sent.");
  return null;
}

const DISPUTE_FEE_TEXT = "Stripe's chargeback fee comes off the next payout.";

function recordedFee(payoutError: string | null | undefined, shipmentId: string) {
  const match = payoutError?.match(new RegExp(`fee:${shipmentId}:(\\d+)`));
  const amount = match ? Number(match[1]) : 0;
  return Number.isInteger(amount) && amount > 0 ? amount : 0;
}

function disputeFeeNote(shipmentId: string, amount: number) {
  return amount > 0 ? `fee:${shipmentId}:${amount} ${DISPUTE_FEE_TEXT}` : null;
}

function replaceFeeNote(payoutError: string | null | undefined, shipmentId: string, amount: number) {
  const stripped = (payoutError ?? "").replace(new RegExp(`\\s*fee:${shipmentId}:\\d+ ${DISPUTE_FEE_TEXT.replace(".", "\\.")}`, "g"), "").trim();
  const note = disputeFeeNote(shipmentId, amount);
  if (!note) return stripped || null;
  return stripped ? `${stripped} ${note}` : note;
}

async function rememberUncollected(transferId: string, shipmentId: string, amount: number) {
  const db = supabaseAdmin();
  const { data: shipment } = await db.from("shipments").select("seller_id,payout_error").eq("id", shipmentId).maybeSingle();
  const marker = sellerDebtMarker(shipmentId, amount);
  if (!shipment?.payout_error?.includes(marker)) {
    await db.from("shipments").update({
      payout_error: replaceFeeNote(`${marker} Stripe could not take this payout back. It comes off the next payout.`, shipmentId, recordedFee(shipment?.payout_error, shipmentId))
    }).eq("id", shipmentId);
  }
  const transfer = await stripeClient().transfers.retrieve(transferId);
  const accountId = typeof transfer.destination === "string" ? transfer.destination : transfer.destination?.id;
  if (!accountId) throw new Error("The seller payout account is missing.");
  if (shipment?.seller_id) {
    await commitSellerDebt({
      userId: shipment.seller_id,
      stripeAccountId: accountId,
      shipmentId,
      kind: "reversal_failed",
      amountPence: amount,
      eventKey: reversalDebtKey(shipmentId, amount),
      note: "Stripe could not reverse this transfer. It stays on the seller account."
    });
  } else {
    const owed = await sellerOwedPence(accountId);
    await setSellerOwedPence(accountId, owed + amount);
  }
}

async function shipmentsForCharge(chargeId: string) {
  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("id").eq("charge_id", chargeId).maybeSingle();
  if (!order) return [];
  const { data: shipments, error } = await db.from("shipments").select("id,seller_id,seller_key,proceeds_pence,transfer_id,payout_error,refunded_at").eq("order_id", order.id);
  if (error) throw new Error(error.message);
  return shipments ?? [];
}

/** What Stripe has charged the shop for this dispute and not returned. The disputed card payment itself is separate. */
async function netDisputeFeePence(disputeId: string) {
  const dispute = await stripeClient().disputes.retrieve(disputeId, { expand: ["balance_transactions"] });
  let fee = 0;
  for (const entry of dispute.balance_transactions ?? []) {
    const transaction = typeof entry === "string" ? await stripeClient().balanceTransactions.retrieve(entry) : entry;
    if (transaction.currency !== "gbp" || !Number.isInteger(transaction.fee)) continue;
    fee += transaction.fee;
  }
  return Math.max(0, fee);
}

async function setShipmentFeeDebt(shipment: { id: string; seller_id: string; payout_error: string | null }, nextFee: number) {
  const previous = recordedFee(shipment.payout_error, shipment.id);
  if (previous === nextFee) return;
  const db = supabaseAdmin();
  const { data: account } = await db.from("seller_payout_accounts").select("stripe_account_id").eq("user_id", shipment.seller_id).maybeSingle();
  if (!account?.stripe_account_id) throw new Error("The seller payout account is missing.");
  const delta = nextFee - previous;
  if (delta !== 0) {
    await commitSellerDebt({
      userId: shipment.seller_id,
      stripeAccountId: account.stripe_account_id,
      shipmentId: shipment.id,
      kind: "dispute_fee",
      amountPence: delta,
      eventKey: disputeFeeDebtKey(shipment.id, nextFee),
      note: "Stripe's dispute fee stays on the seller account."
    });
  }
  const { error } = await db.from("shipments").update({
    payout_error: replaceFeeNote(shipment.payout_error, shipment.id, nextFee)
  }).eq("id", shipment.id);
  if (error) throw new Error(error.message);
}

/** Split Stripe's chargeback fee across the parcels in the payment. The shop keeps the share of a parcel it sold itself. */
export async function syncDisputeFee(chargeId: string, disputeId: string) {
  const fee = await netDisputeFeePence(disputeId);
  const parcels = (await shipmentsForCharge(chargeId)).filter((shipment) => shipment.proceeds_pence > 0 && !shipment.refunded_at);
  if (parcels.length === 0) return;
  const shares = splitCommission(fee, parcels.map((shipment) => shipment.proceeds_pence));
  for (let index = 0; index < parcels.length; index += 1) {
    const parcel = parcels[index];
    if (parcel.seller_key === "shop" || !parcel.seller_id) continue;
    if (shares[index] === 0 && recordedFee(parcel.payout_error, parcel.id) === 0) continue;
    await setShipmentFeeDebt({ id: parcel.id, seller_id: parcel.seller_id, payout_error: parcel.payout_error }, shares[index]);
  }
}

const CHARGEBACK_REASON = "The card payment was charged back.";

/** Mark every parcel on the charge, including one whose transfer has already been sent. The transfer id stays. */
export async function holdChargeback(chargeId: string) {
  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("id").eq("charge_id", chargeId).maybeSingle();
  if (!order) return;
  const { data: shipments, error } = await db.from("shipments").select("id,hold_at,hold_kind,transfer_id,payout_error").eq("order_id", order.id).is("refunded_at", null);
  if (error) throw new Error(error.message);
  for (const shipment of shipments ?? []) {
    if (shipment.hold_kind === "chargeback") continue;
    const { error: updateError } = await db.from("shipments").update({
      hold_at: shipment.hold_at ?? new Date().toISOString(),
      hold_kind: "chargeback",
      hold_reason: CHARGEBACK_REASON,
      payout_error: chargebackNote(shipment.payout_error)
    }).eq("id", shipment.id).is("refunded_at", null);
    if (updateError) throw new Error(updateError.message);
    await notifyOrderParties({ orderId: order.id, shipmentId: shipment.id, kind: "dispute_opened", title: "Chargeback opened", body: "A card chargeback is holding this parcel.", buyer: true, seller: true });
  }
}

function taggedBooks(note: string | null, shipmentId: string, books: { recoveredPence: number; pendingPence: number; reservedPence: number; unrecoveredPence: number }) {
  let next = withLedgerTag(note, "ledger", shipmentId, 1);
  next = withLedgerTag(next, "recovered", shipmentId, books.recoveredPence);
  next = withLedgerTag(next, "pending", shipmentId, books.pendingPence);
  next = withLedgerTag(next, "reserved", shipmentId, books.reservedPence);
  return withLedgerTag(next, "unrecovered", shipmentId, books.unrecoveredPence);
}

/** Read the transfer after Stripe replies. A missing balance transaction leaves the result unknown. */
async function booksForTransfer(transferId: string, requested: number) {
  const stripe = stripeClient();
  const transfer = await stripe.transfers.retrieve(transferId);
  if (!connectedBalanceAccepted(stripeBalanceMode(), transfer.livemode)) return null;
  const amountReversed = typeof transfer.amount_reversed === "number" ? transfer.amount_reversed : null;
  const transferTransaction = typeof transfer.balance_transaction === "string" ? transfer.balance_transaction : transfer.balance_transaction?.id;
  if (!transferTransaction || amountReversed == null) return null;
  const transferBalance = await stripe.balanceTransactions.retrieve(transferTransaction);
  if (!connectedBalanceAccepted(stripeBalanceMode(), readingLivemode(transferBalance), false)) return null;
  const transferStatus = transferBalance.status === "pending" || transferBalance.status === "available" ? transferBalance.status : null;
  const reversals = await stripe.transfers.listReversals(transferId, { limit: 10 });
  const reserveRows: { id: string; amount: number; created?: number; currency: string; reporting_category: string; livemode?: boolean }[] = [];
  let startingAfter = "";
  for (let page = 0; page < 20; page += 1) {
    const reserveList = await stripe.balanceTransactions.list({
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {})
    });
    if (reserveList.data.some((row) => !connectedBalanceAccepted(stripeBalanceMode(), readingLivemode(row), false))) return null;
    reserveRows.push(...reserveList.data);
    if (!reserveList.has_more || reserveList.data.length === 0) break;
    startingAfter = reserveList.data[reserveList.data.length - 1]?.id ?? "";
    if (!startingAfter) return null;
    if (page === 19 && reserveList.has_more) return null;
  }
  const unusedReserves = reserveRows.filter((row) => row.currency === "gbp" && row.reporting_category === "connect_reserved_funds");
  const refunds: ReversalRefund[] = [];
  for (const reversal of reversals.data ?? []) {
    const balanceId = typeof reversal.balance_transaction === "string" ? reversal.balance_transaction : reversal.balance_transaction?.id;
    if (!balanceId || !Number.isInteger(reversal.amount)) return null;
    const balance = await stripe.balanceTransactions.retrieve(balanceId);
    if (!connectedBalanceAccepted(stripeBalanceMode(), readingLivemode(balance), false)) return null;
    if (balance.status !== "pending" && balance.status !== "available") return null;
    const matchIndex = unusedReserves.findIndex((row) => row.amount === -reversal.amount && Math.abs((row.created ?? 0) - (reversal.created ?? 0)) <= 180);
    const match = matchIndex >= 0 ? unusedReserves.splice(matchIndex, 1)[0] : undefined;
    refunds.push({
      amountPence: reversal.amount,
      status: balance.status,
      reservedPence: match ? reversal.amount : 0
    });
  }
  const books = reversalBooks({
    requestedPence: requested,
    amountReversedPence: amountReversed,
    transferStatus,
    refunds
  });
  if (!books.known || books.recoveredPence == null || books.pendingPence == null || books.reservedPence == null || books.unrecoveredPence == null) return null;
  return {
    complete: books.complete,
    recoveredPence: books.recoveredPence,
    pendingPence: books.pendingPence,
    reservedPence: books.reservedPence,
    unrecoveredPence: books.unrecoveredPence
  };
}

/** Read reversal balance transactions and store them. It does not create a transfer, reversal, or refund. */
export async function reconcileReversalBooks() {
  const db = supabaseAdmin();
  const { data, error } = await db.from("shipments").select("id,transfer_id,payout_error").not("transfer_id", "is", null);
  if (error) return { confirmed: false as const, updated: 0 };
  let updated = 0;
  for (const shipment of data ?? []) {
    if (!shipment.transfer_id?.startsWith("tr_")) continue;
    try {
      const transfer = await stripeClient().transfers.retrieve(shipment.transfer_id);
      if (!connectedBalanceAccepted(stripeBalanceMode(), transfer.livemode)) return { confirmed: false as const, updated };
      const books = await booksForTransfer(shipment.transfer_id, transfer.amount);
      if (!books) return { confirmed: false as const, updated };
      const { error: updateError } = await db.from("shipments").update({
        payout_error: taggedBooks(shipment.payout_error, shipment.id, books)
      }).eq("id", shipment.id);
      if (updateError) return { confirmed: false as const, updated };
      updated += 1;
    } catch {
      return { confirmed: false as const, updated };
    }
  }
  return { confirmed: true as const, updated };
}

/** Stripe has taken the chargeback from the shop. Pull the seller's payout back, or record it against their next payout. */
export async function recoverPaidSellers(chargeId: string, disputePence?: number) {
  let remaining = disputePence && disputePence > 0 ? disputePence : Number.POSITIVE_INFINITY;
  const db = supabaseAdmin();
  for (const shipment of await shipmentsForCharge(chargeId)) {
    const transferId = liveTransferId(shipment.transfer_id, shipment.payout_error, shipment.id);
    if (!transferId || shipment.seller_key === "shop" || shipment.proceeds_pence <= 0) continue;
    const amount = Math.min(shipment.proceeds_pence, remaining);
    if (amount <= 0) continue;
    const result = await reverseSellerTransfer(transferId, shipment.id, amount);
    if (result === "short") await rememberUncollected(transferId, shipment.id, amount);
    const { data: fresh } = await db.from("shipments").select("payout_error").eq("id", shipment.id).maybeSingle();
    const books = await booksForTransfer(transferId, amount);
    if (!books) throw new Error("Stripe's reversal balance transactions could not be read.");
    const { error } = await db.from("shipments").update({
      payout_error: taggedBooks(chargebackNote(fresh?.payout_error ?? shipment.payout_error), shipment.id, books)
    }).eq("id", shipment.id);
    if (error) throw new Error(error.message);
    const confirmed = (books.recoveredPence ?? 0) + (books.pendingPence ?? 0) + (books.reservedPence ?? 0);
    if (result === "reversed" || result === "short") remaining -= Math.min(amount, confirmed);
  }
}

/** The shop won the chargeback, or Stripe returned the money. Pay the seller again and clear the hold. */
export async function repayChargeback(chargeId: string, disputeId: string) {
  const db = supabaseAdmin();
  for (const shipment of await shipmentsForCharge(chargeId)) {
    if (shipment.seller_key === "shop") continue;
    const feeKept = disputeFeeNote(shipment.id, recordedFee(shipment.payout_error, shipment.id));
    const ledgerOnly = preservedLedger(shipment.payout_error)?.replace(/fee:[0-9a-f-]+:\d+/gi, "").replace(/\s+/g, " ").trim();
    let note = [feeKept, ledgerOnly].filter(Boolean).join(" ") || null;
    const owedMatch = shipment.payout_error?.match(new RegExp(`owed:${shipment.id}:(\\d+)`));
    if (owedMatch && shipment.seller_id) {
      const { data: account } = await db.from("seller_payout_accounts").select("stripe_account_id").eq("user_id", shipment.seller_id).maybeSingle();
      if (account?.stripe_account_id) {
        await commitSellerDebt({
          userId: shipment.seller_id,
          stripeAccountId: account.stripe_account_id,
          shipmentId: shipment.id,
          kind: "chargeback_repaid",
          amountPence: -Number(owedMatch[1]),
          eventKey: chargebackRepaidKey(shipment.id, Number(owedMatch[1])),
          note: "The chargeback repayment reduced the seller shortfall."
        });
      }
      note = note?.replace(new RegExp(`\\s*owed:${shipment.id}:\\d+`, "g"), "").trim() || null;
      await db.from("shipments").update({ payout_error: note }).eq("id", shipment.id);
    }
    const originalTransfer = shipment.transfer_id?.startsWith("tr_") ? shipment.transfer_id : null;
    if (originalTransfer && !shipment.payout_error?.includes(`reinstated:${shipment.id}:`)) {
      const transfer = await stripeClient().transfers.retrieve(originalTransfer);
      const reversed = transfer.amount_reversed ?? 0;
      const destination = typeof transfer.destination === "string" ? transfer.destination : transfer.destination?.id;
      if (reversed > 0 && destination) {
        const listed = await stripeClient().transfers.list({ destination, limit: 100 });
        const existing = listed.data.find((row) => row.metadata?.shipment_id === shipment.id && row.metadata?.dispute_id === disputeId);
        if (!existing && listed.has_more) throw new Error("The existing repayment could not be confirmed, so another one was not sent.");
        const next = existing ?? await stripeClient().transfers.create({
          amount: reversed,
          currency: "gbp",
          destination,
          metadata: { shipment_id: shipment.id, dispute_id: disputeId, original_transfer: originalTransfer }
        }, { idempotencyKey: reinstateIdempotencyKey(shipment.id, disputeId) });
        note = [note, `reinstated:${shipment.id}:${next.id}`].filter(Boolean).join(" ");
        await db.from("shipments").update({ payout_error: note }).eq("id", shipment.id);
      }
    }
    await db.from("shipments").update({
      hold_at: null,
      hold_kind: null,
      hold_reason: null,
      payout_error: note
    }).eq("id", shipment.id).eq("hold_kind", "chargeback");
  }
}

export async function recordDelivery(shipmentId: string, when: Date) {
  const db = supabaseAdmin();
  const { data, error } = await db.from("shipments").update({ delivered_at: when.toISOString() }).eq("id", shipmentId).is("delivered_at", null).select("id").maybeSingle();
  if (error && !/delivered_at/.test(error.message)) throw new Error(error.message);
  if (data) {
    await sendDeliveredEmail(shipmentId);
    const parcel = await db.from("shipments").select("order_id").eq("id", shipmentId).maybeSingle();
    if (parcel.data?.order_id) {
      await notifyOrderParties({ orderId: parcel.data.order_id, shipmentId, kind: "delivered", title: "Parcel delivered", body: "The courier marked this parcel as delivered.", buyer: true, seller: true });
    }
  }
}

export async function saveTracking(shipmentId: string, tracking: { status: string; events: { time: string | null; description: string; location: string; status: string }[] }) {
  const db = supabaseAdmin();
  const { error } = await db.from("shipments").update({
    tracking_status: tracking.status,
    tracking_events: tracking.events,
    tracked_at: new Date().toISOString()
  }).eq("id", shipmentId);
  if (error && !/tracking_status|tracking_events|tracked_at/.test(error.message)) throw new Error(error.message);
}

export async function noteDeliveries() {
  const db = supabaseAdmin();
  const { data, error } = await db.from("shipments").select("id,carrier,tracking_number,tracked_at").is("delivered_at", null).is("refunded_at", null).is("transfer_id", null).is("released_at", null).not("tracking_number", "is", null);
  if (error) {
    if (/delivered_at|refunded_at|tracked_at/.test(error.message)) return;
    throw new Error(error.message);
  }
  const fresh = Date.now() - 6 * 60 * 60 * 1000;
  for (const shipment of data ?? []) {
    if (!shipment.tracking_number) continue;
    if (shipment.tracked_at && new Date(shipment.tracked_at).getTime() > fresh) continue;
    const tracking = await lookupTracking(shipment.carrier, shipment.tracking_number);
    if (!tracking) continue;
    await saveTracking(shipment.id, tracking);
    const when = deliveryMoment(tracking);
    if (when) await recordDelivery(shipment.id, when);
  }
}

/** Refunds the card payment. The copy stays off sale until the seller confirms it can be listed again. */
export async function refundShipment(shipmentId: string) {
  const db = supabaseAdmin();
  const { data: shipment, error } = await db.from("shipments").select("id,seller_key,proceeds_pence,commission_pence,stripe_fee_pence,transfer_id,payout_error,refunded_at,hold_at,order_id").eq("id", shipmentId).maybeSingle();
  if (error || !shipment) throw new Error(error?.message || "Unknown parcel.");
  if (shipment.refunded_at) return;
  if (!shipment.hold_at && !shipment.transfer_id) throw new Error("The buyer has not asked for a refund or opened a dispute.");
  await applyStripeFee(shipment.order_id);

  const { data: current, error: reloadError } = await db.from("shipments").select("id,seller_key,proceeds_pence,commission_pence,stripe_fee_pence,transfer_id,payout_error,refunded_at,order_id").eq("id", shipmentId).maybeSingle();
  if (reloadError || !current) throw new Error(reloadError?.message || "Unknown parcel.");
  if (current.refunded_at) return;
  const gross = parcelRefundPence(current);
  if (gross <= 0) throw new Error("There is nothing left to refund.");

  const { data: order } = await db.from("orders").select("charge_id").eq("id", current.order_id).maybeSingle();
  if (!order?.charge_id) throw new Error("The card payment is not ready to refund.");
  const stripe = stripeClient();
  const transferId = liveTransferId(current.transfer_id, current.payout_error, current.id);
  let note = current.payout_error as string | null;
  if (transferId && current.seller_key !== "shop" && current.proceeds_pence > 0) {
    const result = await reverseSellerTransfer(transferId, current.id, current.proceeds_pence);
    if (result === "short") {
      try {
        await rememberUncollected(transferId, current.id, current.proceeds_pence);
      } catch {
        // An unreadable seller balance must not stop the buyer's refund. The shortfall note is already stored.
      }
    }
    const { data: fresh } = await db.from("shipments").select("payout_error").eq("id", current.id).maybeSingle();
    note = fresh?.payout_error ?? note;
  }
  const existingRefunds = await stripe.refunds.list({ charge: order.charge_id, limit: 100 });
  const parcelRefunds = existingRefunds.data.filter((refund) => refund.metadata?.shipment_id === current.id);
  const existingRefund = parcelRefunds.find((refund) => refund.status !== "failed" && refund.status !== "canceled");
  const failedRefund = parcelRefunds.find((refund) => refund.status === "failed" || refund.status === "canceled");
  if (!existingRefund && existingRefunds.has_more) throw new Error("The existing refund could not be confirmed, so another one was not sent.");
  let refund = existingRefund;
  if (!refund) {
    try {
      refund = await stripe.refunds.create({
        charge: order.charge_id,
        amount: gross,
        metadata: { shipment_id: current.id }
      }, { idempotencyKey: refundIdempotencyKey(current.id, failedRefund?.id) });
    } catch {
      await reopenFailedRefund({
        id: failedRefund?.id,
        metadata: { shipment_id: current.id },
        failure_reason: "retry_refused"
      });
      throw new Error("The card refund failed. The buyer is still owed this parcel.");
    }
  }
  if (refund.status === "failed" || refund.status === "canceled") {
    await reopenFailedRefund({
      id: refund.id,
      metadata: { shipment_id: current.id },
      failure_reason: refund.failure_reason ?? "failed"
    });
    throw new Error("The card refund failed. The buyer is still owed this parcel.");
  }
  const { error: saveError } = await db.from("shipments").update({
    refunded_at: new Date().toISOString(),
    stripe_refund_id: refund.id,
    released_at: new Date().toISOString(),
    payout_error: preservedLedger(note)
  }).eq("id", current.id);
  if (saveError) throw new Error(saveError.message);
  await notifyOrderParties({ orderId: current.order_id, shipmentId: current.id, kind: "refund_completed", title: "Refund completed", body: "The refund for this parcel was recorded.", buyer: true, seller: true });
}

export async function reopenFailedRefund(refund: { id?: unknown; metadata?: unknown; failure_reason?: unknown }) {
  const refundId = typeof refund.id === "string" ? refund.id : "";
  const metadata = refund.metadata && typeof refund.metadata === "object" ? refund.metadata as { shipment_id?: unknown } : null;
  const shipmentId = typeof metadata?.shipment_id === "string" ? metadata.shipment_id : "";
  if (!refundId && !shipmentId) return;
  const db = supabaseAdmin();
  const loaded = shipmentId
    ? await db.from("shipments").select("id,hold_at,hold_kind,payout_error,stripe_refund_id").eq("id", shipmentId).maybeSingle()
    : await db.from("shipments").select("id,hold_at,hold_kind,payout_error,stripe_refund_id").eq("stripe_refund_id", refundId).maybeSingle();
  if (loaded.error || !loaded.data?.id) return;
  if (loaded.data.stripe_refund_id && refundId && loaded.data.stripe_refund_id !== refundId) return;
  const reason = typeof refund.failure_reason === "string" && refund.failure_reason ? refund.failure_reason : "failed";
  const { error } = await db.from("shipments").update({
    refunded_at: null,
    released_at: null,
    hold_at: loaded.data.hold_at ?? new Date().toISOString(),
    hold_kind: "refund_failed",
    hold_reason: "The card refund failed. The buyer is still owed this parcel.",
    payout_error: `The card refund failed (${reason}). The buyer is still owed this parcel.`
  }).eq("id", loaded.data.id);
  if (error) throw new Error(error.message);
  const parcel = await db.from("shipments").select("order_id").eq("id", loaded.data.id).maybeSingle();
  if (parcel.data?.order_id) {
    await notifyOrderParties({ orderId: parcel.data.order_id, shipmentId: loaded.data.id, kind: "refund_failed", title: "Refund failed", body: "The card refund failed. The buyer is still owed this parcel.", buyer: true, seller: true });
  }
}

export async function releaseHold(shipmentId: string) {
  const db = supabaseAdmin();
  const { data: shipment, error } = await db.from("shipments").select("id,refunded_at,hold_at,hold_kind").eq("id", shipmentId).maybeSingle();
  if (error || !shipment) throw new Error(error?.message || "Unknown parcel.");
  if (shipment.refunded_at) throw new Error("This parcel has already been refunded.");
  if (shipment.hold_kind === "chargeback") throw new Error("The card payment was charged back. The seller is not paid while that is open.");
  if (!shipment.hold_at) return;
  const { error: updateError } = await db.from("shipments").update({
    hold_at: null,
    hold_kind: null,
    hold_reason: null,
    payout_error: null
  }).eq("id", shipmentId);
  if (updateError) throw new Error(updateError.message);
}

function orderStart(order: { created_at?: string | null; paid_at?: string | null } | null, paidAtColumn: boolean) {
  return postingStart(order, paidAtColumn);
}

export async function holdUnpostedSales() {
  const db = supabaseAdmin();
  const now = Date.now();
  const first = await db.from("shipments").select("id,orders!inner(status,created_at,paid_at)").is("tracking_number", null).is("hold_at", null).is("refunded_at", null).is("transfer_id", null).is("released_at", null).eq("orders.status", "paid");
  const due: { id: string; started: string }[] = [];
  const collect = (rows: { id: string; orders: unknown }[] | null, paidAtColumn: boolean) => {
    for (const shipment of rows ?? []) {
      const order = Array.isArray(shipment.orders) ? shipment.orders[0] : shipment.orders;
      const started = orderStart(order, paidAtColumn);
      if (started) due.push({ id: shipment.id, started });
    }
  };
  if (first.error && /paid_at/.test(first.error.message)) {
    const fallback = await db.from("shipments").select("id,orders!inner(status,created_at)").is("tracking_number", null).is("hold_at", null).is("refunded_at", null).is("transfer_id", null).is("released_at", null).eq("orders.status", "paid");
    if (fallback.error) {
      if (/hold_at|refunded_at|released_at/.test(fallback.error.message)) return;
      throw new Error(fallback.error.message);
    }
    collect(fallback.data, false);
  } else if (first.error) {
    if (/hold_at|refunded_at|released_at/.test(first.error.message)) return;
    throw new Error(first.error.message);
  } else {
    collect(first.data, true);
  }
  for (const shipment of due) {
    if (!postingDeadlineDue(shipment.started, now)) continue;
    const { data: held, error: holdError } = await db.from("shipments").update({
      hold_kind: "unposted",
      hold_reason: "No tracking number was added within 5 days of payment.",
      hold_at: new Date().toISOString(),
      payout_error: holdMessage("unposted")
    }).eq("id", shipment.id).is("tracking_number", null).is("hold_at", null).select("id").maybeSingle();
    if (holdError || !held) continue;
    await refundUnpostedParcel(held.id);
  }
}

async function refundHeldParcel(shipmentId: string, emailed: (shipmentId: string) => Promise<void>) {
  const db = supabaseAdmin();
  try {
    await refundShipment(shipmentId);
  } catch (failure) {
    const message = failure instanceof Error ? failure.message : "The refund could not be sent yet.";
    await db.from("shipments").update({ payout_error: message }).eq("id", shipmentId);
    return;
  }
  try {
    await emailed(shipmentId);
  } catch {
    // The refund has already been sent.
  }
}

async function refundUnpostedParcel(shipmentId: string) {
  await refundHeldParcel(shipmentId, sendUnpostedRefundEmail);
}

async function refundUnpostedParcels() {
  const db = supabaseAdmin();
  const { data, error } = await db.from("shipments").select("id").eq("hold_kind", "unposted").is("tracking_number", null).is("refunded_at", null);
  if (error) {
    if (/hold_kind|refunded_at/.test(error.message)) return;
    throw new Error(error.message);
  }
  for (const shipment of data ?? []) await refundUnpostedParcel(shipment.id);
}

const DUE_COLUMNS = "id,received_at,delivered_at,refunded_at,tracking_number,shipped_at,arrival_asked_at,payout_approved_at";
const DUE_COLUMNS_FALLBACK = "id,received_at,delivered_at,refunded_at,tracking_number,shipped_at";

async function selectUnpaid(filter: (columns: string) => PromiseLike<{ data: DueShipment[] | null; error: { message: string } | null }>) {
  const first = await filter(DUE_COLUMNS);
  if (first.error && /arrival_asked_at|payout_approved_at/.test(first.error.message)) {
    const second = await filter(DUE_COLUMNS_FALLBACK);
    if (second.error) return { data: null, error: second.error };
    return { data: (second.data ?? []).map((row) => ({ ...row, arrival_asked_at: null, payout_approved_at: null })), error: null };
  }
  return { data: first.data, error: first.error };
}

export async function approvePayout(shipmentId: string) {
  const db = supabaseAdmin();
  const { data, error } = await db.from("shipments").update({ payout_approved_at: new Date().toISOString(), payout_error: null }).eq("id", shipmentId).is("refunded_at", null).is("transfer_id", null).is("released_at", null).select("id").maybeSingle();
  if (error && /payout_approved_at/.test(error.message)) throw new Error("Approving a payout without a delivery scan is not enabled in the database yet.");
  if (error) throw new Error(error.message);
  if (!data) throw new Error("This parcel has already been paid or refunded.");
  await paySeller(shipmentId);
}

async function payDueShipments(rows: DueShipment[] | null) {
  const db = supabaseAdmin();
  for (const shipment of rows ?? []) {
    if (!payoutDue(shipment)) continue;
    try {
      await paySeller(shipment.id);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Stripe could not pay the seller yet.";
      await db.from("shipments").update({ payout_error: message }).eq("id", shipment.id);
    }
  }
}

export async function releaseSellerPayouts(sellerId: string) {
  const db = supabaseAdmin();
  const { data, error } = await selectUnpaid((columns) => db.from("shipments").select(columns).eq("seller_id", sellerId).is("transfer_id", null).is("released_at", null).is("hold_at", null).is("refunded_at", null) as PromiseLike<{ data: DueShipment[] | null; error: { message: string } | null }>);
  if (error) {
    if (/released_at|hold_at|delivered_at|refunded_at/.test(error.message)) return;
    throw new Error(error.message);
  }
  await payDueShipments(data);
}

async function releaseBuyerPayouts(buyerId: string) {
  const db = supabaseAdmin();
  const buyerColumns = (columns: string) => columns.includes("arrival_asked_at")
    ? "id,received_at,delivered_at,refunded_at,tracking_number,shipped_at,arrival_asked_at,orders!inner(buyer_id)"
    : "id,received_at,delivered_at,refunded_at,tracking_number,shipped_at,orders!inner(buyer_id)";
  const { data, error } = await selectUnpaid((columns) => db.from("shipments").select(buyerColumns(columns)).eq("orders.buyer_id", buyerId).is("transfer_id", null).is("released_at", null).is("hold_at", null).is("refunded_at", null) as PromiseLike<{ data: DueShipment[] | null; error: { message: string } | null }>);
  if (error) {
    if (/released_at|hold_at|delivered_at|refunded_at/.test(error.message)) return;
    throw new Error(error.message);
  }
  await payDueShipments(data);
}

export async function settleAccountPayouts(userId: string) {
  try {
    await releaseSellerPayouts(userId);
    await releaseBuyerPayouts(userId);
  } catch {
    // One seller's payout must not stop the account page loading.
  }
}

async function askStalledParcels() {
  const db = supabaseAdmin();
  const { data, error } = await db.from("shipments").select("id,shipped_at,tracking_number").not("tracking_number", "is", null).is("delivered_at", null).is("received_at", null).is("arrival_asked_at", null).is("hold_at", null).is("refunded_at", null).is("transfer_id", null).is("released_at", null);
  if (error) {
    if (/arrival_asked_at|delivered_at|received_at|hold_at|refunded_at|released_at/.test(error.message)) return;
    throw new Error(error.message);
  }
  const cutoff = Date.now() - STALL_ASK_MS;
  for (const shipment of data ?? []) {
    if (!shipment.shipped_at || new Date(shipment.shipped_at).getTime() > cutoff) continue;
    const askedAt = new Date().toISOString();
    const { data: saved, error: saveError } = await db.from("shipments").update({ arrival_asked_at: askedAt }).eq("id", shipment.id).is("arrival_asked_at", null).is("delivered_at", null).is("received_at", null).select("id").maybeSingle();
    if (saveError || !saved) continue;
    await sendArrivalEmail(shipment.id);
  }
}

export async function releaseDuePayouts() {
  try {
    await refundOversoldParcels();
    await refundUnpostedParcels();
  } catch {
    // A missed refund must not stop payouts that are already due.
  }
  try {
    await holdUnpostedSales();
  } catch {
    // A missed hold must not stop payouts that are already due.
  }
  try {
    await noteDeliveries();
  } catch {
    // A courier lookup can fail. Buyer confirmation can still pay the seller.
  }
  try {
    await askStalledParcels();
  } catch {
    // A missed arrival email must not stop payouts that are already due.
  }
  const db = supabaseAdmin();
  const { data, error } = await selectUnpaid((columns) => db.from("shipments").select(columns).is("transfer_id", null).is("released_at", null).is("hold_at", null).is("refunded_at", null) as PromiseLike<{ data: DueShipment[] | null; error: { message: string } | null }>);
  if (error) {
    if (/released_at|hold_at|delivered_at|refunded_at/.test(error.message)) return;
    throw new Error(error.message);
  }
  await payDueShipments(data);
}

async function acceptedOfferForOrder(orderId: string) {
  const db = supabaseAdmin();
  const link = await db.from("offer_checkouts").select("offer_id").eq("order_id", orderId).maybeSingle();
  if (link.error) {
    if (offerStorageMissing(link.error.message)) return null;
    throw new Error(link.error.message);
  }
  if (!link.data?.offer_id) return null;
  const offer = await db.from("offers").select("id,listing_id,status").eq("id", link.data.offer_id).eq("status", "accepted").maybeSingle();
  if (offer.error) {
    if (offerStorageMissing(offer.error.message)) return null;
    throw new Error(offer.error.message);
  }
  if (!offer.data) return null;
  return { offerId: offer.data.id as string, listingId: offer.data.listing_id as string };
}

async function markOfferPaid(offerId: string) {
  const db = supabaseAdmin();
  const offer = await db.from("offers").select("id,buyer_id,seller_id,amount_pence").eq("id", offerId).eq("status", "accepted").maybeSingle();
  if (offer.error) {
    if (offerStorageMissing(offer.error.message)) return true;
    throw new Error(offer.error.message);
  }
  if (!offer.data) return false;
  const saved = await db.from("offers").update({ status: "paid", turn: "none", updated_at: new Date().toISOString() }).eq("id", offerId).eq("status", "accepted").select("id").maybeSingle();
  if (saved.error) throw new Error(saved.error.message);
  if (!saved.data) return false;
  const event = await db.from("offer_events").insert({ offer_id: offerId, actor_id: offer.data.buyer_id, action: "pay", amount_pence: offer.data.amount_pence, note: "" });
  const note = await db.from("offer_notifications").insert({ owner_id: offer.data.seller_id, offer_id: offerId, title: "An offer was paid", body: "The buyer paid the accepted offer." });
  if ((event.error && !offerStorageMissing(event.error.message)) || (note.error && !offerStorageMissing(note.error.message))) {
    console.error("[offers] payment history could not be saved");
  }
  return true;
}

async function reopenPaidOffer(offerId: string) {
  const db = supabaseAdmin();
  await db.from("offers").update({ status: "accepted", turn: "none", updated_at: new Date().toISOString() }).eq("id", offerId).eq("status", "paid");
}

async function settleTakenStock(productId: string, quantity: number, exceptOfferId?: string) {
  if (exceptOfferId) {
    const marked = await markOfferPaid(exceptOfferId);
    if (!marked) {
      await restoreStockOnly(productId, quantity);
      return false;
    }
  }
  const linked = await moveLinkedCopies(productId, "sale", quantity);
  if (linked === "kept") return true;
  await restoreStockOnly(productId, quantity);
  if (exceptOfferId) await reopenPaidOffer(exceptOfferId);
  return false;
}

async function takeStock(productId: string, quantity: number, exceptOfferId?: string, exceptSession?: string) {
  const db = supabaseAdmin();
  const locked = await db.rpc("take_listing_stock", {
    p_listing: productId,
    p_qty: quantity,
    p_except_offer: exceptOfferId ?? null,
    p_except_session: exceptSession ?? null
  });
  if (!locked.error) return locked.data === true ? settleTakenStock(productId, quantity, exceptOfferId) : false;
  if (/p_except_session|could not find the function/i.test(locked.error.message)) {
    const retry = await db.rpc("take_listing_stock", {
      p_listing: productId,
      p_qty: quantity,
      p_except_offer: exceptOfferId ?? null
    });
    if (!retry.error) return retry.data === true ? settleTakenStock(productId, quantity, exceptOfferId) : false;
    if (!offerStorageMissing(retry.error.message)) throw new Error(retry.error.message);
  } else if (!offerStorageMissing(locked.error.message)) {
    throw new Error(locked.error.message);
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: product, error } = await db.from("products").select("stock").eq("id", productId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!product || product.stock < quantity) return false;
    const { data: taken, error: updateError } = await db.from("products").update({ stock: product.stock - quantity }).eq("id", productId).eq("stock", product.stock).select("id").maybeSingle();
    if (updateError) throw new Error(updateError.message);
    if (!taken) continue;
    return settleTakenStock(productId, quantity, exceptOfferId);
  }
  return false;
}

async function restoreStock(productId: string, quantity: number) {
  const db = supabaseAdmin();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: product, error } = await db.from("products").select("stock").eq("id", productId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!product) return;
    const { data: restored, error: updateError } = await db.from("products").update({ stock: product.stock + quantity }).eq("id", productId).eq("stock", product.stock).select("id").maybeSingle();
    if (updateError) throw new Error(updateError.message);
    if (!restored) continue;
    const linked = await moveLinkedCopies(productId, "restore", quantity);
    if (linked === "kept") return;
    await restoreStockOnly(productId, -quantity);
  }
}

async function restoreStockOnly(productId: string, quantity: number) {
  const db = supabaseAdmin();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: product, error } = await db.from("products").select("stock").eq("id", productId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!product) return;
    const { data: restored, error: updateError } = await db.from("products").update({ stock: product.stock + quantity }).eq("id", productId).eq("stock", product.stock).select("id").maybeSingle();
    if (updateError) throw new Error(updateError.message);
    if (restored) return;
  }
}

async function moveLinkedCopies(productId: string, direction: "sale" | "restore", count: number) {
  const db = supabaseAdmin();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const row = await db.from("collection_items").select("id,quantity,linked_quantity,linked_out").eq("listing_id", productId).maybeSingle();
    if (row.error) {
      if (/collection_items|linked_out|relation/.test(row.error.message)) return "kept" as const;
      throw new Error(row.error.message);
    }
    if (!row.data) return "kept" as const;
    const listing = await db.from("products").select("stock").eq("id", productId).maybeSingle();
    const stock = listing.data?.stock ?? 0;
    const held = row.data.linked_out ?? 0;
    const next = direction === "sale"
      ? linkedAfterSale(row.data.quantity, row.data.linked_quantity, count)
      : linkedAfterRestore(row.data.quantity, row.data.linked_quantity, Math.min(count, held), stock);
    const released = direction === "sale" ? held + ("moved" in next ? next.moved : 0) : Math.max(0, held - ("released" in next ? next.released : 0));
    const saved = await db.from("collection_items").update({
      quantity: next.quantity,
      linked_quantity: next.linked,
      linked_out: released,
      updated_at: new Date().toISOString()
    }).eq("id", row.data.id).eq("quantity", row.data.quantity).eq("linked_quantity", row.data.linked_quantity).select("id").maybeSingle();
    if (saved.error) {
      if (/collection_items|linked_out|relation/.test(saved.error.message)) return "kept" as const;
      throw new Error(saved.error.message);
    }
    if (saved.data) return "kept" as const;
  }
  return "failed" as const;
}

async function takeOrderStock(orderId: string, sessionId?: string) {
  const db = supabaseAdmin();
  const { data: items, error } = await db.from("order_items").select("product_id,quantity,seller_id").eq("order_id", orderId);
  if (error) throw new Error(error.message);
  const groups = new Map<string, { productId: string; quantity: number }[]>();
  for (const item of items ?? []) {
    if (!item.product_id) continue;
    const key = sellerKey(item.seller_id);
    const lines = groups.get(key) ?? [];
    lines.push({ productId: item.product_id, quantity: item.quantity });
    groups.set(key, lines);
  }
  for (const [key, lines] of groups) {
    const combined = new Map<string, number>();
    for (const line of lines) combined.set(line.productId, (combined.get(line.productId) ?? 0) + line.quantity);
    const taken: { productId: string; quantity: number }[] = [];
    let short = false;
    const reservedOffer = await acceptedOfferForOrder(orderId);
    for (const [productId, quantity] of combined) {
      const line = { productId, quantity };
      const exceptOfferId = reservedOffer && reservedOffer.listingId === line.productId ? reservedOffer.offerId : undefined;
      const ok = await takeStock(line.productId, line.quantity, exceptOfferId, sessionId);
      if (!ok) {
        short = true;
        break;
      }
      taken.push(line);
    }
    if (!short) continue;
    for (const line of taken) await restoreStock(line.productId, line.quantity);
    const { data: shipment, error: holdError } = await db.from("shipments").update({
      hold_kind: "oversold",
      hold_reason: "This card sold out before the payment finished.",
      hold_at: new Date().toISOString(),
      payout_error: holdMessage("oversold")
    }).eq("order_id", orderId).eq("seller_key", key).is("hold_at", null).is("transfer_id", null).is("released_at", null).select("id").maybeSingle();
    if (holdError) throw new Error(holdError.message);
    if (shipment) await refundOversoldParcel(shipment.id);
  }
}

async function refundOversoldParcel(shipmentId: string) {
  await refundHeldParcel(shipmentId, async () => {});
}

async function refundOversoldParcels() {
  const db = supabaseAdmin();
  const { data, error } = await db.from("shipments").select("id").eq("hold_kind", "oversold").is("refunded_at", null);
  if (error) {
    if (/hold_kind|refunded_at/.test(error.message)) return;
    throw new Error(error.message);
  }
  for (const shipment of data ?? []) await refundOversoldParcel(shipment.id);
}

function splitPence(total: number, weights: number[]) {
  const sum = weights.reduce((totalWeight, weight) => totalWeight + weight, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (total * weight) / sum);
  const shares = exact.map((value) => Math.floor(value));
  let left = total - shares.reduce((totalShare, share) => totalShare + share, 0);
  const remainders = exact.map((value, index) => ({ index, fraction: value - Math.floor(value) }));
  remainders.sort((leftShare, rightShare) => rightShare.fraction - leftShare.fraction);
  for (const remainder of remainders) {
    if (left <= 0) break;
    shares[remainder.index] += 1;
    left -= 1;
  }
  return shares;
}

async function applyStripeFee(orderId: string) {
  const db = supabaseAdmin();
  const { data: order, error } = await db.from("orders").select("id,charge_id,stripe_fee_pence,total_pence").eq("id", orderId).maybeSingle();
  if (error) {
    if (/stripe_fee_pence/.test(error.message)) return;
    throw new Error(error.message);
  }
  if (!order?.charge_id) return;

  let fee = order.stripe_fee_pence;
  if (fee == null) {
    let balance: string | { fee: number } | null = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const charge = await stripeClient().charges.retrieve(order.charge_id, { expand: ["balance_transaction"] });
      balance = charge.balance_transaction;
      if (balance && typeof balance !== "string") break;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    if (!balance || typeof balance === "string") return;
    fee = balance.fee;
    const { data: saved } = await db.from("orders").update({ stripe_fee_pence: fee }).eq("id", order.id).is("stripe_fee_pence", null).select("stripe_fee_pence").maybeSingle();
    if (!saved) {
      const { data: existing } = await db.from("orders").select("stripe_fee_pence").eq("id", order.id).maybeSingle();
      fee = existing?.stripe_fee_pence ?? fee;
    }
  }
  if (fee == null) return;

  const { data: shipments, error: shipmentError } = await db.from("shipments").select("id,proceeds_pence,commission_pence,stripe_fee_pence").eq("order_id", order.id);
  if (shipmentError) {
    if (/stripe_fee_pence/.test(shipmentError.message)) return;
    throw new Error(shipmentError.message);
  }
  const pending = (shipments ?? []).filter((shipment) => shipment.stripe_fee_pence == null);
  if (!pending.length) return;

  const weights = (shipments ?? []).map((shipment) => shipment.proceeds_pence + shipment.commission_pence);
  const shares = splitPence(fee, weights);
  for (const [index, shipment] of (shipments ?? []).entries()) {
    if (shipment.stripe_fee_pence != null) continue;
    const share = Math.min(shares[index] ?? 0, shipment.proceeds_pence);
    await db.from("shipments").update({
      stripe_fee_pence: share,
      proceeds_pence: shipment.proceeds_pence - share
    }).eq("id", shipment.id).is("stripe_fee_pence", null);
  }
}
