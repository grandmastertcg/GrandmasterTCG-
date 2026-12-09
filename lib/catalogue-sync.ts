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

/** The cron runs for 25 seconds inside each 15-minute slot, and every worker shares 30 requests a minute. */
export const IMPORT_REQUESTS_PER_MINUTE = 30;
export const IMPORT_RUN_MINUTES = 15;
export const IMPORT_RUN_SECONDS = 25;

export function estimateImportMinutes(remainingCards: number) {
  if (!Number.isFinite(remainingCards) || remainingCards <= 0) return 0;
  const cardsPerRun = Math.max(1, Math.floor((IMPORT_REQUESTS_PER_MINUTE * IMPORT_RUN_SECONDS) / 60));
  return Math.ceil(remainingCards / cardsPerRun) * IMPORT_RUN_MINUTES;
}

/** A completed selection pauses. An unfinished set does not. */
export function importPausesWhenComplete(remainingSets: number) {
  return remainingSets === 0;
}

export type CatalogueSetProgress = {
  selected: boolean;
  skipped: boolean;
  synced: boolean;
  cardCount: number;
  nextIndex: number;
};

export function summariseCatalogueImport(sets: CatalogueSetProgress[], printings: number) {
  const chosen = sets.filter((set) => set.selected && !set.skipped);
  const setsDone = chosen.filter((set) => set.synced).length;
  const remainingCards = chosen.reduce((sum, set) => sum + (set.synced ? 0 : Math.max(0, set.cardCount - set.nextIndex)), 0);
  const finishedCards = chosen.reduce((sum, set) => sum + (set.synced ? Math.max(0, set.cardCount) : 0), 0);
  return {
    setsTotal: chosen.length,
    setsDone,
    setsRemaining: chosen.length - setsDone,
    finishedCards,
    printings: Math.max(0, printings),
    remainingCards,
    estimateMinutes: estimateImportMinutes(remainingCards)
  };
}
