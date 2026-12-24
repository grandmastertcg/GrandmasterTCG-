import { NextRequest } from "next/server";
import {
  assembleSupportRecord,
  classifyLookup,
  prepareSensitiveAction,
  publicMatch,
  stripeSupportView,
  supportAuditDetail,
  type StripeSupportView,
  type SupportAction
} from "@/lib/support-centre";
import { enforceRateLimit } from "@/lib/rate-limit";
import { stripeAuthHeaders, stripeClient } from "@/lib/stripe";
import { STRIPE_V2_VERSION } from "@/lib/connect-account";
import { supabaseAdmin } from "@/lib/supabase";
import { loadSellerClassification } from "@/lib/seller-classification-store";
import { supportSellerType } from "@/lib/seller-classification";

const HISTORY_LIMIT = 1000;
const LIST_LIMIT = 20;

export function supportStorageMissing(message: string) {
  return /seller_account_controls|seller_support_notes|seller_support_audit|support_lookup/i.test(message)
    && /does not exist|schema cache|could not find|relation|function/i.test(message);
}

type AccountRow = {
  user_id: string;
  email: string | null;
  created_at: string | null;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  display_name: string | null;
};

function emptyStripe(unread: string): StripeSupportView | {
  linked: false;
  account: string;
  payoutsEnabled: false;
  detailsSubmitted: false;
  transfers: "unreported";
  due: string[];
  disabledReason: string;
  unread: string;
} {
  return {
    linked: false,
    account: "Not linked",
    payoutsEnabled: false,
    detailsSubmitted: false,
    transfers: "unreported",
    due: [],
    disabledReason: "",
    unread
  };
}

async function lookup(kind: "email" | "id" | "username", value: string) {
  const result = await supabaseAdmin().rpc("support_lookup", { kind, value });
  if (result.error) {
    if (supportStorageMissing(result.error.message)) return { missing: true as const, rows: [] as AccountRow[] };
    throw new Error("The account search could not be completed.");
  }
  return { missing: false as const, rows: (result.data ?? []) as AccountRow[] };
}

async function profileIds(value: string) {
  const db = supabaseAdmin();
  const byName = await db.from("seller_profiles").select("seller_id,display_name").ilike("display_name", value).limit(8);
  const bySlug = await db.from("seller_profiles").select("seller_id,display_name").ilike("slug", value).limit(8);
  if (byName.error && /seller_profiles|schema cache/i.test(byName.error.message)) return [];
  if (bySlug.error && /seller_profiles|schema cache/i.test(bySlug.error.message)) return [];
  return [...(byName.data ?? []), ...(bySlug.data ?? [])];
}

export async function searchSupportAccounts(adminId: string, raw: string) {
  const query = classifyLookup(raw);
  if ("error" in query) return { error: query.error, status: 400 as const };
  const db = supabaseAdmin();
  let rows: AccountRow[] = [];
  if (query.kind === "stripe") {
    const linked = await db.from("seller_payout_accounts").select("user_id").eq("stripe_account_id", query.value).maybeSingle();
    if (linked.error) throw new Error("The account search could not be completed.");
    if (linked.data?.user_id) {
      const found = await lookup("id", linked.data.user_id);
      if (found.missing) return { error: "Seller support is not installed on this database yet.", status: 503 as const };
      rows = found.rows;
    }
  } else {
    const found = await lookup(query.kind, query.value);
    if (found.missing) return { error: "Seller support is not installed on this database yet.", status: 503 as const };
    rows = found.rows;
    if (query.kind === "username") {
      const profiles = await profileIds(query.value);
      const seen = new Set(rows.map((row) => row.user_id));
      for (const profile of profiles) {
        if (seen.has(profile.seller_id) || rows.length >= 8) continue;
        const extra = await lookup("id", profile.seller_id);
        if (!extra.missing && extra.rows[0]) {
          rows.push(extra.rows[0]);
          seen.add(profile.seller_id);
        }
      }
    }
  }
  await db.from("seller_support_audit").insert({
    admin_id: adminId,
    user_id: rows.length === 1 ? rows[0].user_id : null,
    action: "search",
    detail: query.kind
  });
  return {
    matches: rows.slice(0, 8).map((row) => publicMatch({
      userId: row.user_id,
      email: row.email ?? "",
      displayName: row.display_name || (row.email ? row.email.split("@")[0] : "Seller")
    }))
  };
}

