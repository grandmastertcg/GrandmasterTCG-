import { readFileSync } from "fs";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE, MAX_CARD_PENCE } from "../lib/commission";
import { compareBaskets, describeOptimiseResult, listingsStillMatch, optimiseDemands, quoteLines, sameBasketContents, sameRequestedCard, type OptimiseDemand, type OptimiseOffer, type RequestedCard } from "../lib/basket-optimise";
import { parcelQuote } from "../lib/shipping";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function card(overrides: Partial<RequestedCard> = {}): RequestedCard {
  return {
    id: "card",
    game: "Pokémon",
    setName: "Destined Rivals",
    cardNumber: "002/182",
    language: "English",
    condition: "Near Mint (NM)",
    edition: "Unlimited",
    finish: "Non-holo",
    productType: "single",
    grader: null,
    grade: null,
    bundleSize: 1,
    catalogueId: null,
    catalogueVerified: false,
    ...overrides
  };
}

function offer(overrides: Partial<OptimiseOffer> = {}): OptimiseOffer {
  return {
    productId: "p",
    sellerId: "seller",
    sellerName: "Seller",
    name: "Yanma",
    quantity: 1,
    unitPricePence: 100,
    stock: 4,
    graded: false,
    cardsInListing: 1,
    postageSize: null,
    condition: "Near Mint (NM)",
    language: "English",
    imageUrl: null,
    backImageUrl: null,
    ...overrides
  };
}

const raw = card();
assert(sameRequestedCard(raw, card({ id: "other" })), "Another raw copy of the same card can replace it.");
assert(sameRequestedCard(raw, card({ id: "other", language: "en" })), "An English code matches the English name.");
assert(!sameRequestedCard(raw, card({ id: "other", language: "Japanese" })), "A Japanese copy does not replace an English card.");
assert(!sameRequestedCard(raw, card({ id: "other", language: "Simplified Chinese" })), "A Chinese copy does not replace an English card.");
assert(!sameRequestedCard(raw, card({ id: "other", language: "zh" })), "An unrecognised Chinese code does not replace an English card.");
assert(!sameRequestedCard(raw, card({ id: "other", condition: "Lightly Played (LP)" })), "A played copy does not replace a near mint copy.");
assert(!sameRequestedCard(raw, card({ id: "other", bundleSize: 10 })), "A bundle does not replace a single.");
assert(!sameRequestedCard(raw, card({ id: "graded", grader: "PSA", grade: "10" })), "A graded slab does not replace the raw card.");
assert(!sameRequestedCard(card({ id: "slab", grader: "PSA", grade: "10" }), card({ id: "other-slab", grader: "PSA", grade: "10" })), "One graded slab does not replace another.");
assert(!sameRequestedCard(card({ condition: "PSA 10" }), card({ id: "other", condition: "PSA 10" })), "A graded condition stays on the chosen listing.");
assert(!sameRequestedCard(card({ catalogueId: "printing-a", catalogueVerified: true }), card({ id: "other", catalogueId: "printing-b", catalogueVerified: true })), "A different catalogue printing does not replace this one.");
assert(!sameRequestedCard(card({ catalogueId: "printing-a" }), card({ id: "other", catalogueId: "printing-a" })), "An unverified catalogue link stays on the chosen listing.");
assert(sameRequestedCard(card({ catalogueId: "printing-a", catalogueVerified: true }), card({ id: "other", catalogueId: "printing-a", catalogueVerified: true })), "The same verified catalogue printing can replace it.");
assert(!sameRequestedCard(card({ finish: "Holofoil" }), card({ id: "other", finish: "Reverse Holofoil" })), "A reverse holographic card does not replace a holographic card.");
assert(!sameRequestedCard(card({ finish: "Non-holo" }), card({ id: "other", finish: "Holofoil" })), "A holographic card does not replace a normal card.");
assert(!sameRequestedCard(card({ edition: "1st Edition" }), card({ id: "other", edition: "Unlimited" })), "A first edition does not replace an unlimited card.");
assert(!sameRequestedCard(card({ productType: "single" }), card({ id: "other", productType: "promo" })), "A promotional card does not replace a regular card.");
assert(!sameRequestedCard(card({ finish: null }), card({ id: "other", finish: "Non-holo" })), "A missing finish is not treated as a match.");
assert(!sameRequestedCard(card({ finish: null }), card({ id: "other", finish: null })), "Two cards with a missing finish stay on their own listings.");
assert(sameRequestedCard(card({ condition: "Damaged (DMG)" }), card({ id: "other", condition: "Lightly Played (LP)" }), "Lightly Played (LP)"), "A better condition can replace a worse one when the buyer asks for it.");
assert(!sameRequestedCard(card({ condition: "Near Mint (NM)" }), card({ id: "other", condition: "Lightly Played (LP)" }), "Damaged (DMG)"), "A worse condition never replaces a better one.");
assert(sameBasketContents([{ productId: "a", quantity: 1 }, { productId: "b", quantity: 2 }], [{ productId: "b", quantity: 2 }, { productId: "a", quantity: 1 }]), "The same basket matches in any order.");
assert(!sameBasketContents([{ productId: "a", quantity: 1 }], [{ productId: "a", quantity: 2 }]), "A changed quantity is a different basket.");
assert(!listingsStillMatch(
  [{ productId: "a", pricePence: 100, stock: 2, active: true, paused: false, away: false }],
  [{ productId: "a", pricePence: 90, stock: 2, active: true, paused: false, away: false }]
), "A changed price fails the recheck.");

