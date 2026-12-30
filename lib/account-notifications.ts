import { supabaseAdmin } from "@/lib/supabase";
import { notificationEventKey } from "@/lib/round2-status";
import { deliverMockEmail } from "@/lib/mock-mail";

const CATEGORIES: Record<string, string> = {
  order_paid: "orders",
  dispatch: "orders",
  tracking: "orders",
  delivered: "orders",
  received: "orders",
  refund_requested: "refunds",
  refund_completed: "refunds",
  refund_failed: "refunds",
  dispute_opened: "disputes",
  seller_response: "disputes",
  admin_decision: "disputes",
  payout_status: "payouts",
  low_stock: "stock",
  wishlist: "collection",
  saved_search: "collection",
  restock: "collection",
  support_message: "support"
};

const HREFS: Record<string, string> = {
  order_paid: "/account/orders",
  dispatch: "/account/orders",
  tracking: "/account/orders",
  delivered: "/account/orders",
  received: "/account/orders",
  refund_requested: "/account/cases",
  refund_completed: "/account/orders",
  refund_failed: "/account/cases",
  dispute_opened: "/account/cases",
  seller_response: "/account/cases",
  admin_decision: "/account/cases",
  payout_status: "/account/orders",
  low_stock: "/account/inventory",
  wishlist: "/account/collection?tab=Wishlist",
  saved_search: "/account/collection?tab=Alerts",
  restock: "/account/collection?tab=Alerts",
  support_message: "/account/messages"
};

const OPTIONAL = new Set(["stock", "collection", "support"]);
const MANDATORY = new Set(["orders", "refunds", "disputes", "payouts"]);

export type AccountNotice = {
  id: string;
  source: "account" | "trust" | "collection";
  kind: string;
  category: string;
  title: string;
  body: string;
  href: string;
  read_at: string | null;
  created_at: string;
};

function missing(message: string) {
  return /account_notifications|account_notification_prefs|trust_notifications|collection_alerts|schema cache|does not exist/i.test(message);
}

export async function notifyOrderParties(input: {
  orderId: string;
  shipmentId?: string | null;
  kind: string;
  title: string;
  body: string;
  buyer?: boolean;
  seller?: boolean;
}) {
  const db = supabaseAdmin();
  const order = await db.from("orders").select("id,buyer_id").eq("id", input.orderId).maybeSingle();
  if (!order.data?.buyer_id) return;
  const refId = input.shipmentId || input.orderId;
  if (input.buyer !== false) {
    await recordAccountNotice({
      ownerId: order.data.buyer_id,
      kind: input.kind,
      title: input.title,
      body: input.body,
      refId,
      audience: "buyer"
    });
  }
  if (input.seller) {
    const shipments = input.shipmentId
      ? await db.from("shipments").select("seller_id").eq("id", input.shipmentId)
      : await db.from("shipments").select("seller_id").eq("order_id", input.orderId);
    const sellerIds = [...new Set((shipments.data ?? []).map((row) => row.seller_id).filter((id): id is string => Boolean(id)))];
    for (const sellerId of sellerIds) {
      await recordAccountNotice({
        ownerId: sellerId,
        kind: input.kind,
        title: input.title,
        body: input.body,
        refId,
        audience: "seller"
      });
    }
  }
}

export async function recordAccountNotice(input: { ownerId: string; kind: string; title: string; body: string; refId: string; audience: string }) {
  const category = CATEGORIES[input.kind];
  if (!category) throw new Error("Unknown notification.");
  const href = HREFS[input.kind] ?? "/account";
  const eventKey = notificationEventKey(input.kind, input.refId, input.audience);
  const db = supabaseAdmin();
  const inserted = await db.from("account_notifications").insert({
    owner_id: input.ownerId,
    kind: input.kind,
    category,
    title: input.title.slice(0, 120),
    body: input.body.slice(0, 500),
    href,
    event_key: eventKey
  }).select("id").maybeSingle();
  if (inserted.error && inserted.error.code !== "23505") {
    if (missing(inserted.error.message)) return { stored: false, duplicate: false };
    throw new Error(inserted.error.message);
  }
  if (process.env.GM_EMAIL_DELIVERY === "mock") {
    deliverMockEmail("local-mock", input.title, input.body, href);
  }
  return { stored: Boolean(inserted.data), duplicate: inserted.error?.code === "23505" };
}

async function mutedCategories(ownerId: string) {
  const loaded = await supabaseAdmin().from("account_notification_prefs").select("muted_categories").eq("owner_id", ownerId).maybeSingle();
  if (loaded.error && missing(loaded.error.message)) return [] as string[];
  if (loaded.error) throw new Error(loaded.error.message);
  return ((loaded.data?.muted_categories ?? []) as string[]).filter((category) => OPTIONAL.has(category));
}

