import { supabaseAdmin } from "@/lib/supabase";
import {
  cleanMessage,
  cleanNote,
  moderationNote,
  paidCardSaleCount,
  paidSaleParcels,
  publicName,
  reportReason,
  RESPONSE_LIMIT,
  REVIEW_BODY_LIMIT,
  REVIEW_NOTE_LIMIT,
  reviewDecision,
  reviewError,
  reviewStars,
  sendDecision,
  sendError,
  trustStorageMissing,
  unreadCount
} from "@/lib/trust";
import { loadSellerClassification } from "@/lib/seller-classification-store";

type Db = ReturnType<typeof supabaseAdmin>;

function orderOf<T>(value: T | T[] | null) {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

async function eitherBlocked(db: Db, left: string, right: string) {
  const rows = await db.from("user_blocks").select("blocker_id").or(`and(blocker_id.eq.${left},blocked_id.eq.${right}),and(blocker_id.eq.${right},blocked_id.eq.${left})`).limit(1);
  if (rows.error) throw new Error(rows.error.message);
  return (rows.data ?? []).length > 0;
}

async function restriction(db: Db, userId: string) {
  const row = await db.from("user_restrictions").select("restricted_until").eq("user_id", userId).maybeSingle();
  if (row.error) {
    if (trustStorageMissing(row.error.message)) return false;
    throw new Error(row.error.message);
  }
  if (!row.data) return false;
  return new Date(row.data.restricted_until).getTime() > Date.now();
}

async function notify(db: Db, ownerId: string, kind: string, title: string, body: string, refId: string | null) {
  const saved = await db.from("trust_notifications").insert({ owner_id: ownerId, kind, title, body, ref_id: refId });
  if (saved.error && !trustStorageMissing(saved.error.message)) throw new Error(saved.error.message);
}

export async function loadInbox(userId: string) {
  const db = supabaseAdmin();
  const rows = await db.from("conversations").select("id,buyer_id,seller_id,listing_id,order_id,subject,buyer_name,seller_name,updated_at,buyer_archived_at,seller_archived_at,buyer_read_at,seller_read_at").or(`buyer_id.eq.${userId},seller_id.eq.${userId}`).order("updated_at", { ascending: false }).limit(100);
  if (rows.error) throw new Error(rows.error.message);
  const ids = (rows.data ?? []).map((row) => row.id);
  const messages = ids.length
    ? await db.from("messages").select("conversation_id,sender_id,created_at,hidden_at").in("conversation_id", ids).is("hidden_at", null)
    : { data: [], error: null };
  if (messages.error) throw new Error(messages.error.message);
  const byConversation = new Map<string, { senderId: string; createdAt: string }[]>();
  for (const message of messages.data ?? []) {
    const list = byConversation.get(message.conversation_id) ?? [];
    list.push({ senderId: message.sender_id, createdAt: message.created_at });
    byConversation.set(message.conversation_id, list);
  }
  const notes = await db.from("trust_notifications").select("id,kind,title,body,created_at,read_at").eq("owner_id", userId).order("created_at", { ascending: false }).limit(40);
  if (notes.error && !trustStorageMissing(notes.error.message)) throw new Error(notes.error.message);
  const conversations = (rows.data ?? []).map((row) => {
    const sellerSide = row.seller_id === userId;
    const readAt = sellerSide ? row.seller_read_at : row.buyer_read_at;
    const archivedAt = sellerSide ? row.seller_archived_at : row.buyer_archived_at;
    return {
      id: row.id,
      subject: row.subject,
      otherName: sellerSide ? row.buyer_name : row.seller_name,
      updatedAt: row.updated_at,
      archived: Boolean(archivedAt),
      unread: unreadCount(byConversation.get(row.id) ?? [], userId, readAt)
    };
  });
  return {
    conversations,
    unread: conversations.reduce((sum, row) => sum + (row.archived ? 0 : row.unread), 0),
    notifications: (notes.data ?? []).map((row) => ({ id: row.id, kind: row.kind, title: row.title, body: row.body, createdAt: row.created_at, readAt: row.read_at }))
  };
}

export async function openListingConversation(userId: string, listingId: string, name: string) {
  const db = supabaseAdmin();
  const product = await db.from("products").select("id,seller_id,name,active").eq("id", listingId).maybeSingle();
  if (product.error) throw new Error(product.error.message);
  if (!product.data || product.data.active === false) return { error: "That listing is not available." };
  const sellerId = product.data.seller_id as string | null;
  if (!sellerId) return { error: "This listing has no seller to message." };
  if (sellerId === userId) return { error: "You cannot message yourself about your own listing." };
  if (await restriction(db, userId)) return { error: sendError("restricted") };
  if (await eitherBlocked(db, userId, sellerId)) return { error: sendError("blocked") };
  const existing = await db.from("conversations").select("id").eq("buyer_id", userId).eq("seller_id", sellerId).eq("listing_id", listingId).is("order_id", null).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return { id: existing.data.id as string };
  const seller = await db.from("seller_profiles").select("display_name").eq("seller_id", sellerId).maybeSingle();
  const inserted = await db.from("conversations").insert({
    buyer_id: userId,
    seller_id: sellerId,
    listing_id: listingId,
    subject: String(product.data.name ?? "Listing").slice(0, 120),
    buyer_name: publicName(name),
    seller_name: publicName(seller.data?.display_name || "Seller")
  }).select("id").maybeSingle();
  if (inserted.error?.code === "23505") {
    const again = await db.from("conversations").select("id").eq("buyer_id", userId).eq("seller_id", sellerId).eq("listing_id", listingId).is("order_id", null).maybeSingle();
    if (again.data) return { id: again.data.id as string };
  }
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message || "The conversation could not be opened.");
  return { id: inserted.data.id as string };
}