const dearYanma = offer({ productId: "yanma-a", sellerId: "a", sellerName: "Shop A", unitPricePence: 200 });
const dearPikachu = offer({ productId: "pikachu-a", sellerId: "a", sellerName: "Shop A", name: "Pikachu", unitPricePence: 200 });
const cheapYanma = offer({ productId: "yanma-b", sellerId: "b", sellerName: "Shop B", unitPricePence: 50 });
const split = optimiseDemands([
  { quantity: 1, currentProductId: "yanma-b", offers: [cheapYanma, dearYanma] },
  { quantity: 1, currentProductId: "pikachu-a", offers: [dearPikachu] }
]);
assert(split !== null && split.items.every((item) => item.sellerName === "Shop A"), "Both cards move to the seller who can post them together.");
assert(split !== null && split.items.map((item) => item.productId).sort().join(",") === "pikachu-a,yanma-a", "The dearer Yanma is chosen because one parcel costs less.");
const splitPostage = parcelQuote([
  { quantity: 1, unitPricePence: 200, graded: false, cardsInListing: 1 },
  { quantity: 1, unitPricePence: 200, graded: false, cardsInListing: 1 }
]).pence;
assert(split !== null && split.quote.postagePence === splitPostage && split.quote.totalPence === 400 + splitPostage, "The combined total uses parcelQuote for that seller.");
assert(split !== null && split.quote.totalPence < quoteLines([cheapYanma, dearPikachu]).totalPence, "Two cheap parcels cost more than one dearer parcel.");

const single = optimiseDemands([
  { quantity: 1, currentProductId: "yanma-a", offers: [dearYanma, cheapYanma] }
]);
assert(single !== null && single.items[0].productId === "yanma-b", "One card uses the cheaper seller when postage does not change.");
assert(single !== null && single.quote.postagePence === parcelQuote([{ quantity: 1, unitPricePence: 50, graded: false, cardsInListing: 1 }]).pence, "A single card uses the same postage as checkout.");

const tied = optimiseDemands([
  {
    quantity: 1,
    currentProductId: "yanma-a",
    offers: [dearYanma, offer({ productId: "yanma-c", sellerId: "c", sellerName: "Shop C", unitPricePence: 200 })]
  }
]);
assert(tied !== null && tied.items[0].productId === "yanma-a", "An equal total keeps the current listing.");

const short = offer({ productId: "short", stock: 1, unitPricePence: 10 });
const enough = offer({ productId: "enough", sellerId: "other", sellerName: "Other", stock: 2, unitPricePence: 80 });
const stocked = optimiseDemands([
  { quantity: 2, currentProductId: "enough", offers: [short, enough] }
]);
assert(stocked !== null && stocked.items[0].productId === "enough", "A listing without enough stock is not used.");

