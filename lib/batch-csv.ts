import { SALE_GAMES, languagesFor } from "@/lib/catalog";
import { MAX_CARD_PENCE } from "@/lib/commission";
import { GRADERS, GRADES, gradeLabel } from "@/lib/grades";

export type BatchCard = {
  name: string;
  game: string;
  set_name: string;
  card_number: string;
  rarity: string;
  condition: string;
  grader: string | null;
  grade: string | null;
  cert_number: string | null;
  price_pence: number;
  stock: number;
  image_url: string | null;
  back_image_url: string | null;
  language: string | null;
  sku: string | null;
};

export type BatchIssue = { row: number; message: string };

const NAME_KEYS = ["productname", "cardname", "title", "name", "card", "itemtitle"];
const GAME_KEYS = ["productline", "game", "sport"];
const SET_KEYS = ["setname", "set", "expansion", "edition"];
const NUMBER_KEYS = ["cardnumber", "collectornumber", "number", "cardno"];
const RARITY_KEYS = ["rarity"];
const CONDITION_KEYS = ["cardcondition", "condition"];
const PRICE_KEYS = ["tcgmarketplaceprice", "price", "startprice", "buyitnowprice", "variantprice", "listingprice"];
const STOCK_KEYS = ["addtoquantity", "quantity", "qty", "stock", "variantinventoryqty", "totalquantity"];
const IMAGE_KEYS = ["picurl", "photourl", "pictureurl", "imageurl", "imagesrc", "imageurl1", "frontimage", "image1", "image"];
const BACK_KEYS = ["imageurl2", "backimageurl", "backimage", "image2"];
const GRADER_KEYS = ["grader", "gradingcompany"];
const GRADE_KEYS = ["grade"];
const CERT_KEYS = ["certnumber", "certificatenumber", "certificationnumber", "cert"];
const LANGUAGE_KEYS = ["language", "cardlanguage", "lang"];
const SKU_KEYS = ["sku", "customlabel", "sellersku", "itemsku", "productsku", "variantsku", "inventorysku"];

function normHeader(value: string) {
  return value.trim().toLowerCase().replace(/^\*/, "").replace(/^c:/, "").replace(/[^a-z0-9]/g, "");
}

