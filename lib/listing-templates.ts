import { SALE_GAMES, languagesFor, saleCondition } from "@/lib/catalog";
import { canonicalRarity } from "@/lib/rarities";

export type ListingTemplateInput = {
  name?: unknown;
  game?: unknown;
  language?: unknown;
  condition?: unknown;
  rarity?: unknown;
  price?: unknown;
  stock?: unknown;
  notes?: unknown;
};

export type ListingTemplate = {
  id: string;
  name: string;
  game: string;
  language: string;
  condition: string;
  rarity: string;
  pricePence: number | null;
  stock: number | null;
  notes: string;
};

function text(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

function pricePence(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw)) return undefined;
  const [pounds, pennies = ""] = raw.split(".");
  const pence = Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
  return pence >= 1 && pence <= 250000 ? pence : undefined;
}

export function parseListingTemplate(input: ListingTemplateInput) {
  const name = text(input.name, 80);
  if (!name) return { error: "Enter a template name." };
  const game = text(input.game, 40);
  if (game && !SALE_GAMES.includes(game as (typeof SALE_GAMES)[number])) return { error: "Choose a supported game." };
  const languageOptions = game ? languagesFor(game) : [];
  const language = text(input.language, 40);
  if (language && languageOptions.length > 0 && !languageOptions.includes(language)) {
    return { error: `Choose a language for ${game}: ${languageOptions.join(", ")}.` };
  }
  const condition = text(input.condition, 80);
  if (condition && game && !saleCondition(condition, game) && condition !== "Graded") {
    return { error: "Choose a condition that belongs to this game." };
  }
  const rarityRaw = text(input.rarity, 80);
  const rarity = rarityRaw ? canonicalRarity(game, rarityRaw) || rarityRaw : "";
  const pence = pricePence(input.price);
  if (pence === undefined) return { error: "Enter a valid template price in pounds, or leave it blank." };
  const stockRaw = String(input.stock ?? "").trim();
  const stock = stockRaw ? Number(stockRaw) : null;
  if (stockRaw && (stock == null || !Number.isInteger(stock) || stock < 1 || stock > 99)) return { error: "Template stock must be between 1 and 99, or left blank." };
  return {
    row: {
      name,
      game,
      language,
      condition,
      rarity,
      postage_size: "large-letter",
      price_pence: pence,
      stock,
      notes: text(input.notes, 500)
    }
  };
}

export function templateFromRow(row: {
  id: string;
  name: string;
  game: string | null;
  language: string | null;
  condition: string | null;
  rarity: string | null;
  price_pence: number | null;
  stock: number | null;
  notes: string | null;
}): ListingTemplate {
  return {
    id: row.id,
    name: row.name,
    game: row.game ?? "",
    language: row.language ?? "",
    condition: row.condition ?? "",
    rarity: row.rarity ?? "",
    pricePence: row.price_pence,
    stock: row.stock,
    notes: row.notes ?? ""
  };
}
