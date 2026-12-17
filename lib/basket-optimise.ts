import { MAX_CARD_PENCE } from "@/lib/commission";
import { saleCondition } from "@/lib/catalog";
import { normaliseLanguage } from "@/lib/language-normalise";
import { isSealedCondition } from "@/lib/sealed";
import { bundleSize, parcelQuote, type PackedItem, type ParcelCard } from "@/lib/shipping";

/** A wider search stops and says the result is not guaranteed. */
export const OPTIMISE_OFFER_CAP = 12;
export const OPTIMISE_NODE_CAP = 100_000;
export const OPTIMISE_PLAN_CAP = 24;
export const OPTIMISE_EXACT_DEMANDS = 12;
export const OPTIMISE_EXACT_PLANS = 20_000;

const CONDITION_RANK = ["Near Mint (NM)", "Lightly Played (LP)", "Moderately Played (MP)", "Heavily Played (HP)", "Damaged (DMG)"];

export type BasketGoal = "cost" | "deliveries";

export type BasketPreferences = {
  goal?: BasketGoal;
  minimumCondition?: string | null;
  preferredSellerIds?: string[];
  /** Cards from one seller, excluding postage. Zero or missing leaves the basket unchanged. */
  minimumCardPence?: number | null;
  /** Remaining card room for a seller. Missing leaves the basket unchanged. */
  sellerCardLimits?: ReadonlyMap<string, number> | null;
};

export type RequestedCard = {
  id: string;
  game: string | null;
  setName: string | null;
  cardNumber: string | null;
  language: string | null;
  condition: string | null;
  edition: string | null;
  finish: string | null;
  productType: string | null;
  grader: string | null;
  grade: string | null;
  bundleSize: number | null;
  catalogueId: string | null;
  sealedProductId?: string | null;
  catalogueVerified: boolean;
};

export type OptimiseOffer = {
  productId: string;
  sellerId: string;
  sellerName: string;
  name: string;
  quantity: number;
  unitPricePence: number;
  stock: number;
  graded: boolean;
  cardsInListing: number;
  postageSize: string | null;
  condition: string;
  language: string;
  imageUrl: string | null;
  backImageUrl: string | null;
  pack?: PackedItem | null;
  replacesProductId?: string;
};

export type OptimiseDemand = {
  quantity: number;
  currentProductId: string;
  offers: OptimiseOffer[];
};

export type PricedParcel = {
  sellerName: string;
  label: string;
  pence: number;
};

export type PricedBasket = {
  cardPence: number;
  postagePence: number;
  totalPence: number;
  sellerCount: number;
  parcels: PricedParcel[];
  /** The package is outside the postage this shop already prices. */
  unpriced?: boolean;
};

export type PlanItem = {
  productId: string;
  quantity: number;
  name: string;
  sellerId: string;
  sellerName: string;
  unitPricePence: number;
  condition: string;
  language: string;
  imageUrl: string | null;
  backImageUrl: string | null;
  replacesProductId: string;
};

export type OptimisePlan = {
  quote: PricedBasket;
  items: PlanItem[];
  optimal: boolean;
  reason: string;
};

export type SeenListing = {
  productId: string;
  pricePence: number;
  stock: number;
  active: boolean;
  paused: boolean;
  away: boolean;
};

export type BasketLineRef = {
  productId: string;
  quantity: number;
};

