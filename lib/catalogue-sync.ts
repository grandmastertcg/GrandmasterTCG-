/** A set list can retire cards only when the provider returned every card it claimed to have, and no card read failed. */
export function canRetireMissingCards(set: { cards?: { id: string }[] | null; cardCount?: { total?: number } | null }, fetchesFailed: boolean) {
  if (fetchesFailed) return false;
  if (!Array.isArray(set.cards)) return false;
  const total = set.cardCount?.total;
  if (typeof total !== "number") return false;
  if (set.cards.length < total) return false;
  return true;
}

/** A set is fully synced only after every listed card was read and the provider list itself was complete. */
export function canMarkSetSynced(set: { cards?: { id: string }[] | null; cardCount?: { total?: number } | null }, index: number, fetchesFailed: boolean) {
  if (!Array.isArray(set.cards) || index !== set.cards.length) return false;
  return canRetireMissingCards(set, fetchesFailed);
}

export const IMPORT_LOCK_MS = 3 * 60 * 1000;

export function importLockIsStale(lockedAt: string | null | undefined, now = Date.now()) {
  if (!lockedAt) return true;
  const stamp = Date.parse(lockedAt);
  if (!Number.isFinite(stamp)) return true;
  return now - stamp >= IMPORT_LOCK_MS;
}

/** An expired worker may continue only while it still owns the token. A replacement token stops it. */
export function importStillHoldsLock(currentToken: string | null | undefined, workerToken: string) {
  return workerToken.length > 0 && currentToken === workerToken;
}