export async function openSellerConversation(userId: string, slug: string, name: string) {
  const db = supabaseAdmin();
  const profile = await db.from("seller_profiles").select("seller_id,display_name,slug").eq("slug", slug).maybeSingle();
  if (profile.error) throw new Error(profile.error.message);
  if (!profile.data) return { error: "That seller could not be found." };
  const sellerId = profile.data.seller_id as string;
  if (sellerId === userId) return { error: "You cannot message yourself." };
  if (await restriction(db, userId)) return { error: sendError("restricted") };
  if (await eitherBlocked(db, userId, sellerId)) return { error: sendError("blocked") };
  const existing = await db.from("conversations").select("id").eq("buyer_id", userId).eq("seller_id", sellerId).is("listing_id", null).is("order_id", null).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return { id: existing.data.id as string };
  const inserted = await db.from("conversations").insert({
    buyer_id: userId,
    seller_id: sellerId,
    subject: publicName(profile.data.display_name || "Seller").slice(0, 120),
    buyer_name: publicName(name),
    seller_name: publicName(profile.data.display_name || "Seller")
  }).select("id").maybeSingle();
  if (inserted.error?.code === "23505") {
    const again = await db.from("conversations").select("id").eq("buyer_id", userId).eq("seller_id", sellerId).is("listing_id", null).is("order_id", null).maybeSingle();
    if (again.data) return { id: again.data.id as string };
  }
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message || "The conversation could not be opened.");
  return { id: inserted.data.id as string };
}