const cards = Array.from({ length: 8 }, (_, index) => {
  const shop = offer({
    productId: `a-${index}`,
    sellerId: "a",
    sellerName: "Shop A",
    name: `Card ${index}`,
    unitPricePence: 100
  });
  const separate = offer({
    productId: `s-${index}`,
    sellerId: `s-${index}`,
    sellerName: `Shop ${index}`,
    name: `Card ${index}`,
    unitPricePence: 90
  });
  return { shop, separate };
});
const consolidated = optimiseDemands(cards.map((entry) => ({
  quantity: 1,
  currentProductId: entry.separate.productId,
  offers: [entry.separate, entry.shop]
})));
const together = quoteLines(cards.map((entry) => entry.shop));
assert(consolidated !== null && consolidated.quote.totalPence === together.totalPence, "Eight cards are priced as one parcel.");
assert(consolidated !== null && consolidated.items.every((item) => item.sellerName === "Shop A"), "Eight separate cheap parcels lose to one thicker parcel.");
assert(together.postagePence === parcelQuote(cards.map(() => ({ quantity: 1, unitPricePence: 100, graded: false, cardsInListing: 1 }))).pence, "The thick parcel price is parcelQuote.");

const heavyA = offer({ productId: "heavy-a", sellerId: "a", sellerName: "Shop A", name: "Heavy", unitPricePence: 200_000 });
const heavyB = offer({ productId: "heavy-b", sellerId: "a", sellerName: "Shop A", name: "Heavier", unitPricePence: 200_000 });
const heavySplit = offer({ productId: "heavy-c", sellerId: "c", sellerName: "Shop C", name: "Heavier", unitPricePence: 200_000 });
const covered = optimiseDemands([
  { quantity: 1, currentProductId: "heavy-a", offers: [heavyA] },
  { quantity: 1, currentProductId: "heavy-b", offers: [heavyB, heavySplit] }
]);
assert(covered !== null && covered.items.map((item) => item.productId).sort().join(",") === "heavy-a,heavy-c", "A seller over the £2,500 cover is split.");
assert(covered !== null && covered.quote.cardPence <= MAX_CARD_PENCE * 2, "Each seller stays inside the cover.");
assert(optimiseDemands([
  { quantity: 1, currentProductId: "heavy-a", offers: [heavyA] },
  { quantity: 1, currentProductId: "heavy-b", offers: [heavyB] }
]) === null, "No basket is returned when every combination is over the cover.");

assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000, "The marketplace commission stays 3.5% with a £150 cap.");
assert(split !== null && split.quote.totalPence === split.quote.cardPence + split.quote.postagePence, "The buyer total is the cards plus postage.");

