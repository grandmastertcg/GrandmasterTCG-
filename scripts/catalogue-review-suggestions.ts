import { writeFileSync } from "fs";
import { fold } from "../lib/catalogue";
import { isPocketSet, type TcgdexSet, type TcgdexSetBrief } from "../lib/tcgdex";

type Listing = { name?: string; set_name?: string | null; card_number?: string | null; language?: string | null; game?: string };
type Group = { product?: Listing | null };

async function main() {
const response = await fetch("https://grandmastertcg.co.uk/api/products?size=48");
if (!response.ok) throw new Error(`The public catalogue could not be read (${response.status}).`);
const body = await response.json() as { groups?: Group[]; totalGroups?: number };
const groups = Array.isArray(body.groups) ? body.groups : [];
const sets = await fetch("https://api.tcgdex.net/v2/en/sets").then((item) => item.json() as Promise<TcgdexSetBrief[]>);
const setCache = new Map<string, TcgdexSet>();
function sameNumber(left: string, right: string) {
  const a = left.trim().toLowerCase();
  const b = right.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const an = Number(a);
  const bn = Number(b);
  return Number.isInteger(an) && Number.isInteger(bn) && String(an) === a.replace(/^0+/, "") && an === bn;
}
const suggestions = [];
for (const group of groups) {
  const product = group.product;
  if (!product?.name) continue;
  const parsed = product.name.match(/^(.*?)\s+(\d+)\s*\/\s*\d+\b/);
  const cardName = parsed?.[1]?.trim() || product.name;
  const cardNumber = (product.card_number || parsed?.[2] || "").trim();
  const brief = sets.find((set) => !isPocketSet(set) && fold(set.name) === fold(product.set_name || ""));
  let detail = brief ? setCache.get(brief.id) : undefined;
  if (brief && !detail) {
    const fetched: TcgdexSet = await fetch(`https://api.tcgdex.net/v2/en/sets/${encodeURIComponent(brief.id)}`).then((item) => item.json());
    detail = fetched;
    setCache.set(brief.id, fetched);
  }
  const cards = (detail?.cards ?? []).filter((card) => sameNumber(String(card.localId ?? ""), cardNumber) && fold(card.name) === fold(cardName));
  const match = cards[0];
  suggestions.push({
    name: cardName,
    listingTitle: product.name,
    set_name: product.set_name || "",
    card_number: cardNumber,
    language: product.language || "",
    suggestion: match && detail ? { cardId: match.id, name: match.name, set_name: detail.name, set_code: detail.id, card_number: String(match.localId ?? ""), language: "English" } : null,
    candidateCount: cards.length
  });
}

const exactCount = suggestions.filter((row) => row.suggestion).length;
const output = {
  pendingReviews: body.totalGroups ?? groups.length,
  prepared: suggestions.length,
  exactSetAndNumber: exactCount,
  unmatched: suggestions.length - exactCount,
  applied: false,
  suggestions
};
writeFileSync("scripts/catalogue-review-suggestions.json", JSON.stringify(output, null, 2));
console.log(JSON.stringify({ pendingReviews: output.pendingReviews, prepared: output.prepared, exactSetAndNumber: output.exactSetAndNumber, unmatched: output.unmatched, applied: false }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