export async function openShipmentConversation(userId: string, shipmentId: string, name: string) {
  const db = supabaseAdmin();
  const shipment = await db.from("shipments").select("id,order_id,seller_id,orders!inner(buyer_id,status)").eq("id", shipmentId).maybeSingle();
  if (shipment.error) throw new Error(shipment.error.message);
  if (!shipment.data) return { error: "That order could not be found." };
  const order = orderOf(shipment.data.orders as { buyer_id?: string; status?: string } | { buyer_id?: string; status?: string }[] | null);
  const buyerId = order?.buyer_id ?? "";
  const sellerId = shipment.data.seller_id as string | null;
  if (!sellerId || !buyerId) return { error: "That order has no seller to message." };
  if (userId !== buyerId && userId !== sellerId) return { error: "That order is not yours." };
  if (buyerId === sellerId) return { error: "You cannot message yourself about your own listing." };
  if (await restriction(db, userId)) return { error: sendError("restricted") };
  if (await eitherBlocked(db, buyerId, sellerId)) return { error: sendError("blocked") };
  const existing = await db.from("conversations").select("id").eq("order_id", shipment.data.order_id).eq("seller_id", sellerId).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return { id: existing.data.id as string };
  const names = await db.from("seller_profiles").select("display_name").eq("seller_id", sellerId).maybeSingle();
  const inserted = await db.from("conversations").insert({
    buyer_id: buyerId,
    seller_id: sellerId,
    order_id: shipment.data.order_id,
    subject: "Order message",
    buyer_name: userId === buyerId ? publicName(name) : "Buyer",
    seller_name: publicName(names.data?.display_name || (userId === sellerId ? name : "Seller"))
  }).select("id").maybeSingle();
  if (inserted.error?.code === "23505") {
    const again = await db.from("conversations").select("id").eq("order_id", shipment.data.order_id).eq("seller_id", sellerId).maybeSingle();
    if (again.data) return { id: again.data.id as string };
  }
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message || "The conversation could not be opened.");
  return { id: inserted.data.id as string };
}

async function conversationFor(db: Db, conversationId: string, userId: string) {
  const row = await db.from("conversations").select("id,buyer_id,seller_id,subject,buyer_name,seller_name,buyer_archived_at,seller_archived_at,buyer_read_at,seller_read_at,updated_at").eq("id", conversationId).maybeSingle();
  if (row.error) throw new Error(row.error.message);
  if (!row.data) return null;
  if (row.data.buyer_id !== userId && row.data.seller_id !== userId) return null;
  return row.data;
}

export async function loadConversation(userId: string, conversationId: string) {
  const db = supabaseAdmin();
  const row = await conversationFor(db, conversationId, userId);
  if (!row) return null;
  const messages = await db.from("messages").select("id,sender_id,body,created_at,hidden_at").eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(200);
  if (messages.error) throw new Error(messages.error.message);
  const sellerSide = row.seller_id === userId;
  await db.from("conversations").update(sellerSide ? { seller_read_at: new Date().toISOString() } : { buyer_read_at: new Date().toISOString() }).eq("id", conversationId);
  return {
    id: row.id,
    subject: row.subject,
    otherName: sellerSide ? row.buyer_name : row.seller_name,
    messages: (messages.data ?? []).map((message) => ({
      id: message.id,
      mine: message.sender_id === userId,
      body: message.hidden_at ? "This message was hidden by a moderator." : message.body,
      createdAt: message.created_at,
      hidden: Boolean(message.hidden_at)
    }))
  };
}

export async function sendMessage(userId: string, conversationId: string, raw: string, name: string) {
  const db = supabaseAdmin();
  const row = await conversationFor(db, conversationId, userId);
  if (!row) return { error: sendError("forbidden") };
  const otherId = row.buyer_id === userId ? row.seller_id : row.buyer_id;
  const cleaned = cleanMessage(raw);
  const decision = sendDecision({
    participant: true,
    blocked: await eitherBlocked(db, userId, otherId),
    restricted: await restriction(db, userId),
    body: cleaned.text
  });
  if (decision !== "ok") return { error: sendError(decision) };
  const saved = await db.from("messages").insert({ conversation_id: conversationId, sender_id: userId, body: cleaned.text }).select("id,created_at").single();
  if (saved.error) throw new Error(saved.error.message);
  const stamp = new Date().toISOString();
  const sellerSide = row.seller_id === userId;
  await db.from("conversations").update({
    updated_at: stamp,
    ...(sellerSide ? { seller_read_at: stamp, buyer_archived_at: null, seller_name: publicName(name) } : { buyer_read_at: stamp, seller_archived_at: null, buyer_name: publicName(name) })
  }).eq("id", conversationId);
  await notify(db, otherId, "message", "New message", `${publicName(name)} sent a message about ${row.subject || "a listing"}.`, conversationId);
  return { id: saved.data.id as string, redacted: cleaned.redacted };
}