function detectDelimiter(text: string) {
  const line = text.split(/\r?\n/).find((entry) => entry.trim() && !entry.trim().startsWith("#")) ?? "";
  const counts: [string, number][] = [
    [",", line.split(",").length],
    [";", line.split(";").length],
    ["\t", line.split("\t").length]
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}

export function parseCsv(text: string) {
  const source = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === "\"" && source[i + 1] === "\"") {
        cell += "\"";
        i += 1;
      } else if (char === "\"") {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === "\"") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function columns(headers: string[], keys: string[]) {
  return keys.flatMap((key) => {
    const index = headers.indexOf(key);
    return index >= 0 ? [index] : [];
  });
}

function firstFilled(row: string[], indexes: number[]) {
  for (const index of indexes) {
    const value = (row[index] ?? "").trim();
    if (value) return value;
  }
  return "";
}

const GAME_RULES: [RegExp, string][] = [
  [/pokemon|pokémon/, "Pokémon"],
  [/american football|\bnfl\b/, "American Football"],
  [/australian football|\bafl\b/, "Australian Football"],
  [/ice hockey|\bnhl\b|\bhockey\b/, "Ice Hockey"],
  [/formula\s*1|formula one|\bf1\b/, "Formula 1"],
  [/\bufc\b|\bmma\b/, "UFC"],
  [/wrestling|\bwwe\b/, "Wrestling"],
  [/boxing/, "Boxing"],
  [/basketball|\bnba\b/, "Basketball"],
  [/baseball|\bmlb\b/, "Baseball"],
  [/cricket/, "Cricket"],
  [/rugby/, "Rugby"],
  [/golf|\bpga\b/, "Golf"],
  [/tennis/, "Tennis"],
  [/nascar|motogp|indycar|motorsport/, "Motorsport"],
  [/multi-?sport|olympics/, "Multi-Sport"],
  [/soccer|\bfootball\b|premier league/, "Football"],
  [/rush duel/, "Yu-Gi-Oh! Rush Duel"],
  [/one piece carddass/, "One Piece Carddass"],
  [/gundam arsenal/, "Gundam Arsenal Base"],
  [/naruto kayou/, "Naruto Kayou"],
  [/naruto mythos/, "Naruto Mythos"],
  [/naruto ccg/, "Naruto CCG (2006-2013)"],
  [/kayou demon|demon slayer/, "Kayou Demon Slayer"],
  [/k-?pop demon/, "KPop Demon Hunters"],
  [/my little pony/, "My Little Pony Kayou"],
  [/magic|gathering|\bmtg\b/, "Magic: The Gathering"],
  [/yugioh|yu-gi-oh|yu gi oh/, "Yu-Gi-Oh!"],
  [/one piece/, "One Piece"],
  [/lorcana/, "Lorcana"],
  [/digimon/, "Digimon"],
  [/dragon ball/, "Dragon Ball Super"],
  [/flesh and blood|\bfab\b/, "Flesh and Blood"],
  [/star wars/, "Star Wars Unlimited"],
  [/weiss|weiß/, "Weiss Schwarz"],
  [/union arena/, "Union Arena"],
  [/riftbound/, "Riftbound"],
  [/gundam/, "Gundam"],
  [/final fantasy/, "Final Fantasy"],
  [/metazoo/, "MetaZoo"],
  [/elestrals/, "Elestrals"],
  [/vanguard/, "Cardfight!! Vanguard"],
  [/bakugan/, "Bakugan"],
  [/akora/, "Akora"],
  [/munchkin/, "Munchkin"],
  [/exodus/, "Exodus"],
  [/dragoborne/, "Dragoborne"],
  [/dice masters/, "Dice Masters"],
  [/chrono clash/, "Chrono Clash System"],
  [/battle spirits/, "Battle Spirits Saga"],
  [/argent saga/, "Argent Saga"],
  [/alpha clash/, "Alpha Clash"],
  [/zombie world/, "Zombie World Order"],
  [/warcraft/, "World of Warcraft"],
  [/wixoss/, "WIXOSS"],
  [/warhammer/, "Warhammer"],
  [/universus|uni versus/, "Universus"],
  [/transformers/, "Transformers"],
  [/caster chronicles/, "The Caster Chronicles"],
  [/sorcery/, "Sorcery"],
  [/shadowverse/, "Shadowverse"],
  [/metax/, "MetaX"],
  [/lightseeker/, "Lightseeker"],
  [/kryptik/, "Kryptik"],
  [/hololive/, "Hololive"],
  [/grand archive/, "Grand Archive"],
  [/godzilla/, "Godzilla"],
  [/gate ruler/, "Gate Ruler"],
  [/buddyfight/, "Future Card Buddyfight"],
  [/force of will/, "Force of Will"],
  [/\bvibe\b/, "Vibe TCG"],
  [/palworld/, "Palworld"],
  [/austin powers/, "Austin Powers CCG"],
  [/cyberpunk/, "Cyberpunk TCG"]
];

function mapGame(value: string, fallback: string) {
  const text = value.toLowerCase();
  if (!text || /^\d+$/.test(text)) return fallback;
  for (const [pattern, game] of GAME_RULES) {
    if (pattern.test(text)) return game;
  }
  const known = SALE_GAMES.find((game) => game.toLowerCase() === text);
  return known ?? "Other";
}

function pokemonNote(value: string) {
  const text = value.toLowerCase();
  if (/misprint|error card/.test(text)) return "Misprint/Error card";
  if (/off[\s-]?cent(?:re|er)|\boc\b/.test(text)) return "Off Centre (OC)";
  return "";
}

function mapCondition(value: string, game: string) {
  const text = value.toLowerCase().replace(/[()]/g, " ");
  if (!text.trim()) return "";
  const note = game === "Pokémon" ? pokemonNote(value) : "";
  const wear = /\b(dmg|damaged|poor)\b/.test(text) ? "Damaged (DMG)"
    : /\b(heavily played|heavilyplayed)\b/.test(text) || /\bhp\b/.test(text) ? "Heavily Played (HP)"
    : /\b(moderately played|moderatelyplayed)\b/.test(text) || /\bmp\b/.test(text) || /\bgood\b/.test(text) ? "Moderately Played (MP)"
    : /\b(lightly played|lightlyplayed|excellent)\b/.test(text) || /\blp\b/.test(text) ? "Lightly Played (LP)"
    : /\b(near mint|nearmint)\b/.test(text) || /\bnm\b/.test(text) || /\bmint\b/.test(text) || text.trim() === "new" ? "Near Mint (NM)"
    : /\bplayed\b/.test(text) ? "Heavily Played (HP)"
    : "";
  if (note && !wear) return note;
  return wear;
}

function mapLanguage(value: string, gameText: string, fallbackGame: string, fallbackLanguage: string) {
  const game = mapGame(gameText, fallbackGame);
  const options = languagesFor(game);
  if (!options.length) return null;
  const blob = `${value} ${gameText}`.toLowerCase();
  const fromText = /french/.test(blob) ? "French"
    : /german/.test(blob) ? "German"
    : /chinese/.test(blob) ? "Chinese"
    : /korean/.test(blob) ? "Korean"
    : /japan/.test(blob) ? "Japanese"
    : /english/.test(blob) ? "English"
    : "";
  if (fromText && options.includes(fromText)) return fromText;
  if (options.includes(fallbackLanguage)) return fallbackLanguage;
  return options[0];
}

function pricePence(value: string) {
  const cleaned = value.trim().replace(/[£$€,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,4})?$/.test(cleaned)) return null;
  const pence = Math.round(Number(cleaned) * 100);
  if (!Number.isSafeInteger(pence) || pence <= 0 || pence > 999999900) return null;
  return pence;
}

