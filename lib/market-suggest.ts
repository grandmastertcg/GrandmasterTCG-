import { displayCardName, shownCardNumber } from "@/lib/card-display";
import { marketFold, marketQueryText } from "@/lib/market-query";
import { supabaseAdmin } from "@/lib/supabase";

export type MarketSuggestion = {
  kind: "name" | "set" | "number";
  query: string;
  label: string;
  detail: string;
  image: string | null;
};

type SuggestRow = {
  name?: string | null;
  set_name?: string | null;
  card_number?: string | null;
  image_url?: string | null;
};

function clean(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** Suggestions come only from listed cards. Missing set or collector numbers are left blank. */
export function suggestionsFromRows(query: string, rows: SuggestRow[], limit = 8): MarketSuggestion[] {
  const needle = marketFold(marketQueryText(query));
  if (needle.length < 2 && !/[0-9]/.test(needle)) return [];
  const seen = new Set<string>();
  const found: MarketSuggestion[] = [];
  const push = (item: MarketSuggestion) => {
    const key = `${item.kind}:${marketFold(item.query)}`;
    if (!item.query || seen.has(key) || found.length >= limit) return;
    seen.add(key);
    found.push(item);
  };

  for (const row of rows) {
    const name = clean(row.name);
    const setName = clean(row.set_name);
    const number = shownCardNumber({ name, card_number: row.card_number }) ?? "";
    const shown = name ? displayCardName({ name, set_name: setName, card_number: number }) : "";
    if (name && marketFold(name).includes(needle)) {
      push({
        kind: "name",
        query: shown || name,
        label: shown || name,
        detail: [setName, number].filter(Boolean).join(" · "),
        image: row.image_url ?? null
      });
    }
    if (setName && marketFold(setName).includes(needle)) {
      push({
        kind: "set",
        query: setName,
        label: setName,
        detail: "Set",
        image: null
      });
    }
    if (number && marketFold(number).includes(needle)) {
      push({
        kind: "number",
        query: number,
        label: number,
        detail: [shown || name, setName].filter(Boolean).join(" · "),
        image: row.image_url ?? null
      });
    }
  }
  return found;
}

export function suggestionLike(query: string) {
  return marketQueryText(query).replace(/[%_,]/g, " ").trim();
}

export async function loadMarketSuggestions(query: string) {
  const like = suggestionLike(query);
  if (like.length < 2 && !/[0-9]/.test(like)) return [] as MarketSuggestion[];
  const db = supabaseAdmin();
  const pattern = `%${like}%`;
  const [names, sets, numbers] = await Promise.all([
    db.from("products").select("name,set_name,card_number,image_url").eq("active", true).gt("stock", 0).ilike("name", pattern).limit(8),
    db.from("products").select("name,set_name,card_number,image_url").eq("active", true).gt("stock", 0).ilike("set_name", pattern).limit(8),
    db.from("products").select("name,set_name,card_number,image_url").eq("active", true).gt("stock", 0).ilike("card_number", pattern).limit(8)
  ]);
  const rows = [...(names.data ?? []), ...(sets.data ?? []), ...(numbers.data ?? [])];
  return suggestionsFromRows(query, rows);
}