export async function archiveConversation(userId: string, conversationId: string) {
  const db = supabaseAdmin();
  const row = await conversationFor(db, conversationId, userId);
  if (!row) return { error: sendError("forbidden") };
  const stamp = new Date().toISOString();
  const saved = await db.from("conversations").update(row.seller_id === userId ? { seller_archived_at: stamp } : { buyer_archived_at: stamp }).eq("id", conversationId);
  if (saved.error) throw new Error(saved.error.message);
  return { ok: true };
}

export async function blockUser(userId: string, conversationId: string) {
  const db = supabaseAdmin();
  const row = await conversationFor(db, conversationId, userId);
  if (!row) return { error: sendError("forbidden") };
  const otherId = row.buyer_id === userId ? row.seller_id : row.buyer_id;
  const saved = await db.from("user_blocks").upsert({ blocker_id: userId, blocked_id: otherId }, { onConflict: "blocker_id,blocked_id" });
  if (saved.error) throw new Error(saved.error.message);
  return { ok: true };
}

export async function reportMessage(userId: string, messageId: string, reasonRaw: unknown, noteRaw: string) {
  const db = supabaseAdmin();
  const reason = reportReason(reasonRaw);
  if (!reason) return { error: "Choose a reason for the report." };
  const message = await db.from("messages").select("id,conversation_id,sender_id,hidden_at").eq("id", messageId).maybeSingle();
  if (message.error) throw new Error(message.error.message);
  if (!message.data || message.data.hidden_at) return { error: "That message is not available." };
  const row = await conversationFor(db, message.data.conversation_id, userId);
  if (!row) return { error: sendError("forbidden") };
  if (message.data.sender_id === userId) return { error: "You cannot report your own message." };
  const saved = await db.from("message_reports").insert({
    message_id: messageId,
    conversation_id: message.data.conversation_id,
    reporter_id: userId,
    reason,
    note: cleanNote(noteRaw, 500)
  });
  if (saved.error?.code === "23505") return { error: "You have already reported that message." };
  if (saved.error) throw new Error(saved.error.message);
  return { ok: true };
}

