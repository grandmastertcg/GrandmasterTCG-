/** Text placed inside a PostgREST filter. Commas and wildcards are removed so the filter cannot gain extra clauses. */
export function marketplaceQuery(value: string) {
  return value.replace(/[%_*,()\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
}

export function spreadsheetFormula(value: string) {
  const text = value.replace(/^\uFEFF/, "");
  return /^[=+\-@]/.test(text.trim()) || /^[\t\r]/.test(text);
}