function cleanSku(value: string) {
  const sku = value.trim().slice(0, 40);
  if (!sku || !/^[\w .\-/]{1,40}$/.test(sku)) return null;
  return sku;
}

function photoLink(value: string) {
  const links = value.split("|").map((part) => part.trim()).filter(Boolean);
  const usable = links.flatMap((link) => {
    try {
      const url = new URL(link);
      if (url.protocol !== "https:" || link.length > 500) return [];
      return [url.toString()];
    } catch {
      return [];
    }
  });
  return { front: usable[0] ?? "", back: usable[1] ?? "" };
}

function slab(graderValue: string, gradeValue: string, conditionValue: string) {
  const combined = `${graderValue} ${gradeValue}`.trim() || conditionValue;
  const match = combined.match(/\b(PSA|BGS|CGC|ACE|SGC|TAG)\s*(10|9\.5|9|8\.5|8|7\.5|7|6\.5|6|5\.5|5|4|3|2|1)\b/i);
  if (!match) return null;
  const grader = match[1].toUpperCase();
  const grade = match[2];
  if (!GRADERS.includes(grader as (typeof GRADERS)[number]) || !GRADES.includes(grade as (typeof GRADES)[number])) return null;
  return { grader, grade };
}

export function parseBatchCsv(text: string, fallbackGame: string, fallbackLanguage = "English") {
  const gameDefault = mapGame(fallbackGame, "Pokémon");
  const table = parseCsv(text);
  let headerIndex = -1;
  let headers: string[] = [];
  for (let i = 0; i < Math.min(table.length, 30); i += 1) {
    const candidate = table[i].map(normHeader);
    if (columns(candidate, NAME_KEYS).length && columns(candidate, PRICE_KEYS).length) {
      headerIndex = i;
      headers = candidate;
      break;
    }
  }
  if (headerIndex < 0) {
    return { cards: [] as BatchCard[], issues: [{ row: 1, message: "This file needs a header row with a card name and a price. Export Basic, eBay, TCGplayer, Shopify and Whatnot files all have one." }] };
  }

  const nameAt = columns(headers, NAME_KEYS);
  const gameAt = columns(headers, GAME_KEYS);
  const setAt = columns(headers, SET_KEYS);
  const numberAt = columns(headers, NUMBER_KEYS);
  const rarityAt = columns(headers, RARITY_KEYS);
  const conditionAt = columns(headers, CONDITION_KEYS);
  const priceAt = columns(headers, PRICE_KEYS);
  const stockAt = columns(headers, STOCK_KEYS);
  const imageAt = columns(headers, IMAGE_KEYS);
  const backAt = columns(headers, BACK_KEYS);
  const graderAt = columns(headers, GRADER_KEYS);
  const gradeAt = columns(headers, GRADE_KEYS);
  const certAt = columns(headers, CERT_KEYS);
  const languageAt = columns(headers, LANGUAGE_KEYS);
  const skuAt = columns(headers, SKU_KEYS);
  const cards: BatchCard[] = [];
  const issues: BatchIssue[] = [];

  if (!imageAt.length && !backAt.length) {
    return { cards, issues: [{ row: headerIndex + 1, message: "This file has no photo column. Use Card Uploader’s Export Basic, eBay or Shopify file, which includes the photo link." }] };
  }

  for (let i = headerIndex + 1; i < table.length; i += 1) {
    const row = table[i];
    const line = i + 1;
    const name = firstFilled(row, nameAt);
    const photos = photoLink(firstFilled(row, imageAt));
    const extraBack = photoLink(firstFilled(row, backAt)).front;
    if (!name && (photos.front || extraBack) && cards.length) {
      const previous = cards[cards.length - 1];
      if (!previous.back_image_url) previous.back_image_url = photos.front || extraBack;
      continue;
    }
    if (!name) continue;
    const pence = pricePence(firstFilled(row, priceAt));
    if (!pence) {
      issues.push({ row: line, message: `${name} has no price in pounds.` });
      continue;
    }
    if (pence > MAX_CARD_PENCE) {
      issues.push({ row: line, message: `${name} is over £2,500, so that card was left out. The other cards in the file are still listed.` });
      continue;
    }
    const front = photos.front;
    if (!front) {
      issues.push({ row: line, message: `${name} has no front photo link.` });
      continue;
    }
    const rawStock = firstFilled(row, stockAt);
    let stock = rawStock ? Math.floor(Number(rawStock)) : 1;
    if (!Number.isFinite(stock) || stock < 1) {
      issues.push({ row: line, message: `${name} has no quantity.` });
      continue;
    }
    if (stock > 99) {
      stock = 99;
      issues.push({ row: line, message: `${name} was listed with 99 copies. A listing holds at most 99.` });
    }
    const game = mapGame(firstFilled(row, gameAt), gameDefault);
    const conditionText = firstFilled(row, conditionAt);
    const graded = slab(firstFilled(row, graderAt), firstFilled(row, gradeAt), conditionText);
    const note = game === "Pokémon" ? pokemonNote(conditionText) : "";
    const condition = graded
      ? `${gradeLabel(graded.grader, graded.grade)}${note ? ` · ${note}` : ""}`
      : mapCondition(conditionText, game) || (!conditionAt.length ? "Near Mint (NM)" : "");
    if (!condition) {
      issues.push({ row: line, message: `${name} has a condition this shop does not use.` });
      continue;
    }
    const cert = firstFilled(row, certAt).replace(/\s/g, "");
    const rawSku = firstFilled(row, skuAt);
    const sku = cleanSku(rawSku);
    if (rawSku && !sku) issues.push({ row: line, message: `${name} has a SKU this shop cannot store, so it was listed without one.` });
    cards.push({
      name: name.slice(0, 120),
      game,
      set_name: (firstFilled(row, setAt) || "Unknown set").slice(0, 120),
      card_number: firstFilled(row, numberAt).slice(0, 40),
      rarity: firstFilled(row, rarityAt).slice(0, 40),
      condition,
      grader: graded?.grader ?? null,
      grade: graded?.grade ?? null,
      cert_number: cert && /^[A-Za-z0-9-]{4,24}$/.test(cert) ? cert : null,
      price_pence: pence,
      stock: graded ? 1 : stock,
      image_url: front,
      back_image_url: extraBack || photos.back || null,
      language: mapLanguage(firstFilled(row, languageAt), firstFilled(row, gameAt), gameDefault, fallbackLanguage),
      sku
    });
  }

  return { cards, issues };
}