export async function loadReviews(userId: string) {
  const db = supabaseAdmin();
  const shipments = await db.from("shipments").select("id,order_id,seller_id,delivered_at,received_at,refunded_at,orders!inner(buyer_id,status)").eq("orders.buyer_id", userId).limit(100);
  if (shipments.error && /shipments|orders/.test(shipments.error.message)) return { eligible: [], written: [], received: [] };
  if (shipments.error) throw new Error(shipments.error.message);
  const written = await db.from("seller_reviews").select("id,order_id,seller_id,stars,body,seller_response,created_at,hidden_at").eq("buyer_id", userId).order("created_at", { ascending: false }).limit(50);
  if (written.error) throw new Error(written.error.message);
  const reviewed = new Set((written.data ?? []).map((row) => `${row.order_id}:${row.seller_id}`));
  const eligible = (shipments.data ?? []).flatMap((row) => {
    const order = orderOf(row.orders as { buyer_id?: string; status?: string } | { buyer_id?: string; status?: string }[] | null);
    const decision = reviewDecision({
      buyerId: userId,
      sellerId: row.seller_id,
      orderStatus: order?.status ?? "",
      deliveredAt: row.delivered_at,
      receivedAt: row.received_at,
      refundedAt: row.refunded_at,
      existing: reviewed.has(`${row.order_id}:${row.seller_id}`)
    });
    if (decision !== "ok") return [];
    const arrived = row.received_at || row.delivered_at;
    return [{
      shipmentId: row.id,
      orderId: row.order_id,
      sellerId: row.seller_id,
      arrivedAt: arrived,
      sellerName: "",
      label: ""
    }];
  });
  const sellerIds = [...new Set(eligible.map((row) => row.sellerId))];
  const names = new Map<string, string>();
  if (sellerIds.length) {
    const profiles = await db.from("seller_profiles").select("seller_id,display_name").in("seller_id", sellerIds);
    for (const row of profiles.data ?? []) {
      if (row.seller_id && row.display_name) names.set(row.seller_id, row.display_name);
    }
    const listings = await db.from("products").select("seller_id,seller_name").in("seller_id", sellerIds);
    for (const row of listings.data ?? []) {
      if (row.seller_id && row.seller_name && !names.has(row.seller_id)) names.set(row.seller_id, row.seller_name);
    }
  }
  for (const parcel of eligible) {
    const sellerName = names.get(parcel.sellerId) || "Seller";
    const arrived = parcel.arrivedAt ? new Date(parcel.arrivedAt).toLocaleDateString("en-GB") : "arrived";
    parcel.sellerName = sellerName;
    parcel.label = `${sellerName} · order ${parcel.orderId.slice(0, 8)} · ${arrived}`;
  }
  for (const parcel of eligible) {
    const prior = await db.from("trust_notifications").select("id").eq("owner_id", userId).eq("kind", "review").eq("ref_id", parcel.shipmentId).limit(1);
    if (!prior.error && (prior.data ?? []).length === 0) {
      await notify(db, userId, "review", "Review a completed order", "You can leave a verified review for a parcel that has arrived.", parcel.shipmentId);
    }
  }
  const received = await db.from("seller_reviews").select("id,stars,body,condition_text,packaging_text,delivery_text,communication_text,seller_response,buyer_name,created_at,hidden_at").eq("seller_id", userId).order("created_at", { ascending: false }).limit(50);
  if (received.error) throw new Error(received.error.message);
  return {
    eligible,
    written: written.data ?? [],
    received: received.data ?? []
  };
}

export async function submitReview(userId: string, shipmentId: string, raw: Record<string, unknown>, name: string) {
  const db = supabaseAdmin();
  if (await restriction(db, userId)) return { error: sendError("restricted") };
  const stars = reviewStars(raw.stars);
  if (!stars) return { error: "Choose a rating from 1 to 5." };
  const shipment = await db.from("shipments").select("id,order_id,seller_id,delivered_at,received_at,refunded_at,orders!inner(buyer_id,status)").eq("id", shipmentId).maybeSingle();
  if (shipment.error) throw new Error(shipment.error.message);
  if (!shipment.data) return { error: reviewError("missing") };
  const order = orderOf(shipment.data.orders as { buyer_id?: string; status?: string } | { buyer_id?: string; status?: string }[] | null);
  if (order?.buyer_id !== userId) return { error: reviewError("missing") };
  const existing = await db.from("seller_reviews").select("id").eq("order_id", shipment.data.order_id).eq("seller_id", shipment.data.seller_id).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  const decision = reviewDecision({
    buyerId: userId,
    sellerId: shipment.data.seller_id,
    orderStatus: order?.status ?? "",
    deliveredAt: shipment.data.delivered_at,
    receivedAt: shipment.data.received_at,
    refundedAt: shipment.data.refunded_at,
    existing: Boolean(existing.data)
  });
  if (decision !== "ok") return { error: reviewError(decision) };
  const saved = await db.from("seller_reviews").insert({
    order_id: shipment.data.order_id,
    shipment_id: shipmentId,
    buyer_id: userId,
    seller_id: shipment.data.seller_id,
    buyer_name: publicName(name),
    stars,
    condition_text: cleanNote(String(raw.condition ?? ""), REVIEW_NOTE_LIMIT),
    packaging_text: cleanNote(String(raw.packaging ?? ""), REVIEW_NOTE_LIMIT),
    delivery_text: cleanNote(String(raw.delivery ?? ""), REVIEW_NOTE_LIMIT),
    communication_text: cleanNote(String(raw.communication ?? ""), REVIEW_NOTE_LIMIT),
    body: cleanNote(String(raw.body ?? ""), REVIEW_BODY_LIMIT)
  }).select("id").maybeSingle();
  if (saved.error?.code === "23505") return { error: reviewError("duplicate") };
  if (saved.error || !saved.data) throw new Error(saved.error?.message || "The review could not be saved.");
  if (shipment.data.seller_id) await notify(db, shipment.data.seller_id, "review", "New verified review", "A buyer left a review on a completed order.", saved.data.id);
  return { id: saved.data.id as string };
}

