// Pokémon card text from TCGdex, MIT Licence, Copyright (c) 2021 TCGdex.
// Commercial use is allowed when the MIT notice stays with the copy.
// The notice is in licenses/TCGdex-MIT.txt. Pricing fields are never read.
// TCGdex needs no API key. Future provider keys stay in server environment variables.

const ENDPOINT = "https://api.tcgdex.net/v2/en";

export type TcgdexSetBrief = {
  id: string;
  name: string;
  cardCount?: { total?: number; official?: number };
};

export type TcgdexSetCard = {
  id: string;
  localId?: string | number;
  name: string;
  image?: string;
};

export type TcgdexSet = TcgdexSetBrief & {
  releaseDate?: string;
  serie?: { id?: string; name?: string };
  cards?: TcgdexSetCard[];
};

export type TcgdexVariants = {
  normal?: boolean;
  reverse?: boolean;
  holo?: boolean;
  firstEdition?: boolean;
  wPromo?: boolean;
};

export type TcgdexCard = {
  id: string;
  localId?: string | number;
  name: string;
  image?: string;
  rarity?: string;
  variants?: TcgdexVariants;
};

const PRINTINGS = [
  { key: "normal", finish: "", edition: "" },
  { key: "reverse", finish: "Reverse Holofoil", edition: "" },
  { key: "holo", finish: "Holofoil", edition: "" },
  { key: "firstEdition", finish: "", edition: "1st Edition" },
  { key: "wPromo", finish: "W Promo", edition: "" }
] as const;

export function tcgdexImage(base: string | null | undefined, quality: "low" | "high") {
  if (!base) return null;
  const root = base.replace(/\/(low|high)\.(webp|png|jpg)$/i, "");
  return `${root}/${quality}.webp`;
}

export function isPocketSet(set: { id: string; serie?: { id?: string } }) {
  return set.serie?.id === "tcgp" || set.id === "P-A" || /^[AB]\d/.test(set.id);
}

export function cardPrintings(card: TcgdexCard) {
  const flags = card.variants ?? {};
  const present = PRINTINGS.filter((printing) => flags[printing.key] === true);
  const chosen = present.length ? present : [{ key: "base" as const, finish: "", edition: "" }];
  return chosen.map((printing) => ({
    variant: printing.key,
    finish: printing.finish,
    edition: printing.edition,
    sourceId: `tcgdex:en:${card.id}:${printing.key}`
  }));
}

export async function tcgdexJson<T>(path: string): Promise<T> {
  const { providerFetch } = await import("@/lib/catalogue-providers/http");
  return providerFetch<T>("tcgdex", `${ENDPOINT}${path}`);
}
