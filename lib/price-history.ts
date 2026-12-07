import { saleCondition } from "./catalog";
import { languageLabel } from "./language-normalise";

export type CompletedSale = {
  pricePence: number;
  quantity: number;
  paidAt: string;
  condition: string;
  language: string;
  grade: string;
};

export type SaleBucket = {
  label: string;
  sales: CompletedSale[];
};

export function saleFacts(product: { condition?: string | null; language?: string | null; grader?: string | null; grade?: string | null }) {
  const raw = saleCondition(product.condition);
  const slab = [product.grader, product.grade].map((part) => part?.trim() ?? "").filter(Boolean).join(" ");
  return {
    condition: raw ?? "Graded",
    language: languageLabel(product.language) || "Language not recorded",
    grade: slab || (raw ? "Ungraded" : product.condition?.trim() || "Graded")
  };
}

export function saleBucketLabel(sale: Pick<CompletedSale, "condition" | "language" | "grade">) {
  return [sale.condition, sale.language, sale.grade].join(" · ");
}

/** Keep each condition, language, and grade on its own list. A chart needs three sales in that one list. */
export function groupSales(sales: CompletedSale[]): SaleBucket[] {
  const groups = new Map<string, CompletedSale[]>();
  for (const sale of sales) {
    const label = saleBucketLabel(sale);
    const rows = groups.get(label) ?? [];
    rows.push(sale);
    groups.set(label, rows);
  }
  return [...groups.entries()]
    .map(([label, rows]) => ({
      label,
      sales: [...rows].sort((a, b) => a.paidAt.localeCompare(b.paidAt))
    }))
    .sort((a, b) => b.sales.length - a.sales.length || a.label.localeCompare(b.label));
}

export function chartableBuckets(sales: CompletedSale[]) {
  return groupSales(sales).filter((bucket) => bucket.sales.length >= 3);
}
