import { supabaseAdmin } from "@/lib/supabase";

export function checkoutHoldStorageMissing(message: string) {
  return /checkout_stock_holds|checkout_hold_count|checkout_reserve_basket|checkout_release_session|checkout_release_expired|checkout_mark_taken|schema cache/i.test(message);
}

export async function checkoutHoldCount(listingId: string, exceptSession: string | null) {
  const counted = await supabaseAdmin().rpc("checkout_hold_count", {
    p_listing: listingId,
    p_except_session: exceptSession
  });
  if (!counted.error && typeof counted.data === "number") return counted.data;
  if (counted.error && checkoutHoldStorageMissing(counted.error.message)) return 0;
  if (counted.error) throw new Error(counted.error.message);
  return 0;
}

export async function reserveCheckoutStock(sessionId: string, expiresAt: Date, items: { listingId: string; quantity: number }[], offerId: string | null) {
  const reserved = await supabaseAdmin().rpc("checkout_reserve_basket", {
    p_session: sessionId,
    p_expires: expiresAt.toISOString(),
    p_items: items.map((item) => ({ listing_id: item.listingId, quantity: item.quantity })),
    p_offer: offerId
  });
  if (reserved.error) {
    if (checkoutHoldStorageMissing(reserved.error.message)) {
      throw new Error("Checkout stock holds are not ready on this shop yet.");
    }
    throw new Error(reserved.error.message);
  }
  return reserved.data === true;
}

export async function releaseCheckoutStock(sessionId: string) {
  const released = await supabaseAdmin().rpc("checkout_release_session", { p_session: sessionId });
  if (released.error && !checkoutHoldStorageMissing(released.error.message)) throw new Error(released.error.message);
}

export async function releaseExpiredCheckoutStock() {
  const released = await supabaseAdmin().rpc("checkout_release_expired");
  if (released.error && !checkoutHoldStorageMissing(released.error.message)) throw new Error(released.error.message);
}
