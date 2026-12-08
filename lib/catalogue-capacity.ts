/** Planning budget, not a reading of the live Supabase plan. 256 MB stays free for listings, orders, security rows and growth. */
export const CATALOGUE_DATABASE_BUDGET_BYTES = 500 * 1024 * 1024;
export const CATALOGUE_RESERVE_BYTES = 256 * 1024 * 1024;

/**
 * 720 bytes per printing is the higher of the two local measurements and is what the safeguard uses.
 * PGlite, 2,016 pilot rows, btree indexes only: 720 bytes.
 * Local Postgres, 2,000 distinct printings, btree indexes plus the name trigram index: 676 bytes.
 * Neither figure is a reading of the live Supabase disk.
 */
export const CATALOGUE_PRINTING_BYTES = 720;

export function catalogueBytesForPrintings(printings: number) {
  return Math.max(0, printings) * CATALOGUE_PRINTING_BYTES;
}

/** Both checks must pass. A small row count does not override a database that is already near the budget. */
export function catalogueHasRoom(usedPrintings: number, nextPrintings: number, databaseBytes: number) {
  const nextBytes = catalogueBytesForPrintings(nextPrintings);
  const rowsFit = catalogueBytesForPrintings(usedPrintings) + nextBytes + CATALOGUE_RESERVE_BYTES <= CATALOGUE_DATABASE_BUDGET_BYTES;
  const diskFits = databaseBytes + nextBytes + CATALOGUE_RESERVE_BYTES <= CATALOGUE_DATABASE_BUDGET_BYTES;
  return rowsFit && diskFits;
}

export function cataloguePrintingCeiling() {
  return Math.floor((CATALOGUE_DATABASE_BUDGET_BYTES - CATALOGUE_RESERVE_BYTES) / CATALOGUE_PRINTING_BYTES);
}