export function applyTypedSku(cards: BatchCard[], typed: string, mode: "each" | "same" | "none" = "each") {
  if (mode === "none") return { cards: cards.map((card) => ({ ...card, sku: null })), error: "", shared: false };
  const raw = typed.trim();
  if (!raw) return { cards, error: "", shared: false };
  const sku = cleanSku(raw);
  if (!sku) return { cards, error: "Use letters, numbers, spaces, dots, hyphens or slashes for the SKU.", shared: false };
  if (mode === "same") return { cards: cards.map((card) => ({ ...card, sku })), error: "", shared: true };
  const used = new Set(cards.flatMap((card) => card.sku ? [card.sku] : []));
  let spare = 2;
  const nextSku = () => {
    if (!used.has(sku)) {
      used.add(sku);
      return sku;
    }
    while (spare < 1000) {
      const suffix = `-${spare}`;
      const value = `${sku.slice(0, 40 - suffix.length)}${suffix}`;
      spare += 1;
      if (!used.has(value)) {
        used.add(value);
        return value;
      }
    }
    return "";
  };
  const assigned = cards.map((card) => {
    if (card.sku) return card;
    const value = nextSku();
    return value ? { ...card, sku: value } : card;
  });
  if (assigned.some((card, index) => !cards[index].sku && !card.sku)) {
    return { cards, error: "That SKU cannot be given to every card in this file.", shared: false };
  }
  return { cards: assigned, error: "", shared: false };
}