export async function respondToReview(userId: string, reviewId: string, raw: string) {
  const db = supabaseAdmin();
  const text = cleanNote(raw, RESPONSE_LIMIT);
  if (!text) return { error: "Write a response first." };
  const review = await db.from("seller_reviews").select("id,seller_id,buyer_id,seller_response,hidden_at").eq("id", reviewId).maybeSingle();
  if (review.error) throw new Error(review.error.message);
  if (!review.data || review.data.seller_id !== userId) return { error: "That review is not yours to answer." };
  if (review.data.hidden_at) return { error: "That review is not on the public page." };
  if (review.data.seller_response) return { error: "You have already responded to this review." };
  const saved = await db.from("seller_reviews").update({ seller_response: text, seller_responded_at: new Date().toISOString() }).eq("id", reviewId).eq("seller_id", userId).eq("seller_response", "");
  if (saved.error) throw new Error(saved.error.message);
  await notify(db, review.data.buyer_id, "response", "The seller replied", "The seller posted a public reply to your review.", reviewId);
  return { ok: true };
}

export async function reportReview(userId: string, reviewId: string, reasonRaw: unknown, noteRaw: string) {
  const db = supabaseAdmin();
  const reason = reportReason(reasonRaw);
  if (!reason) return { error: "Choose a reason for the report." };
  const review = await db.from("seller_reviews").select("id,hidden_at").eq("id", reviewId).is("hidden_at", null).maybeSingle();
  if (review.error) throw new Error(review.error.message);
  if (!review.data) return { error: "That review is not available." };
  const saved = await db.from("review_reports").insert({ review_id: reviewId, reporter_id: userId, reason, note: cleanNote(noteRaw, 500) });
  if (saved.error?.code === "23505") return { error: "You have already reported that review." };
  if (saved.error) throw new Error(saved.error.message);
  return { ok: true };
}

export async function exportTrust(userId: string) {
  const db = supabaseAdmin();
  const conversations = await db.from("conversations").select("id,subject,buyer_name,seller_name,created_at,updated_at").or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);
  if (conversations.error) throw new Error(conversations.error.message);
  const ids = (conversations.data ?? []).map((row) => row.id);
  const messages = ids.length
    ? await db.from("messages").select("id,conversation_id,sender_id,body,created_at").in("conversation_id", ids).order("created_at", { ascending: true })
    : { data: [], error: null };
  if (messages.error) throw new Error(messages.error.message);
  const reviews = await db.from("seller_reviews").select("id,stars,body,seller_response,created_at").or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);
  if (reviews.error) throw new Error(reviews.error.message);
  return {
    conversations: conversations.data ?? [],
    messages: (messages.data ?? []).map((row) => ({ ...row, mine: row.sender_id === userId, sender_id: undefined })),
    reviews: reviews.data ?? []
  };
}

export async function markTrustRead(userId: string, notificationId: string) {
  const db = supabaseAdmin();
  const saved = await db.from("trust_notifications").update({ read_at: new Date().toISOString() }).eq("id", notificationId).eq("owner_id", userId).is("read_at", null);
  if (saved.error) throw new Error(saved.error.message);
}