export async function saveNoticePreferences(ownerId: string, muted: string[]) {
  const mutedCategories = [...new Set(muted.filter((category) => OPTIONAL.has(category)))];
  const saved = await supabaseAdmin().from("account_notification_prefs").upsert({
    owner_id: ownerId,
    muted_categories: mutedCategories,
    updated_at: new Date().toISOString()
  });
  if (saved.error && missing(saved.error.message)) return mutedCategories;
  if (saved.error) throw new Error(saved.error.message);
  return mutedCategories;
}

export async function loadNoticePreferences(ownerId: string) {
  return { muted: await mutedCategories(ownerId), optional: [...OPTIONAL], mandatory: [...MANDATORY] };
}

function trustCategory(kind: string) {
  if (kind === "low_stock") return "stock";
  if (kind === "message") return "support";
  return "support";
}

function collectionCategory(kind: string) {
  if (kind === "wishlist_available" || kind === "target_price" || kind === "missing_available") return "collection";
  if (kind === "search_match") return "collection";
  if (kind === "back_in_stock") return "collection";
  return "collection";
}

function collectionHref(kind: string) {
  if (kind === "wishlist_available" || kind === "target_price" || kind === "missing_available") return "/account/collection?tab=Wishlist";
  return "/account/collection?tab=Alerts";
}

export async function loadAccountNotices(ownerId: string, category = "") {
  const db = supabaseAdmin();
  const muted = await mutedCategories(ownerId);
  const account = await db.from("account_notifications").select("id,kind,category,title,body,href,read_at,created_at").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(100);
  if (account.error && !missing(account.error.message)) throw new Error(account.error.message);
  const trust = await db.from("trust_notifications").select("id,kind,title,body,read_at,created_at").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(40);
  if (trust.error && !missing(trust.error.message)) throw new Error(trust.error.message);
  const collection = await db.from("collection_alerts").select("id,kind,title,body,read_at,created_at").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(50);
  if (collection.error && !missing(collection.error.message)) throw new Error(collection.error.message);

  const notices: AccountNotice[] = [
    ...((account.error ? [] : account.data ?? []).map((row) => ({ ...row, source: "account" as const }))),
    ...((trust.error ? [] : trust.data ?? []).map((row) => ({
      id: row.id,
      source: "trust" as const,
      kind: row.kind,
      category: trustCategory(row.kind),
      title: row.title,
      body: row.body,
      href: row.kind === "low_stock" ? "/account/inventory" : "/account/messages",
      read_at: row.read_at,
      created_at: row.created_at
    }))),
    ...((collection.error ? [] : collection.data ?? []).map((row) => ({
      id: row.id,
      source: "collection" as const,
      kind: row.kind,
      category: collectionCategory(row.kind),
      title: row.title,
      body: row.body,
      href: collectionHref(row.kind),
      read_at: row.read_at,
      created_at: row.created_at
    })))
  ].sort((left, right) => right.created_at.localeCompare(left.created_at));

  const visible = notices.filter((row) => {
    if (category && row.category !== category) return false;
    if (MANDATORY.has(row.category)) return true;
    return !muted.includes(row.category);
  });
  return { notices: visible, unread: visible.filter((row) => !row.read_at).length, muted };
}

export async function markNoticeRead(ownerId: string, id: string) {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const account = await db.from("account_notifications").update({ read_at: now }).eq("id", id).eq("owner_id", ownerId).is("read_at", null).select("id").maybeSingle();
  if (account.data) return true;
  const trust = await db.from("trust_notifications").update({ read_at: now }).eq("id", id).eq("owner_id", ownerId).is("read_at", null).select("id").maybeSingle();
  if (trust.data) return true;
  const collection = await db.from("collection_alerts").update({ read_at: now }).eq("id", id).eq("owner_id", ownerId).is("read_at", null).select("id").maybeSingle();
  if (collection.error && !missing(collection.error.message)) throw new Error(collection.error.message);
  return Boolean(collection.data);
}

export async function markAllNoticesRead(ownerId: string) {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const account = await db.from("account_notifications").update({ read_at: now }).eq("owner_id", ownerId).is("read_at", null).select("id");
  if (account.error && !missing(account.error.message)) throw new Error(account.error.message);
  const trust = await db.from("trust_notifications").update({ read_at: now }).eq("owner_id", ownerId).is("read_at", null).select("id");
  if (trust.error && !missing(trust.error.message)) throw new Error(trust.error.message);
  const collection = await db.from("collection_alerts").update({ read_at: now }).eq("owner_id", ownerId).is("read_at", null).select("id");
  if (collection.error && !missing(collection.error.message)) throw new Error(collection.error.message);
  return (account.data ?? []).length + (trust.data ?? []).length + (collection.data ?? []).length;
}
