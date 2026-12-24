import { checkoutHoldCount } from "@/lib/checkout-holds";
import { offerStorageMissing } from "@/lib/offers";
import { supabaseAdmin } from "@/lib/supabase";

type Database = ReturnType<typeof supabaseAdmin>;

export async function holdCount(listingId: string, exceptOfferId: string | null) {
  const db = supabaseAdmin();
  const counted = await db.rpc("offer_reserved_count", { p_listing: listingId, p_except: exceptOfferId });
  if (!counted.error && typeof counted.data === "number") return counted.data + await checkoutHoldCount(listingId, null);
  if (counted.error && !offerStorageMissing(counted.error.message)) throw new Error(counted.error.message);
  let query = db.from("offers").select("id", { count: "exact", head: true }).eq("listing_id", listingId).eq("status", "accepted").gt("expires_at", new Date().toISOString());
  if (exceptOfferId) query = query.neq("id", exceptOfferId);
  const result = await query;
  if (result.error) {
    if (offerStorageMissing(result.error.message)) return checkoutHoldCount(listingId, null);
    throw new Error(result.error.message);
  }
  return (result.count ?? 0) + await checkoutHoldCount(listingId, null);
}

export async function releaseOfferSession(sessionId: string) {
  const db = supabaseAdmin();
  const released = await db.rpc("offer_release_session", { p_session: sessionId });
  if (released.error && !offerStorageMissing(released.error.message)) throw new Error(released.error.message);
}

export async function expireDueOffers() {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const due = await db.from("offers").select("id,buyer_id,seller_id,amount_pence").in("status", ["pending", "countered", "accepted"]).lt("expires_at", now);
  if (due.error) {
    if (offerStorageMissing(due.error.message)) return;
    throw new Error(due.error.message);
  }
  const dueRows = due.data ?? [];
  const protectedIds = new Set<string>();
  if (dueRows.length > 0) {
    const links = await db.from("offer_checkouts").select("offer_id,hold_until,released_at").in("offer_id", dueRows.map((offer) => offer.id));
    if (links.error && !offerStorageMissing(links.error.message)) throw new Error(links.error.message);
    const nowMs = Date.now();
    for (const link of links.data ?? []) {
      if (!link.released_at && link.hold_until && Date.parse(link.hold_until) > nowMs) protectedIds.add(link.offer_id);
    }
  }
  for (const offer of dueRows) {
    if (protectedIds.has(offer.id)) continue;
    const saved = await db.from("offers").update({ status: "expired", turn: "none", updated_at: now }).eq("id", offer.id).in("status", ["pending", "countered", "accepted"]).select("id").maybeSingle();
    if (saved.error) throw new Error(saved.error.message);
    if (!saved.data) continue;
    await db.from("offer_events").insert({ offer_id: offer.id, actor_id: offer.buyer_id, action: "expire", amount_pence: offer.amount_pence, note: "" });
    await notify(db, offer.buyer_id, offer.id, "An offer expired", "The time on an offer ran out.");
    if (offer.seller_id && offer.seller_id !== offer.buyer_id) await notify(db, offer.seller_id, offer.id, "An offer expired", "The time on an offer ran out.");
  }
}

export async function notify(db: Database, ownerId: string, offerId: string, title: string, body: string) {
  const saved = await db.from("offer_notifications").insert({ owner_id: ownerId, offer_id: offerId, title, body });
  if (saved.error && !offerStorageMissing(saved.error.message)) throw new Error(saved.error.message);
}

export function storageUnavailable(error: { message: string } | null) {
  return Boolean(error && offerStorageMissing(error.message));
}