export async function loadPublicReputation(sellerId: string) {
  const db = supabaseAdmin();
  const scores = await db.from("seller_reviews").select("stars").eq("seller_id", sellerId).is("hidden_at", null).limit(5000);
  if (scores.error) {
    if (trustStorageMissing(scores.error.message)) return null;
    throw new Error(scores.error.message);
  }
  const reviews = await db.from("seller_reviews").select("stars,buyer_name,body,condition_text,packaging_text,delivery_text,communication_text,seller_response,created_at").eq("seller_id", sellerId).is("hidden_at", null).order("created_at", { ascending: false }).limit(20);
  if (reviews.error) throw new Error(reviews.error.message);
  const profile = await db.from("seller_profiles").select("seller_business,created_at").eq("seller_id", sellerId).maybeSingle();
  const classification = await loadSellerClassification(sellerId);
  let memberSince: string | null = profile.data?.created_at ?? null;
  try {
    const account = await db.auth.admin.getUserById(sellerId);
    const created = account.data.user?.created_at;
    if (created) memberSince = created;
  } catch {
    memberSince = profile.data?.created_at ?? null;
  }
  const sales = await db.from("order_items").select("order_id, quantity, orders!inner(status)").eq("seller_id", sellerId).eq("orders.status", "paid");
  const refunded = await db.from("shipments").select("order_id").eq("seller_id", sellerId).not("refunded_at", "is", null);
  const refundedOrders = new Set((refunded.data ?? []).map((row) => row.order_id));
  const soldOrders = new Set((sales.data ?? []).filter((row) => row.order_id && !refundedOrders.has(row.order_id)).map((row) => row.order_id as string));
  const completedSales = sales.error ? 0 : paidCardSaleCount(sales.data ?? [], refundedOrders);
  const parcels = await db.from("shipments").select("order_id,shipped_at,refunded_at,orders!inner(status)").eq("seller_id", sellerId).eq("orders.status", "paid");
  const paid = parcels.error || sales.error ? [] : paidSaleParcels(parcels.data ?? [], soldOrders);
  return {
    business: classification.business,
    kind: classification.kind,
    memberSince,
    completedSales,
    paidParcels: parcels.error ? 0 : paid.length,
    dispatchedParcels: parcels.error ? 0 : paid.filter((row) => row.shipped_at).length,
    stars: (scores.data ?? []).map((row) => row.stars as number),
    reviews: (reviews.data ?? []).map((row) => ({
      buyerName: publicName(row.buyer_name || "Buyer"),
      stars: row.stars as number,
      body: row.body as string,
      condition: row.condition_text as string,
      packaging: row.packaging_text as string,
      delivery: row.delivery_text as string,
      communication: row.communication_text as string,
      response: row.seller_response as string,
      createdAt: row.created_at as string
    }))
  };
}

async function requireReportedConversation(db: Db, conversationId: string) {
  const report = await db.from("message_reports").select("id").eq("conversation_id", conversationId).limit(1);
  if (report.error) throw new Error(report.error.message);
  return (report.data ?? []).length > 0;
}

export async function loadModerationQueue() {
  const db = supabaseAdmin();
  const messages = await db.from("message_reports").select("id,message_id,conversation_id,reason,note,status,created_at").eq("status", "open").order("created_at", { ascending: false }).limit(100);
  if (messages.error) throw new Error(messages.error.message);
  const reviews = await db.from("review_reports").select("id,review_id,reason,note,status,created_at").eq("status", "open").order("created_at", { ascending: false }).limit(100);
  if (reviews.error) throw new Error(reviews.error.message);
  const restrictions = await db.from("user_restrictions").select("user_id,reason,restricted_until,created_at").gt("restricted_until", new Date().toISOString()).order("created_at", { ascending: false }).limit(100);
  if (restrictions.error) throw new Error(restrictions.error.message);
  const history = await db.from("moderation_actions").select("id,action,target_type,target_id,note,created_at").order("created_at", { ascending: false }).limit(50);
  if (history.error) throw new Error(history.error.message);
  return {
    messageReports: messages.data ?? [],
    reviewReports: reviews.data ?? [],
    restrictions: restrictions.data ?? [],
    history: history.data ?? []
  };
}

