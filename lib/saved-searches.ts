import { defaultMarketFilters, type MarketFilters } from "@/lib/market-query";

export const SAVED_SEARCH_CAP = 8;
export const DEVICE_SAVED_SEARCH_KEY = "gmtcg-saved-searches";

export async function importDeviceSavedSearches(token: string) {
  if (typeof window === "undefined" || !token) return 0;
  const raw = window.localStorage.getItem(DEVICE_SAVED_SEARCH_KEY);
  if (!raw) return 0;
  let items: { label?: string; href?: string }[] = [];
  try {
    const parsed = JSON.parse(raw);
    items = Array.isArray(parsed) ? parsed : [];
  } catch {
    return 0;
  }
  let imported = 0;
  for (const item of items.slice(0, SAVED_SEARCH_CAP)) {
    const href = savedSearchHref(String(item.href ?? ""));
    if (!href) continue;
    const response = await fetch("/api/account/saved-searches", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save", label: item.label, href, notifyEnabled: false })
    });
    if (response.ok) imported += 1;
  }
  return imported;
}

export type SavedSearchRecord = {
  id?: string;
  label: string;
  href: string;
  notifyEnabled?: boolean;
};

export function savedSearchLabel(filters: Partial<MarketFilters>) {
  const parts = [
    filters.q,
    filters.game && filters.game !== "All games" ? filters.game : "",
    filters.setName && filters.setName !== "Any set" ? filters.setName : "",
    filters.condition && filters.condition !== "Any condition" ? filters.condition : "",
    filters.language && filters.language !== "Any language" ? filters.language : "",
    filters.finish || ""
  ].filter(Boolean);
  return (parts.join(" · ") || "Current filters").slice(0, 160);
}

export function savedSearchHref(href: string) {
  const text = href.trim();
  if (!text.startsWith("/") || text.startsWith("//") || text.includes("://") || text.length > 500) return "";
  return text;
}

export function savedSearchFilters(value: unknown): MarketFilters {
  const base = defaultMarketFilters();
  if (!value || typeof value !== "object") return base;
  const row = value as Record<string, unknown>;
  return {
    ...base,
    q: typeof row.q === "string" ? row.q.slice(0, 80) : base.q,
    game: typeof row.game === "string" ? row.game.slice(0, 80) : base.game,
    lane: row.lane === "singles" || row.lane === "graded" || row.lane === "sealed" || row.lane === "sports" ? row.lane : base.lane,
    productType: typeof row.productType === "string" ? row.productType.slice(0, 40) : base.productType,
    language: typeof row.language === "string" ? row.language.slice(0, 40) : base.language,
    condition: typeof row.condition === "string" ? row.condition.slice(0, 80) : base.condition,
    rarity: typeof row.rarity === "string" ? row.rarity.slice(0, 200) : base.rarity,
    setName: typeof row.setName === "string" ? row.setName.slice(0, 120) : base.setName,
    finish: typeof row.finish === "string" ? row.finish.slice(0, 40) : base.finish,
    edition: typeof row.edition === "string" ? row.edition.slice(0, 40) : base.edition,
    grader: typeof row.grader === "string" ? row.grader.slice(0, 40) : base.grader,
    grade: typeof row.grade === "string" ? row.grade.slice(0, 20) : base.grade,
    minPounds: typeof row.minPounds === "string" ? row.minPounds.slice(0, 12) : base.minPounds,
    maxPounds: typeof row.maxPounds === "string" ? row.maxPounds.slice(0, 12) : base.maxPounds
  };
}