function fold(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function present(value: string | null | undefined) {
  return fold(value).length > 0;
}

function sameLanguage(left: string | null | undefined, right: string | null | undefined) {
  const wanted = normaliseLanguage(left);
  const offered = normaliseLanguage(right);
  if (wanted && offered) return wanted === offered;
  return fold(left) === fold(right);
}

export function conditionRank(value: string | null | undefined) {
  const named = saleCondition(value);
  const index = named ? CONDITION_RANK.indexOf(named) : -1;
  return index >= 0 ? index : null;
}

/** A blank finish, edition, or printing is not a match. A graded slab and an unverified catalogue link stay on the chosen listing. */
export function sameRequestedCard(wanted: RequestedCard, offered: RequestedCard, minimumCondition?: string | null) {
  if (wanted.id === offered.id) return true;
  const wantedSealed = isSealedCondition(wanted.condition);
  const offeredSealed = isSealedCondition(offered.condition);
  if (wantedSealed || offeredSealed) {
    if (!wantedSealed || !offeredSealed || wanted.condition !== offered.condition) return false;
    if (!wanted.sealedProductId || wanted.sealedProductId !== offered.sealedProductId) return false;
    return sameLanguage(wanted.language, offered.language) && bundleSize(wanted.bundleSize) === bundleSize(offered.bundleSize);
  }
  if (bundleSize(wanted.bundleSize) !== bundleSize(offered.bundleSize)) return false;
  if (!sameLanguage(wanted.language, offered.language)) return false;
  if (!conditionAllowed(wanted.condition, offered.condition, minimumCondition)) return false;
  if (fold(wanted.grader) || fold(offered.grader) || fold(wanted.grade) || fold(offered.grade)) return false;
  if (saleCondition(wanted.condition) == null || saleCondition(offered.condition) == null) return false;
  if (wanted.catalogueVerified && offered.catalogueVerified) {
    if (!wanted.catalogueId || wanted.catalogueId !== offered.catalogueId) return false;
    if (present(wanted.finish) && present(offered.finish) && fold(wanted.finish) !== fold(offered.finish)) return false;
    if (present(wanted.edition) && present(offered.edition) && fold(wanted.edition) !== fold(offered.edition)) return false;
    if (present(wanted.productType) && present(offered.productType) && fold(wanted.productType) !== fold(offered.productType)) return false;
    return true;
  }
  if (!wanted.catalogueVerified || !offered.catalogueVerified) {
    if (wanted.catalogueId || offered.catalogueId) return false;
  }
  const fields: (keyof RequestedCard)[] = ["game", "setName", "cardNumber", "edition", "finish", "productType"];
  for (const field of fields) {
    const left = wanted[field];
    const right = offered[field];
    if (typeof left !== "string" || typeof right !== "string" || !present(left) || !present(right) || fold(left) !== fold(right)) return false;
  }
  return true;
}

function conditionAllowed(wanted: string | null, offered: string | null, minimumCondition?: string | null) {
  if (fold(wanted) === fold(offered)) return true;
  const wantedRank = conditionRank(wanted);
  const offeredRank = conditionRank(offered);
  const minimumRank = conditionRank(minimumCondition);
  if (wantedRank == null || offeredRank == null || minimumRank == null) return false;
  return offeredRank <= wantedRank && offeredRank <= minimumRank;
}

/** Cards plus one parcelQuote per seller. This is the only postage path. */
export function quoteLines(lines: OptimiseOffer[]): PricedBasket {
  const groups = new Map<string, { sellerName: string; cards: ParcelCard[] }>();
  let cardPence = 0;
  for (const line of lines) {
    cardPence += line.unitPricePence * line.quantity;
    const key = line.sellerId || "shop";
    const group = groups.get(key) ?? { sellerName: line.sellerName || "GrandmasterTCG", cards: [] as ParcelCard[] };
    group.cards.push({
      postageSize: line.postageSize,
      quantity: line.quantity,
      unitPricePence: line.unitPricePence,
      graded: line.graded,
      cardsInListing: line.cardsInListing,
      pack: line.pack
    });
    groups.set(key, group);
  }
  const parcels = [...groups.values()].map((group) => {
    const quote = parcelQuote(group.cards);
    return { sellerName: group.sellerName, label: quote.label, pence: quote.outside ? 0 : quote.pence, outside: quote.outside === true };
  });
  const unpriced = parcels.some((parcel) => parcel.outside);
  const postagePence = unpriced ? 0 : parcels.reduce((sum, parcel) => sum + parcel.pence, 0);
  return { cardPence, postagePence, totalPence: cardPence + postagePence, sellerCount: groups.size, parcels: parcels.map(({ outside: _outside, ...parcel }) => parcel), unpriced };
}

export function sellerCardsWithinCover(lines: Pick<OptimiseOffer, "sellerId" | "unitPricePence" | "quantity">[]) {
  const totals = new Map<string, number>();
  for (const line of lines) {
    const key = line.sellerId || "shop";
    totals.set(key, (totals.get(key) ?? 0) + line.unitPricePence * line.quantity);
  }
  return [...totals.values()].every((pence) => pence <= MAX_CARD_PENCE);
}

export function sameBasketContents(left: BasketLineRef[], right: BasketLineRef[]) {
  const key = (items: BasketLineRef[]) => items.map((item) => `${item.productId}:${item.quantity}`).sort().join("|");
  return key(left) === key(right);
}

export function listingsStillMatch(seen: SeenListing[], fresh: SeenListing[]) {
  if (seen.length !== fresh.length) return false;
  const next = new Map(fresh.map((row) => [row.productId, row]));
  return seen.every((row) => {
    const current = next.get(row.productId);
    return Boolean(current
      && current.pricePence === row.pricePence
      && current.stock === row.stock
      && current.active === row.active
      && current.paused === row.paused
      && current.away === row.away);
  });
}

export function compareBaskets(current: PricedBasket, best: PricedBasket) {
  const savingPence = current.totalPence - best.totalPence;
  const savingPercent = current.totalPence > 0 && savingPence > 0 ? Math.round((savingPence * 1000) / current.totalPence) / 10 : 0;
  return { savingPence, savingPercent };
}

type Take = { offerIndex: number; quantity: number };
type SupplyPlan = { takes: Take[] };

function limitedOffers(demand: OptimiseDemand, sellerIds: Set<string>, preferred: Set<string>) {
  const current = demand.offers.find((offer) => offer.productId === demand.currentProductId);
  const rest = demand.offers.filter((offer) => offer.productId !== demand.currentProductId);
  const kept = new Map<string, OptimiseOffer>();
  if (current) kept.set(current.productId, current);
  for (const offer of rest) {
    if (sellerIds.has(offer.sellerId) || preferred.has(offer.sellerId)) kept.set(offer.productId, offer);
  }
  const cheapest = [...rest].sort((left, right) => left.unitPricePence - right.unitPricePence || left.productId.localeCompare(right.productId));
  for (const offer of cheapest) {
    if (kept.size >= OPTIMISE_OFFER_CAP) break;
    kept.set(offer.productId, offer);
  }
  return { offers: [...kept.values()], truncated: kept.size < demand.offers.length };
}

function enumeratePlans(offers: OptimiseOffer[], quantity: number) {
  const plans: SupplyPlan[] = [];
  let exhaustive = true;
  function walk(index: number, remaining: number, takes: Take[]) {
    if (plans.length >= OPTIMISE_PLAN_CAP) {
      exhaustive = false;
      return;
    }
    if (remaining === 0) {
      plans.push({ takes: takes.slice() });
      return;
    }
    if (index === offers.length) return;
    const max = Math.min(offers[index].stock, remaining);
    for (let take = max; take >= 0; take -= 1) {
      if (take > 0) takes.push({ offerIndex: index, quantity: take });
      walk(index + 1, remaining - take, takes);
      if (take > 0) takes.pop();
      if (!exhaustive) return;
    }
  }
  walk(0, quantity, []);
  return { plans, exhaustive };
}

function linesFrom(demand: OptimiseDemand, plan: SupplyPlan, used: Map<string, number>) {
  const lines: OptimiseOffer[] = [];
  for (const take of plan.takes) {
    const offer = demand.offers[take.offerIndex];
    const nextUsed = (used.get(offer.productId) ?? 0) + take.quantity;
    if (nextUsed > offer.stock) return null;
    used.set(offer.productId, nextUsed);
    lines.push({ ...offer, quantity: take.quantity });
  }
  return lines;
}

function preferredUnits(lines: OptimiseOffer[], preferred: Set<string>) {
  return lines.reduce((sum, line) => sum + (preferred.has(line.sellerId) ? line.quantity : 0), 0);
}

function meetsSellerMinimum(lines: OptimiseOffer[], minimumCardPence: number | null | undefined) {
  if (minimumCardPence == null || minimumCardPence <= 0) return true;
  const totals = new Map<string, number>();
  for (const line of lines) {
    const key = line.sellerId || "shop";
    totals.set(key, (totals.get(key) ?? 0) + line.unitPricePence * line.quantity);
  }
  return [...totals.values()].every((pence) => pence >= minimumCardPence);
}

function withinSellerCardLimits(lines: OptimiseOffer[], limits: ReadonlyMap<string, number> | null | undefined) {
  if (!limits || limits.size === 0) return true;
  const totals = new Map<string, number>();
  for (const line of lines) {
    if (!line.sellerId) continue;
    totals.set(line.sellerId, (totals.get(line.sellerId) ?? 0) + line.unitPricePence * line.quantity);
  }
  for (const [seller, pence] of totals) {
    const cap = limits.get(seller);
    if (cap != null && pence > cap) return false;
  }
  return true;
}

function better(candidate: OptimiseOffer[], current: OptimiseOffer[] | null, goal: BasketGoal, preferred: Set<string>, minimumCardPence: number | null | undefined, sellerCardLimits: ReadonlyMap<string, number> | null | undefined) {
  if (!sellerCardsWithinCover(candidate) || !meetsSellerMinimum(candidate, minimumCardPence) || !withinSellerCardLimits(candidate, sellerCardLimits)) return false;
  const nextQuote = quoteLines(candidate);
  if (nextQuote.unpriced) return false;
  if (!current) return true;
  const currentQuote = quoteLines(current);
  if (currentQuote.unpriced) return true;
  if (goal === "deliveries" && nextQuote.sellerCount !== currentQuote.sellerCount) return nextQuote.sellerCount < currentQuote.sellerCount;
  if (nextQuote.totalPence !== currentQuote.totalPence) return nextQuote.totalPence < currentQuote.totalPence;
  if (nextQuote.sellerCount !== currentQuote.sellerCount) return nextQuote.sellerCount < currentQuote.sellerCount;
  return preferredUnits(candidate, preferred) > preferredUnits(current, preferred);
}

/** Wording shown to the buyer. An incomplete search is never called the guaranteed cheapest basket. */
export function describeOptimiseResult(input: { same: boolean; guaranteed: boolean; goal: BasketGoal; higherCost: boolean; fallback: string }) {
  if (!input.guaranteed) {
    return input.same
      ? "No better basket was found in the listings compared. This result is not guaranteed to be the cheapest."
      : "The listings compared were not the full set. This result is not guaranteed to be the cheapest.";
  }
  if (input.goal === "deliveries" && input.higherCost && !input.same) {
    return "Fewer sellers were found. The total is higher than the current basket. Card prices and postage are both included.";
  }
  return input.fallback;
}

function reasonFor(same: boolean, optimal: boolean, goal: BasketGoal, alternatives: number) {
  if (alternatives === 0) return "No other listing matches the game, set, collector number, language, edition, finish, condition, and bundle.";
  if (same && optimal && goal === "deliveries") return "No basket uses fewer deliveries. An equal result keeps the current listings.";
  if (same && optimal) return "No lower total was found. Card prices and postage were both counted, and an equal total keeps the current listings.";
  if (same) return "No better basket was found in the listings compared. This result is not guaranteed to be the cheapest.";
  if (optimal && goal === "deliveries") return "This is the smallest number of deliveries in the combinations compared, then the lower total.";
  if (optimal) return "Every combination of the matching listings was priced, so this is the lowest total.";
  return "The basket was too large for every combination to be priced. This result is not guaranteed to be the cheapest.";
}

function toItems(lines: OptimiseOffer[], demands: OptimiseDemand[], choice: number[] | null, plans: SupplyPlan[][]): PlanItem[] {
  if (!choice) {
    return lines.map((line) => ({
      productId: line.productId,
      quantity: line.quantity,
      name: line.name,
      sellerId: line.sellerId,
      sellerName: line.sellerName,
      unitPricePence: line.unitPricePence,
      condition: line.condition,
      language: line.language,
      imageUrl: line.imageUrl,
      backImageUrl: line.backImageUrl,
      replacesProductId: line.replacesProductId || line.productId
    }));
  }
  const items: PlanItem[] = [];
  demands.forEach((demand, index) => {
    const plan = plans[index][choice[index]];
    for (const take of plan.takes) {
      const offer = demand.offers[take.offerIndex];
      items.push({
        productId: offer.productId,
        quantity: take.quantity,
        name: offer.name,
        sellerId: offer.sellerId,
        sellerName: offer.sellerName,
        unitPricePence: offer.unitPricePence,
        condition: offer.condition,
        language: offer.language,
        imageUrl: offer.imageUrl,
        backImageUrl: offer.backImageUrl,
        replacesProductId: demand.currentProductId
      });
    }
  });
  return items;
}

/** The basket checkout can charge. An equal result keeps the buyer's current listings. */
export function optimiseDemands(demands: OptimiseDemand[], preferences: BasketPreferences = {}): OptimisePlan | null {
  if (demands.length === 0) return null;
  const goal = preferences.goal === "deliveries" ? "deliveries" : "cost";
  const minimumCardPence = preferences.minimumCardPence ?? null;
  const sellerCardLimits = preferences.sellerCardLimits ?? null;
  const preferred = new Set(preferences.preferredSellerIds ?? []);
  const currentSellerIds = new Set(demands.flatMap((demand) => {
    const current = demand.offers.find((offer) => offer.productId === demand.currentProductId);
    return current ? [current.sellerId] : [];
  }));
  let offersTruncated = false;
  const searchable = demands.map((demand) => {
    const limited = limitedOffers(demand, currentSellerIds, preferred);
    if (limited.truncated) offersTruncated = true;
    const offers = [...limited.offers].sort((left, right) => left.unitPricePence - right.unitPricePence || left.productId.localeCompare(right.productId));
    return { ...demand, offers };
  });
  const enumerated = searchable.map((demand) => enumeratePlans(demand.offers, demand.quantity));
  const planCount = enumerated.reduce((product, entry) => product * Math.max(entry.plans.length, 1), 1);
  const exhaustivePlans = enumerated.every((entry) => entry.exhaustive);
  const exact = exhaustivePlans && !offersTruncated && searchable.length <= OPTIMISE_EXACT_DEMANDS && planCount <= OPTIMISE_EXACT_PLANS;
  const alternatives = searchable.reduce((sum, demand) => sum + demand.offers.filter((offer) => offer.productId !== demand.currentProductId).length, 0);

  const best: { lines: OptimiseOffer[] | null; choice: number[] | null } = { lines: null, choice: null };
  let nodeCapHit = false;

  function consider(lines: OptimiseOffer[], choice: number[] | null) {
    if (!better(lines, best.lines, goal, preferred, minimumCardPence, sellerCardLimits)) return;
    best.lines = lines.map((line) => ({ ...line }));
    best.choice = choice ? choice.slice() : null;
  }

  if (exact) {
    const choice = searchable.map(() => 0);
    let seen = 0;
    function walk(index: number, used: Map<string, number>, assigned: OptimiseOffer[]) {
      if (nodeCapHit) return;
      if (seen++ > OPTIMISE_NODE_CAP) {
        nodeCapHit = true;
        return;
      }
      if (index === searchable.length) {
        consider(assigned, choice);
        return;
      }
      const spent = quoteLines(assigned);
      if (best.lines && !spent.unpriced) {
        const bestQuote = quoteLines(best.lines);
        if (!bestQuote.unpriced) {
          const worseDelivery = goal === "deliveries" && spent.sellerCount > bestQuote.sellerCount;
          const worseCost = goal === "cost" && spent.totalPence >= bestQuote.totalPence;
          if (worseDelivery || worseCost) return;
        }
      }
      const plans = enumerated[index].plans;
      for (let planIndex = 0; planIndex < plans.length; planIndex += 1) {
        const before = new Map(used);
        const lines = linesFrom(searchable[index], plans[planIndex], used);
        if (lines) {
          choice[index] = planIndex;
          assigned.push(...lines);
          walk(index + 1, used, assigned);
          assigned.splice(assigned.length - lines.length, lines.length);
        }
        used.clear();
        for (const [id, quantity] of before) used.set(id, quantity);
        if (nodeCapHit) return;
      }
    }
    if (searchable.every((_, index) => enumerated[index].plans.length > 0)) walk(0, new Map(), []);
  } else {
    const seeded = seedCurrent(searchable);
    if (seeded) consider(seeded, null);
    const sellerIds = [...new Set(searchable.flatMap((demand) => demand.offers.map((offer) => offer.sellerId)))].slice(0, 40);
    for (const sellerId of sellerIds) {
      const consolidated = consolidateSeller(searchable, sellerId);
      if (consolidated) consider(consolidated, null);
    }
    let working = best.lines ? best.lines.map((line) => ({ ...line })) : [];
    for (let pass = 0; pass < 3; pass += 1) {
      let moved = false;
      for (let index = 0; index < searchable.length; index += 1) {
        const demand = searchable[index];
        const rest = working.filter((line) => line.replacesProductId !== demand.currentProductId);
        for (const plan of enumerated[index].plans) {
          const used = new Map<string, number>();
          for (const line of rest) used.set(line.productId, (used.get(line.productId) ?? 0) + line.quantity);
          const lines = linesFrom(demand, plan, used);
          if (!lines) continue;
          for (const line of lines) line.replacesProductId = demand.currentProductId;
          const candidate = [...rest, ...lines];
          if (better(candidate, working.length ? working : null, goal, preferred, minimumCardPence, sellerCardLimits)) {
            working = candidate;
            consider(candidate, null);
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
  }

  if (!best.lines) return null;
  const optimal = exact && !nodeCapHit;
  const same = sameAllocation(searchable, best.lines);
  return {
    quote: quoteLines(best.lines),
    items: best.choice ? toItems([], searchable, best.choice, enumerated.map((entry) => entry.plans)) : toItems(best.lines, searchable, null, []),
    optimal,
    reason: reasonFor(same, optimal, goal, alternatives)
  };
}

function consolidateSeller(demands: OptimiseDemand[], sellerId: string) {
  const used = new Map<string, number>();
  const lines: OptimiseOffer[] = [];
  for (const demand of demands) {
    const fromSeller = demand.offers
      .filter((offer) => offer.sellerId === sellerId)
      .sort((left, right) => left.unitPricePence - right.unitPricePence || left.productId.localeCompare(right.productId));
    const current = demand.offers.find((offer) => offer.productId === demand.currentProductId) ?? null;
    const choice = fromSeller.find((offer) => (used.get(offer.productId) ?? 0) + demand.quantity <= offer.stock) ?? current;
    if (!choice) return null;
    const nextUsed = (used.get(choice.productId) ?? 0) + demand.quantity;
    if (nextUsed > choice.stock) return null;
    used.set(choice.productId, nextUsed);
    lines.push({ ...choice, quantity: demand.quantity, replacesProductId: demand.currentProductId });
  }
  return lines;
}

function seedCurrent(demands: OptimiseDemand[]) {
  const used = new Map<string, number>();
  const lines: OptimiseOffer[] = [];
  for (const demand of demands) {
    const offer = demand.offers.find((item) => item.productId === demand.currentProductId);
    if (!offer) return null;
    const nextUsed = (used.get(offer.productId) ?? 0) + demand.quantity;
    if (nextUsed > offer.stock) return null;
    used.set(offer.productId, nextUsed);
    lines.push({ ...offer, quantity: demand.quantity, replacesProductId: demand.currentProductId });
  }
  return lines;
}

function sameAllocation(demands: OptimiseDemand[], lines: OptimiseOffer[]) {
  const wanted = new Map<string, number>();
  for (const demand of demands) wanted.set(demand.currentProductId, (wanted.get(demand.currentProductId) ?? 0) + demand.quantity);
  const chosen = new Map<string, number>();
  for (const line of lines) chosen.set(line.productId, (chosen.get(line.productId) ?? 0) + line.quantity);
  if (wanted.size !== chosen.size) return false;
  for (const [id, quantity] of wanted) {
    if (chosen.get(id) !== quantity) return false;
  }
  return true;
}
