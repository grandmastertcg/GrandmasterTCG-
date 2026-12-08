import { normaliseLanguage } from "./language-normalise";

/**
 * TCGdex path codes checked against https://api.tcgdex.net/v2/{code}/sets on 7 December 2026.
 * `pt` is the Brazilian paper-card catalogue. `pt-br` is Pokémon TCG Pocket and is not listed here.
 * `pt-pt` returned no sets. `zh-hans` and `zh-hant` are not API codes; the API uses `zh-cn` and `zh-tw`.
 */
export const TCGDEX_LANGUAGES = [
  { code: "en", language: "English" },
  { code: "ja", language: "Japanese" },
  { code: "zh-tw", language: "Traditional Chinese" },
  { code: "zh-cn", language: "Simplified Chinese" },
  { code: "ko", language: "Korean" },
  { code: "fr", language: "French" },
  { code: "de", language: "German" },
  { code: "es", language: "Spanish" },
  { code: "it", language: "Italian" },
  { code: "pt", language: "Portuguese" },
  { code: "id", language: "Indonesian" },
  { code: "th", language: "Thai" }
] as const;

export type TcgdexCode = (typeof TCGDEX_LANGUAGES)[number]["code"];

export function tcgdexLanguage(code: string | null | undefined) {
  return TCGDEX_LANGUAGES.find((item) => item.code === code)?.language ?? null;
}

/** A blank language stays on the English endpoint for the existing seller search. An unknown language, including "Chinese", returns null and must not fall back to English. */
export function tcgdexCode(language: string | null | undefined, blankMeansEnglish = false) {
  if (!(language ?? "").trim()) return blankMeansEnglish ? "en" : null;
  const canonical = normaliseLanguage(language);
  if (!canonical) return null;
  return TCGDEX_LANGUAGES.find((item) => item.language === canonical)?.code ?? null;
}