async function readStripe(accountId: string | null) {
  if (!accountId) return emptyStripe("No Stripe account is linked.");
  if (!process.env.STRIPE_SECRET_KEY) return emptyStripe("Stripe was not read from this server.");
  try {
    const v1 = await stripeClient().accounts.retrieve(accountId);
    let payload: unknown = v1;
    try {
      const response = await fetch(`https://api.stripe.com/v1/accounts/${encodeURIComponent(accountId)}?include[]=configuration.recipient&include[]=requirements`, {
        headers: stripeAuthHeaders({ "Stripe-Version": STRIPE_V2_VERSION }),
        signal: AbortSignal.timeout(20000)
      });
      if (response.ok) payload = await response.json();
    } catch {
      payload = v1;
    }
    return stripeSupportView(accountId, payload);
  } catch {
    return emptyStripe("Stripe could not be read. Verification was left as Stripe set it.");
  }
}

export async function loadSupportRecord(adminId: string, userId: string) {
  const found = await lookup("id", userId);
  if (found.missing) return { error: "Seller support is not installed on this database yet.", status: 503 as const };
  const account = found.rows[0];
  if (!account) return { error: "That account could not be found.", status: 404 as const };
  const db = supabaseAdmin();
  const withAddress = await db.from("seller_profiles").select("display_name,vacation,seller_business,business_address,created_at").eq("seller_id", userId).maybeSingle();
  const profile = withAddress.error && /business_address/i.test(withAddress.error.message)
    ? await db.from("seller_profiles").select("display_name,vacation,seller_business,created_at").eq("seller_id", userId).maybeSingle()
    : withAddress;
  const payout = await db.from("seller_payout_accounts").select("stripe_account_id").eq("user_id", userId).maybeSingle();
  const control = await db.from("seller_account_controls").select("selling,reason").eq("user_id", userId).maybeSingle();
  const debt = await db.from("seller_recovery").select("owed_pence").eq("user_id", userId).maybeSingle();
  const products = await db.from("products").select("stock,price_pence,active,paused").eq("seller_id", userId).limit(HISTORY_LIMIT);
  const shipments = await db.from("shipments").select("id,proceeds_pence,refunded_at,released_at,tracking_number,payout_error,created_at").eq("seller_id", userId).order("created_at", { ascending: false }).limit(HISTORY_LIMIT);
  const events = await db.from("seller_debt_events").select("kind,amount_pence,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(LIST_LIMIT);
  const notes = await db.from("seller_support_notes").select("body,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(LIST_LIMIT);
  const audit = await db.from("seller_support_audit").select("action,detail,admin_id,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(LIST_LIMIT);
  const restriction = await db.from("user_restrictions").select("restricted_until").eq("user_id", userId).maybeSingle();
  const purchases = account.email
    ? await db.from("orders").select("total_pence,created_at").eq("customer_email", account.email).order("created_at", { ascending: false }).limit(LIST_LIMIT)
    : { data: [], error: null };

  const profileMissing = Boolean(profile.error && /seller_profiles|business_address|schema cache/i.test(profile.error.message));
  const shop = profileMissing ? null : profile.data;
  const shipmentRows = shipments.error ? [] : shipments.data ?? [];
  const shipmentIds = shipmentRows.map((row) => row.id).slice(0, 100);
  const emails = shipmentIds.length
    ? await db.from("email_deliveries").select("kind,status,updated_at").in("ref_id", shipmentIds).in("status", ["failed", "uncertain"]).order("updated_at", { ascending: false }).limit(LIST_LIMIT)
    : { data: [], error: null };

  let debtPence = 0;
  if (!debt.error && debt.data && Number.isInteger(debt.data.owed_pence) && debt.data.owed_pence > 0) debtPence = debt.data.owed_pence;
  let reservedPence = 0;
  let refundedPence = 0;
  let releasedPence = 0;
  for (const row of shipmentRows) {
    const proceeds = Number.isInteger(row.proceeds_pence) && row.proceeds_pence > 0 ? row.proceeds_pence : 0;
    if (row.refunded_at) refundedPence += proceeds;
    else if (row.released_at) releasedPence += proceeds;
    else reservedPence += proceeds;
  }
  const productRows = products.error ? [] : products.data ?? [];
  let active = 0;
  let paused = 0;
  let stock = 0;
  let listedValuePence = 0;
  for (const row of productRows) {
    const units = Number.isInteger(row.stock) && row.stock > 0 ? row.stock : 0;
    const price = Number.isInteger(row.price_pence) && row.price_pence > 0 ? row.price_pence : 0;
    stock += units;
    if (row.active && !row.paused) {
      active += 1;
      listedValuePence += price * units;
    } else if (row.active && row.paused) paused += 1;
  }
  if (control.error && !supportStorageMissing(control.error.message)) throw new Error("The selling record could not be read.");
  const selling = control.data?.selling === "restricted" || control.data?.selling === "suspended" ? control.data.selling : "open";
  const messagingUntil = !restriction.error && restriction.data?.restricted_until && new Date(restriction.data.restricted_until).getTime() > Date.now()
    ? restriction.data.restricted_until
    : null;
  const stripe = await readStripe(payout.error ? null : payout.data?.stripe_account_id ?? null);
  const classification = await loadSellerClassification(userId);
  const record = assembleSupportRecord({
    account: {
      userId: account.user_id,
      email: account.email ?? "",
      createdAt: account.created_at,
      emailConfirmedAt: account.email_confirmed_at,
      lastSignInAt: account.last_sign_in_at,
      displayName: shop?.display_name || account.display_name || "Seller"
    },
    seller: {
      type: supportSellerType(classification.kind, classification.source),
      classificationConflict: classification.conflict,
      vacation: shop?.vacation === true,
      addressOnFile: Boolean(shop && "business_address" in shop && shop.business_address && String(shop.business_address).trim()),
      profileSince: shop?.created_at ?? null,
      control: control.error ? null : control.data ? { selling } : null,
      reason: control.data?.reason ?? "",
      messagingUntil
    },
    stripe,
    listings: {
      active,
      paused,
      stock,
      listedValuePence,
      capped: productRows.length >= HISTORY_LIMIT
    },
    sales: shipmentRows.slice(0, LIST_LIMIT).map((row) => ({
      createdAt: row.created_at,
      proceedsPence: row.proceeds_pence,
      released: Boolean(row.released_at),
      tracked: Boolean(row.tracking_number && String(row.tracking_number).trim()),
      refunded: Boolean(row.refunded_at),
      payoutError: row.payout_error ?? ""
    })),
    purchases: (purchases.error ? [] : purchases.data ?? []).map((row) => ({
      createdAt: row.created_at,
      totalPence: row.total_pence
    })),
    money: { debtPence, reservedPence, refundedPence, releasedPence },
    disputes: (events.error ? [] : events.data ?? []).map((row) => ({
      kind: row.kind,
      amountPence: row.amount_pence,
      createdAt: row.created_at
    })),
    emails: (emails.error ? [] : emails.data ?? []).map((row) => ({
      kind: row.kind,
      status: row.status,
      updatedAt: row.updated_at
    })),
    notes: (notes.error ? [] : notes.data ?? []).map((row) => ({ createdAt: row.created_at, body: row.body })),
    audit: (audit.error ? [] : audit.data ?? []).map((row) => ({
      createdAt: row.created_at,
      action: row.action,
      detail: row.detail,
      admin: String(row.admin_id).slice(0, 8)
    })),
    installed: !control.error,
    historyCapped: productRows.length >= HISTORY_LIMIT || shipmentRows.length >= HISTORY_LIMIT
  });
  await writeAudit(adminId, account.user_id, "view", "Opened the support record.");
  return { record };
}

async function writeAudit(adminId: string, userId: string, action: string, detail: string) {
  const saved = await supabaseAdmin().from("seller_support_audit").insert({
    admin_id: adminId,
    user_id: userId,
    action,
    detail: detail.slice(0, 240)
  });
  if (saved.error && !supportStorageMissing(saved.error.message)) throw new Error("The audit record could not be saved.");
  if (saved.error) return false;
  return true;
}

async function sendAccountLink(kind: "recovery" | "verify", email: string) {
  const auth = supabaseAdmin().auth;
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://grandmastertcg.co.uk";
  const sent = kind === "recovery"
    ? await auth.resetPasswordForEmail(email, { redirectTo: `${site}/login` })
    : await auth.resend({ type: "signup", email });
  return !sent.error;
}

async function pauseListings(userId: string) {
  const saved = await supabaseAdmin().from("products").update({ paused: true }).eq("seller_id", userId).eq("active", true).eq("paused", false).select("id");
  if (saved.error) return null;
  return saved.data?.length ?? 0;
}

export async function applySupportAction(adminId: string, request: NextRequest, body: {
  action?: unknown;
  userId?: unknown;
  phrase?: unknown;
  note?: unknown;
}) {
  const action = String(body.action ?? "");
  const targetId = String(body.userId ?? "");
  const found = await lookup("id", targetId);
  if (found.missing) return { error: "Seller support is not installed on this database yet.", status: 503 as const };
  const account = found.rows[0];
  if (!account?.email) return { error: "That account could not be found.", status: 404 as const };
  const ready = prepareSensitiveAction({
    action,
    phrase: String(body.phrase ?? ""),
    actorId: adminId,
    targetId,
    emailVerified: Boolean(account.email_confirmed_at),
    note: String(body.note ?? "")
  });
  if (!ready.ok) return { error: ready.error, status: 400 as const };
  const db = supabaseAdmin();
  if (action === "note") {
    const saved = await db.from("seller_support_notes").insert({ user_id: targetId, admin_id: adminId, body: ready.note });
    if (saved.error) {
      if (supportStorageMissing(saved.error.message)) return { error: "Seller support is not installed on this database yet.", status: 503 as const };
      return { error: "The note could not be saved.", status: 400 as const };
    }
    await writeAudit(adminId, targetId, "note", supportAuditDetail("Support note added.", ready.note));
    return { ok: true as const };
  }
  if (action === "recovery" || action === "verify") {
    const limitAction = action === "recovery" ? "support-recovery" : "support-verify";
    const perAccount = await enforceRateLimit(request, limitAction, targetId);
    if (perAccount) return { response: perAccount };
    const perAdmin = await enforceRateLimit(request, limitAction, adminId);
    if (perAdmin) return { response: perAdmin };
    const accepted = await sendAccountLink(action, account.email);
    const outcome = accepted ? "The sign-in service accepted the message." : "The sign-in service did not accept the message.";
    const reason = action === "recovery" ? "Password recovery requested." : "Email verification requested.";
    await writeAudit(adminId, targetId, action, supportAuditDetail(outcome, reason));
    if (!accepted) return { error: "The message was not sent.", status: 400 as const };
    return { ok: true as const };
  }
  const current = await db.from("seller_account_controls").select("selling").eq("user_id", targetId).maybeSingle();
  if (current.error && !supportStorageMissing(current.error.message)) return { error: "The account change could not be saved.", status: 400 as const };
  if (action === "restrict" && current.data?.selling === "suspended") {
    return { error: "This account is suspended. Restore selling before a narrower restriction.", status: 400 as const };
  }
  const selling = action === "restrict" ? "restricted" : action === "suspend" ? "suspended" : "open";
  const saved = await db.from("seller_account_controls").upsert({
    user_id: targetId,
    selling,
    reason: ready.note,
    updated_by: adminId,
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id" });
  if (saved.error) {
    if (supportStorageMissing(saved.error.message)) return { error: "Seller support is not installed on this database yet.", status: 503 as const };
    return { error: "The account change could not be saved.", status: 400 as const };
  }
  if (action === "restore") {
    await writeAudit(adminId, targetId, "restore", supportAuditDetail("Selling was restored. Listings stay paused. Stripe verification, seller debt and payout rules were left unchanged.", "Restore selling."));
    return { ok: true as const };
  }
  const paused = await pauseListings(targetId);
  const outcome = paused == null
    ? "The selling control was saved. Listings could not be paused from this database."
    : `The selling control was saved. ${paused} live listings were paused. Stock, prices, refunds, payouts and Stripe verification were left unchanged.`;
  await writeAudit(adminId, targetId, action as SupportAction, supportAuditDetail(outcome, ready.note));
  return { ok: true as const };
}