const library = readFileSync(new URL("../lib/basket-optimise.ts", import.meta.url), "utf8");
const route = readFileSync(new URL("../app/api/basket/optimise/route.ts", import.meta.url), "utf8");
assert(library.includes("parcelQuote(") && !library.includes("onlinePence") && !library.includes("290"), "The optimiser does not keep its own postage prices.");
assert(route.includes('from "@/lib/basket-optimise"') && !route.includes("parcelQuote"), "The route asks the optimiser to price postage.");
assert(route.includes("enforceRateLimit") && !readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8").includes("basket-optimise"), "The new limit is not applied to the Stripe webhook.");
assert(route.includes("offer_reserved_count") && route.includes("withAvailableStock"), "Basket optimisation uses the copies that are not reserved.");
const incomplete = describeOptimiseResult({ same: false, guaranteed: false, goal: "cost", higherCost: false, fallback: "Every combination of the matching listings was priced, so this is the lowest total." });
assert(incomplete.includes("not guaranteed") && !incomplete.includes("lowest total"), "An incomplete search is not described as the guaranteed cheapest basket.");
const dearerDeliveries = describeOptimiseResult({ same: false, guaranteed: true, goal: "deliveries", higherCost: true, fallback: "Fewer sellers." });
assert(dearerDeliveries.includes("higher than the current basket"), "Fewer sellers warn when the total is higher.");
const ui = readFileSync(new URL("../app/home-market.tsx", import.meta.url), "utf8");
const acceptedAt = ui.indexOf("data.accepted !== true");
assert(acceptedAt > 0 && ui.indexOf("setCart(next)", acceptedAt) > acceptedAt, "The saved basket changes only after the buyer accepts.");
assert(ui.includes("more than the current basket"), "The basket screen states when fewer deliveries cost more.");
assert(ui.includes("plan !== null && !plan.payable"), "An invalid current basket is not offered as ready for checkout.");
assert(route.includes('action === "accept"') && route.includes("vacation") && route.includes("paused"), "Accepting a basket rechecks pause and vacation.");
assert(!route.includes("stripe") && !route.includes(".update(") && !route.includes(".insert("), "Optimisation does not call Stripe or write stock.");
assert(library.includes("MAX_CARD_PENCE"), "The £2,500 seller-order cover is the checkout limit.");

const splitLeft = offer({ productId: "split-left", sellerId: "left", sellerName: "Left", stock: 1, unitPricePence: 100 });
const splitRight = offer({ productId: "split-right", sellerId: "right", sellerName: "Right", stock: 1, unitPricePence: 120 });
const splitCurrent = offer({ productId: "split-current", sellerId: "current", sellerName: "Current", stock: 2, unitPricePence: 800 });
const splitQuantity = optimiseDemands([
  { quantity: 2, currentProductId: "split-current", offers: [splitCurrent, splitLeft, splitRight] }
]);
const splitQuote = quoteLines([{ ...splitLeft, quantity: 1 }, { ...splitRight, quantity: 1 }]);
assert(splitQuantity !== null && splitQuantity.optimal, "A two-copy split is small enough to price exactly.");
assert(splitQuantity !== null && splitQuantity.quote.totalPence === splitQuote.totalPence, "Two sellers can fill one requested quantity.");
assert(splitQuantity !== null && splitQuantity.items.reduce((sum, item) => sum + item.quantity, 0) === 2, "A split still supplies the requested quantity.");

const shared = offer({ productId: "shared", sellerId: "shared-seller", sellerName: "Shared", stock: 1, unitPricePence: 10 });
const ownA = offer({ productId: "own-a", sellerId: "a", sellerName: "Shop A", stock: 1, unitPricePence: 300 });
const ownB = offer({ productId: "own-b", sellerId: "b", sellerName: "Shop B", stock: 1, unitPricePence: 300 });
const overlap = optimiseDemands([
  { quantity: 1, currentProductId: "own-a", offers: [ownA, shared] },
  { quantity: 1, currentProductId: "own-b", offers: [ownB, { ...shared, name: "Other printing" }] }
]);
const sharedUsed = overlap?.items.filter((item) => item.productId === "shared").reduce((sum, item) => sum + item.quantity, 0) ?? 0;
assert(overlap !== null && sharedUsed === 1, "The same available card is not counted twice.");

const insuredCurrent = offer({ productId: "insured-a", sellerId: "a", sellerName: "Shop A", unitPricePence: 4000 });
const insuredMate = offer({ productId: "insured-b", sellerId: "a", sellerName: "Shop A", name: "Second", unitPricePence: 4000 });
const insuredSplit = offer({ productId: "insured-c", sellerId: "c", sellerName: "Shop C", name: "Second", unitPricePence: 4100 });
const insured = optimiseDemands([
  { quantity: 1, currentProductId: "insured-a", offers: [insuredCurrent] },
  { quantity: 1, currentProductId: "insured-b", offers: [insuredMate, insuredSplit] }
]);
const togetherInsured = quoteLines([insuredCurrent, insuredMate]);
const apartInsured = quoteLines([insuredCurrent, { ...insuredSplit, quantity: 1 }]);
assert(togetherInsured.postagePence > apartInsured.postagePence, "Special Delivery costs more than two ordinary parcels in this example.");
assert(insured !== null && insured.quote.totalPence === apartInsured.totalPence, "Cards over the Special Delivery threshold can move to another seller.");

const dearDelivery = offer({ productId: "delivery-a", sellerId: "one", sellerName: "One shop", unitPricePence: 500 });
const dearDeliveryMate = offer({ productId: "delivery-b", sellerId: "one", sellerName: "One shop", name: "Mate", unitPricePence: 500 });
const cheapDelivery = offer({ productId: "delivery-c", sellerId: "two", sellerName: "Two", unitPricePence: 50 });
const cheapDeliveryMate = offer({ productId: "delivery-d", sellerId: "three", sellerName: "Three", name: "Mate", unitPricePence: 50 });
const fewer = optimiseDemands([
  { quantity: 1, currentProductId: "delivery-c", offers: [cheapDelivery, dearDelivery] },
  { quantity: 1, currentProductId: "delivery-d", offers: [cheapDeliveryMate, dearDeliveryMate] }
], { goal: "deliveries" });
assert(fewer !== null && fewer.quote.sellerCount === 1, "Fewest deliveries can choose one seller.");
assert(fewer !== null && fewer.quote.totalPence > quoteLines([cheapDelivery, cheapDeliveryMate]).totalPence, "That choice can cost more than the cheapest cards.");

const preferred = optimiseDemands([
  {
    quantity: 1,
    currentProductId: "yanma-a",
    offers: [dearYanma, offer({ productId: "yanma-preferred", sellerId: "preferred", sellerName: "Preferred", unitPricePence: 200 })]
  }
], { preferredSellerIds: ["preferred"] });
assert(preferred !== null && preferred.items[0].sellerId === "preferred", "An equal total can move to a preferred seller.");

function bruteTotal(demands: OptimiseDemand[]) {
  let best = Number.POSITIVE_INFINITY;
  const used = new Map<string, number>();
  function walk(index: number, lines: OptimiseOffer[]) {
    if (index === demands.length) {
      const quote = quoteLines(lines);
      if (quote.totalPence < best) best = quote.totalPence;
      return;
    }
    for (const offer of demands[index].offers) {
      const quantity = demands[index].quantity;
      const nextUsed = (used.get(offer.productId) ?? 0) + quantity;
      if (nextUsed > offer.stock) continue;
      used.set(offer.productId, nextUsed);
      lines.push({ ...offer, quantity });
      walk(index + 1, lines);
      lines.pop();
      used.set(offer.productId, nextUsed - quantity);
    }
  }
  walk(0, []);
  return best;
}

const sample = Array.from({ length: 5 }, (_, index) => {
  const current = offer({ productId: `sample-current-${index}`, sellerId: `sample-${index}`, sellerName: `Sample ${index}`, unitPricePence: 180 + index });
  const other = offer({ productId: `sample-other-${index}`, sellerId: "sample-shop", sellerName: "Sample shop", unitPricePence: 210 });
  return { quantity: 1, currentProductId: current.productId, offers: [current, other] };
});
const samplePlan = optimiseDemands(sample);
const sampleBest = bruteTotal(sample);
assert(samplePlan !== null && samplePlan.optimal && samplePlan.quote.totalPence === sampleBest, "A five-card basket matches an exhaustive calculation.");
const compared = compareBaskets(quoteLines(sample.map((demand) => demand.offers[0])), samplePlan!.quote);
assert(compared.savingPence === quoteLines(sample.map((demand) => demand.offers[0])).totalPence - samplePlan!.quote.totalPence, "Savings are the original total minus the optimised total.");

const timings: { cards: number; ms: number; optimal: boolean; bytes: number; totalPence: number }[] = [];
for (const size of [5, 20, 50, 100]) {
  const demands = Array.from({ length: size }, (_, index) => {
    const current = offer({ productId: `time-current-${size}-${index}`, sellerId: `time-${index}`, sellerName: `Time ${index}`, unitPricePence: 150 });
    const other = offer({ productId: `time-other-${size}-${index}`, sellerId: "time-shop", sellerName: "Time shop", unitPricePence: 170 });
    return { quantity: 1, currentProductId: current.productId, offers: [current, other] };
  });
  const started = performance.now();
  const timed = optimiseDemands(demands);
  const ms = Math.round(performance.now() - started);
  assert(timed !== null, `${size} cards return a basket.`);
  timings.push({ cards: size, ms, optimal: timed!.optimal, bytes: Buffer.byteLength(JSON.stringify(timed)), totalPence: timed!.quote.totalPence });
}
assert(timings[0].optimal && !timings.find((row) => row.cards === 100)?.optimal, "Five cards are exact and one hundred cards are not claimed to be exact.");
assert(timings.every((row) => row.ms < 2000), "Each measured basket finishes within two seconds.");
const noAlternative = optimiseDemands([{ quantity: 1, currentProductId: "yanma-a", offers: [dearYanma] }]);
assert(noAlternative !== null && noAlternative.items[0].productId === "yanma-a" && noAlternative.reason.includes("No other listing"), "A card with no alternative stays unchanged.");

console.log(JSON.stringify({ timings }));
console.log("basket optimise checks passed");
