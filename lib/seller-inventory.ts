import type { InventoryFilter } from "@/lib/seller-tools";
import { raritySearchTokens } from "@/lib/rarities";

type Chain = {
  eq: (column: string, value: unknown) => Chain;
  gt: (column: string, value: number) => Chain;
  gte: (column: string, value: number) => Chain;
  lte: (column: string, value: number) => Chain;
  ilike: (column: string, pattern: string) => Chain;
  or: (filters: string) => Chain;
};

export function applyInventoryFilter<T>(query: T, sellerId: string, filter: InventoryFilter) {
  let next = (query as Chain).eq("seller_id", sellerId);
  if (filter.game) next = next.eq("game", filter.game);
  if (filter.set) next = next.ilike("set_name", `%${filter.set.replace(/[%_]/g, "")}%`);
  if (filter.language) next = next.eq("language", filter.language);
  if (filter.condition) next = next.eq("condition", filter.condition);
  if (filter.rarity) {
    const tokens = raritySearchTokens(filter.game, [filter.rarity]).map((token) => token.replace(/["%,]/g, "")).filter(Boolean);
    const unknown = filter.rarity === "Unknown";
    if (unknown) next = next.or("rarity.is.null,rarity.eq.,rarity.ilike.Unknown,rarity.ilike.Unspecified");
    else if (tokens.length) next = next.or(tokens.map((token) => `rarity.ilike."${token}"`).join(","));
  }
  if (filter.minPence) next = next.gte("price_pence", filter.minPence);
  if (filter.maxPence) next = next.lte("price_pence", filter.maxPence);
  if (filter.status === "active") next = next.eq("active", true).eq("paused", false).gt("stock", 0);
  if (filter.status === "paused") next = next.eq("active", true).eq("paused", true);
  if (filter.status === "out") next = next.eq("active", true).eq("paused", false).eq("stock", 0);
  if (filter.status === "removed") next = next.eq("active", false);
  if (filter.q) {
    const safe = filter.q.replace(/[%_,]/g, "");
    if (safe) next = next.or(`name.ilike.%${safe}%,set_name.ilike.%${safe}%,card_number.ilike.%${safe}%,sku.ilike.%${safe}%`);
  }
  return next as T;
}