export async function loadReportedConversation(adminId: string, conversationId: string) {
  const db = supabaseAdmin();
  if (!(await requireReportedConversation(db, conversationId))) return null;
  const messages = await db.from("messages").select("id,sender_id,body,created_at,hidden_at").eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(200);
  if (messages.error) throw new Error(messages.error.message);
  await db.from("moderation_actions").insert({ admin_id: adminId, action: "view", target_type: "conversation", target_id: conversationId, note: "Opened a reported conversation." });
  return (messages.data ?? []).map((row) => ({
    id: row.id,
    body: row.hidden_at ? "Hidden" : row.body,
    createdAt: row.created_at,
    hidden: Boolean(row.hidden_at)
  }));
}

export async function moderate(adminId: string, action: string, targetId: string, noteRaw: string, days: number) {
  const db = supabaseAdmin();
  const note = moderationNote(noteRaw);
  if (!note) return { error: "Write a short reason before you save this decision." };
  if (action === "keep-message" || action === "hide-message") {
    const report = await db.from("message_reports").select("id,message_id,conversation_id").eq("id", targetId).maybeSingle();
    if (report.error) throw new Error(report.error.message);
    if (!report.data) return { error: "That report is not open." };
    if (action === "hide-message") {
      const message = await db.from("messages").select("sender_id").eq("id", report.data.message_id).maybeSingle();
      await db.from("messages").update({ hidden_at: new Date().toISOString() }).eq("id", report.data.message_id);
      await db.from("message_reports").update({ status: "hidden" }).eq("message_id", report.data.message_id);
      if (message.data?.sender_id) await notify(db, message.data.sender_id, "moderation", "A moderator hid a message", "A reported message was hidden. The conversation stays in your inbox.", report.data.message_id);
    } else {
      await db.from("message_reports").update({ status: "kept" }).eq("id", targetId);
    }
  } else if (action === "keep-review" || action === "hide-review") {
    const report = await db.from("review_reports").select("id,review_id").eq("id", targetId).maybeSingle();
    if (report.error) throw new Error(report.error.message);
    if (!report.data) return { error: "That report is not open." };
    if (action === "hide-review") {
      const review = await db.from("seller_reviews").select("buyer_id").eq("id", report.data.review_id).maybeSingle();
      await db.from("seller_reviews").update({ hidden_at: new Date().toISOString() }).eq("id", report.data.review_id);
      await db.from("review_reports").update({ status: "hidden" }).eq("review_id", report.data.review_id);
      if (review.data?.buyer_id) await notify(db, review.data.buyer_id, "moderation", "A moderator updated a review", "A reported review was hidden. The review row is kept.", report.data.review_id);
    } else {
      await db.from("review_reports").update({ status: "kept" }).eq("id", targetId);
    }
  } else if (action === "restrict") {
    const report = await db.from("message_reports").select("message_id,messages!inner(sender_id)").eq("id", targetId).maybeSingle();
    if (report.error) throw new Error(report.error.message);
    const sender = orderOf(report.data?.messages as { sender_id?: string } | { sender_id?: string }[] | null)?.sender_id;
    if (!sender) return { error: "That report has no sender to restrict." };
    const until = new Date(Date.now() + Math.min(365, Math.max(1, days)) * 86400000).toISOString();
    const saved = await db.from("user_restrictions").upsert({ user_id: sender, reason: note, restricted_until: until, created_by: adminId });
    if (saved.error) throw new Error(saved.error.message);
    await notify(db, sender, "moderation", "Messaging is restricted", "A moderator restricted new messages on this account.", null);
    await db.from("moderation_actions").insert({ admin_id: adminId, action, target_type: "user", target_id: sender, note });
    return { ok: true };
  } else if (action === "lift") {
    const saved = await db.from("user_restrictions").delete().eq("user_id", targetId);
    if (saved.error) throw new Error(saved.error.message);
    await notify(db, targetId, "moderation", "A messaging restriction was lifted", "You can send messages again.", null);
  } else {
    return { error: "That moderation action is not available." };
  }
  const logged = await db.from("moderation_actions").insert({ admin_id: adminId, action, target_type: action.includes("review") ? "review" : action === "lift" ? "user" : "message", target_id: targetId, note });
  if (logged.error) throw new Error(logged.error.message);
  return { ok: true };
}
