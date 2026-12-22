import { listingAvailability } from "@/lib/seller-tools";

export type InventoryDashboard = {
  totalListings: number;
  activeListings: number;
  pausedListings: number;
  outOfStockListings: number;
  drafts: number;
  availableStock: number;
  askingPence: number;
};

export function emptyInventoryDashboard(): InventoryDashboard {
  return {
    totalListings: 0,
    activeListings: 0,
    pausedListings: 0,
    outOfStockListings: 0,
    drafts: 0,
    availableStock: 0,
    askingPence: 0
  };
}

export function addListingToDashboard(stats: InventoryDashboard, row: { active: boolean; paused?: boolean | null; stock: number; price_pence: number }) {
  if (!row.active) return stats;
  stats.totalListings += 1;
  const status = listingAvailability(row);
  if (status === "active") stats.activeListings += 1;
  if (status === "paused") stats.pausedListings += 1;
  if (status === "out") stats.outOfStockListings += 1;
  if (!row.paused) stats.availableStock += Math.max(0, row.stock);
  stats.askingPence += Math.max(0, row.price_pence) * Math.max(0, row.stock);
  return stats;
}
