import { SEALED_TRADING_CLOSED_MESSAGE, sealedPurchaseBlocked } from "@/lib/sealed";

/**
 * Public buying stays closed until a separate commercial launch approval.
 * This is a code constant, so a dashboard setting cannot open trading on its own.
 */
export const COMMERCIAL_TRADING_OPEN = false;
export const COMMERCIAL_TRADING_CLOSED_MESSAGE = "Commercial trading is closed. Cards can be browsed. Buying, offers and checkout stay closed until a separate approval.";

export function purchaseBlocked(product?: { condition?: string | null; sealed_product_id?: string | null; product_type?: string | null } | null) {
  if (!COMMERCIAL_TRADING_OPEN) return true;
  return product ? sealedPurchaseBlocked(product) : false;
}

export function purchaseClosedMessage(product?: { condition?: string | null; sealed_product_id?: string | null; product_type?: string | null } | null) {
  if (!COMMERCIAL_TRADING_OPEN) return COMMERCIAL_TRADING_CLOSED_MESSAGE;
  if (product && sealedPurchaseBlocked(product)) return SEALED_TRADING_CLOSED_MESSAGE;
  return "";
}
