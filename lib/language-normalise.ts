const ALIASES: Record<string, string> = {
  en: "English",
  eng: "English",
  english: "English",
  ja: "Japanese",
  jp: "Japanese",
  jpn: "Japanese",
  japanese: "Japanese",
  ko: "Korean",
  kor: "Korean",
  korean: "Korean",
  fr: "French",
  fra: "French",
  french: "French",
  de: "German",
  deu: "German",
  ger: "German",
  german: "German",
  es: "Spanish",
  spa: "Spanish",
  spanish: "Spanish",
  it: "Italian",
  ita: "Italian",
  italian: "Italian",
  pt: "Portuguese",
  por: "Portuguese",
  portuguese: "Portuguese",
  "brazilian portuguese": "Portuguese",
  "portuguese (brazil)": "Portuguese",
  "portuguese (brazilian)": "Portuguese",
  id: "Indonesian",
  ind: "Indonesian",
  indonesian: "Indonesian",
  th: "Thai",
  tha: "Thai",
  thai: "Thai",
  "zh-cn": "Simplified Chinese",
  "zh-hans": "Simplified Chinese",
  "simplified chinese": "Simplified Chinese",
  "chinese simplified": "Simplified Chinese",
  "zh-tw": "Traditional Chinese",
  "zh-hk": "Traditional Chinese",
  "zh-hant": "Traditional Chinese",
  "traditional chinese": "Traditional Chinese",
  "chinese traditional": "Traditional Chinese"
};

const PROVIDER_CODES: Record<string, string> = {
  en: "English",
  ja: "Japanese",
  ko: "Korean",
  fr: "French",
  de: "German",
  es: "Spanish",
  it: "Italian",
  pt: "Portuguese",
  id: "Indonesian",
  th: "Thai",
  "zh-cn": "Simplified Chinese",
  "zh-tw": "Traditional Chinese"
};

/** Blank, whitespace, and unrecognised text stay unknown. Simplified and Traditional Chinese are not guessed from "Chinese". */
export function normaliseLanguage(value: string | null | undefined) {
  const text = (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) return null;
  return ALIASES[text] ?? null;
}

export function languageLabel(value: string | null | undefined) {
  return normaliseLanguage(value) ?? ((value ?? "").trim() || null);
}

const SCRYFALL_CODES: Record<string, string> = {
  en: "English",
  ja: "Japanese",
  ko: "Korean",
  fr: "French",
  de: "German",
  es: "Spanish",
  it: "Italian",
  pt: "Portuguese",
  zhs: "Simplified Chinese",
  zht: "Traditional Chinese"
};

/** A provider id names the language. tcgdex:zh:, scryfall:ph:, and an unknown code stay unknown. */
export function providerLanguage(source: string | null | undefined, sourceId: string | null | undefined) {
  if (!sourceId) return null;
  if (source === "tcgdex" && sourceId.startsWith("tcgdex:")) {
    const code = sourceId.slice("tcgdex:".length).split(":")[0] ?? "";
    return PROVIDER_CODES[code] ?? null;
  }
  if (source === "scryfall" && sourceId.startsWith("scryfall:")) {
    const code = sourceId.slice("scryfall:".length).split(":")[0] ?? "";
    return SCRYFALL_CODES[code] ?? null;
  }
  return null;
}
