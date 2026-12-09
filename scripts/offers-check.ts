import { readFileSync } from "fs";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE, MAX_CARD_PENCE, commissionOnBasket } from "../lib/commission";
import { RATE_RULES } from "../lib/rate-limit";
import { parcelQuote } from "../lib/shipping";
import {
  BELOW_MINIMUM_NOTE,
  acceptedCheckout,
  copiesAvailable,
  counterAmount,
  decideSubmission,
  expiryHours,
  offerActionError,
  offerExpired,
  offerExpiry,
  offerPaymentError,
  offerPence,
  optionalOfferPence,
  paymentDeadline,
  presentOffer,
  reservationActive,
  settingsError,
  OFFER_COOLDOWN_MESSAGE,
  PAYMENT_WINDOW_HOURS
} from "../lib/offers";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const base = {
  enabled: true,
  vacation: false,
  paused: false,
  active: true,
  owner: false,
  askingPence: 1000,
  amountPence: 700,
  minimumPence: 500 as number | null,
  autoAcceptPence: 800 as number | null,
  stock: 1,
  holds: 0
};

assert(decideSubmission({ ...base, owner: true }).ok === false, "A buyer cannot offer on their own listing.");
assert(decideSubmission({ ...base, enabled: false }).ok === false, "A listing can refuse offers.");
assert(decideSubmission({ ...base, vacation: true }).ok === false, "Vacation mode blocks a new offer.");
assert(decideSubmission({ ...base, paused: true }).ok === false, "A paused listing cannot take an offer.");
assert(decideSubmission({ ...base, stock: 0 }).ok === false, "A sold-out listing cannot take an offer.");
assert(decideSubmission({ ...base, amountPence: 1000 }).ok === false, "An offer has to be below the asking price.");
const below = decideSubmission({ ...base, amountPence: 499 });
assert(below.ok && below.outcome === "declined" && below.note === BELOW_MINIMUM_NOTE, "A private minimum declines without returning the threshold.");
const waiting = decideSubmission({ ...base, amountPence: 700, holds: 1 });
assert(waiting.ok && waiting.outcome === "pending", "An offer above the minimum waits when the copy is already reserved.");
const automatic = decideSubmission(base);
assert(automatic.ok && automatic.outcome === "pending", "£7.00 waits when automatic acceptance starts at £8.00.");
const taken = decideSubmission({ ...base, amountPence: 800 });
assert(taken.ok && taken.outcome === "accepted", "An offer at the automatic price is accepted.");
const reserved = decideSubmission({ ...base, amountPence: 900, holds: 1 });
assert(reserved.ok && reserved.outcome === "pending", "Automatic acceptance waits when no copy is free.");

assert(settingsError({ askingPence: 1000, minimumPence: 1000, autoAcceptPence: null, hours: 48 }) != null, "The minimum has to be below the asking price.");
assert(settingsError({ askingPence: 1000, minimumPence: 600, autoAcceptPence: 500, hours: 48 }) != null, "Automatic acceptance cannot be below the minimum.");
assert(settingsError({ askingPence: 1000, minimumPence: null, autoAcceptPence: null, hours: null }) != null, "Expiry hours are required.");
assert(settingsError({ askingPence: 1000, minimumPence: 400, autoAcceptPence: 700, hours: 48 }) == null, "A valid private range can be saved.");
assert(expiryHours(0) == null && expiryHours(169) == null && expiryHours(72) === 72, "Expiry stays between 1 and 168 hours.");

const parsed = offerPence("12.50");
assert("pence" in parsed && parsed.pence === 1250, "Offer prices are read in pence on the server.");
assert("error" in offerPence("12.555"), "A third decimal place is rejected.");
assert("error" in offerPence(String((MAX_CARD_PENCE + 1) / 100)), "An offer cannot pass the card limit.");
const blankMinimum = optionalOfferPence("");
assert("pence" in blankMinimum && blankMinimum.pence === null, "A blank minimum means the seller has not set one.");
const counter = counterAmount("6.00", 1000);
assert("pence" in counter && counter.pence === 600, "A counteroffer is priced on the server.");
assert("error" in counterAmount("10.00", 1000), "A counteroffer has to be below the asking price.");

const now = new Date("2026-12-08T12:00:00.000Z");
assert(offerExpiry(48, now) === "2026-12-10T12:00:00.000Z", "A 48 hour negotiation expires two days later.");
assert(paymentDeadline(now) === "2026-12-09T12:00:00.000Z" && PAYMENT_WINDOW_HOURS === 24, "An accepted offer gives the buyer 24 hours to pay.");
assert(reservationActive({ status: "accepted", expiresAt: "2026-12-09T12:00:00.000Z", holdUntil: null, releasedAt: null, now }), "An accepted offer reserves the copy until the payment deadline.");
assert(!reservationActive({ status: "accepted", expiresAt: "2026-12-08T11:00:00.000Z", holdUntil: null, releasedAt: null, now }), "An unpaid offer releases the copy when the deadline passes, with no scheduled job.");
assert(reservationActive({ status: "accepted", expiresAt: "2026-12-08T11:00:00.000Z", holdUntil: "2026-12-08T12:30:00.000Z", releasedAt: null, now }), "A checkout that is still open keeps the copy after the payment deadline.");
assert(!reservationActive({ status: "accepted", expiresAt: "2026-12-08T11:00:00.000Z", holdUntil: "2026-12-08T11:30:00.000Z", releasedAt: null, now }), "A finished checkout hold releases the copy.");
assert(offerPaymentError("busy") === "This offer already has a checkout open.", "A second checkout is refused while the first is open.");
assert(offerPaymentError("expired") === "This offer has expired.", "An expired offer cannot start checkout.");
assert(OFFER_COOLDOWN_MESSAGE.includes("tomorrow") && !OFFER_COOLDOWN_MESSAGE.toLowerCase().includes("minimum"), "A repeated offer does not reveal the private minimum.");
assert(decideSubmission({ ...base, active: false }).ok === false, "A removed listing cannot take an offer.");
const soldOut = acceptedCheckout({
  offer: { status: "accepted", amountPence: 650, buyerId: "buyer", listingId: "card", expiresAt: "2026-12-10T12:00:00.000Z" },
  buyerId: "buyer",
  listingId: "card",
  quantity: 1,
  stock: 0,
  holds: 0,
  now
});
assert("error" in soldOut, "A stock reduction blocks payment of an accepted offer.");
assert(offerExpired("2026-12-08T12:00:00.000Z", now), "An offer expires at its deadline.");
assert(offerActionError({ actor: "seller", action: "counter", status: "pending", turn: "seller", expired: false }) == null, "The seller can counter a waiting offer.");
assert(offerActionError({ actor: "buyer", action: "counter", status: "pending", turn: "seller", expired: false }) != null, "The buyer does not counter.");
assert(offerActionError({ actor: "buyer", action: "accept", status: "countered", turn: "buyer", expired: false }) == null, "The buyer can accept a counteroffer.");
assert(offerActionError({ actor: "buyer", action: "decline", status: "countered", turn: "buyer", expired: false }) == null, "The buyer can decline a counteroffer.");
assert(offerActionError({ actor: "buyer", action: "withdraw", status: "accepted", turn: "none", expired: false }) == null, "The buyer can withdraw an unpaid accepted offer.");
assert(offerActionError({ actor: "seller", action: "withdraw", status: "pending", turn: "seller", expired: false }) != null, "The seller declines rather than withdrawing the buyer's offer.");
assert(offerActionError({ actor: "buyer", action: "accept", status: "expired", turn: "buyer", expired: true }) != null, "An expired offer cannot be accepted.");

assert(copiesAvailable(1, 1, 1) === false, "One reserved copy blocks a second sale.");
assert(copiesAvailable(2, 1, 1) === true, "A second copy can still be sold.");
assert(copiesAvailable(0, 0, 1) === false, "Stock reduced to zero cannot be sold.");
const agreed = acceptedCheckout({
  offer: { status: "accepted", amountPence: 650, buyerId: "buyer", listingId: "card", expiresAt: "2026-12-10T12:00:00.000Z" },
  buyerId: "buyer",
  listingId: "card",
  quantity: 1,
  stock: 1,
  holds: 0,
  now
});
assert("pricePence" in agreed && agreed.pricePence === 650, "Checkout charges the accepted price stored on the server.");
const foreign = acceptedCheckout({
  offer: { status: "accepted", amountPence: 650, buyerId: "buyer", listingId: "card", expiresAt: "2026-12-10T12:00:00.000Z" },
  buyerId: "other",
  listingId: "card",
  quantity: 1,
  stock: 1,
  holds: 0,
  now
});
assert("error" in foreign, "Another person cannot pay someone else's offer.");
const unpaid = acceptedCheckout({
  offer: { status: "accepted", amountPence: 650, buyerId: "buyer", listingId: "card", expiresAt: "2026-12-08T11:00:00.000Z" },
  buyerId: "buyer",
  listingId: "card",
  quantity: 1,
  stock: 1,
  holds: 0,
  now
});
assert("error" in unpaid && unpaid.error.includes("expired"), "An unpaid offer cannot be paid after it expires.");
const heldBack = acceptedCheckout({
  offer: { status: "accepted", amountPence: 650, buyerId: "buyer", listingId: "card", expiresAt: "2026-12-10T12:00:00.000Z" },
  buyerId: "buyer",
  listingId: "card",
  quantity: 1,
  stock: 1,
  holds: 1,
  now
});
assert("error" in heldBack, "Payment stops when the copy is no longer free.");

const shown = presentOffer({
  id: "offer",
  listingId: "card",
  listingName: "Yanma",
  viewerId: "buyer",
  buyerId: "buyer",
  sellerId: "seller",
  status: "declined",
  amountPence: 100,
  askingPence: 1000,
  expiresAt: "2026-12-10T12:00:00.000Z",
  turn: "none",
  createdAt: "2026-12-08T12:00:00.000Z",
  events: [{ action: "decline", amountPence: 100, createdAt: "2026-12-08T12:00:00.000Z", note: BELOW_MINIMUM_NOTE }]
});
assert(shown != null && !("minimumPence" in shown) && !("autoAcceptPence" in shown), "A buyer payload has no private seller prices.");
assert(shown != null && shown.events[0].note == null, "A buyer does not see why a private minimum declined the offer.");
const sellerView = presentOffer({ ...shown!, viewerId: "seller", buyerId: "buyer", sellerId: "seller", events: [{ action: "decline", amountPence: 100, createdAt: "2026-12-08T12:00:00.000Z", note: BELOW_MINIMUM_NOTE }] });
assert(sellerView?.events[0].note === BELOW_MINIMUM_NOTE, "The seller can see that an offer was below the minimum.");
assert(presentOffer({ ...shown!, viewerId: "stranger", buyerId: "buyer", sellerId: "seller", events: [] }) == null, "A stranger cannot read an offer.");

const fee = commissionOnBasket(650);
const postage = parcelQuote([{ postageSize: "standard", quantity: 1, unitPricePence: 650, graded: false, cardsInListing: 1 }]);
assert(fee === 23 && postage.pence > 0 && commissionOnBasket(650 + postage.pence) !== fee + postage.pence, "Commission stays on the card price.");
assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000 && commissionOnBasket(1_000_000) === 15000, "The 3.5% commission and £150 cap are unchanged.");

assert(RATE_RULES["offer-read"].scope === "user" && RATE_RULES["offer-read"].limit === 120, "Reading offers uses a signed-in limit.");
assert(RATE_RULES["offer-write"].scope === "user" && RATE_RULES["offer-write"].limit === 30, "Sending offers uses a stricter signed-in limit.");
assert(!Object.prototype.hasOwnProperty.call(RATE_RULES, "webhook") && !Object.prototype.hasOwnProperty.call(RATE_RULES, "cron"), "Payment and scheduled routes stay unlimited.");

const checkout = readFileSync(`${root}/app/api/checkout/route.ts`, "utf8");
const account = readFileSync(`${root}/app/api/account/offers/route.ts`, "utf8");
const listing = readFileSync(`${root}/app/api/listings/[id]/offer/route.ts`, "utf8");
const sql = readFileSync(`${root}/supabase/offers.sql`, "utf8");
assert(checkout.includes("acceptedCheckout") && checkout.includes("decision.pricePence") && checkout.includes("offer_begin_payment") && !checkout.includes("body.price") && !checkout.includes("body.unit_amount"), "Checkout uses the stored offer price and one open payment.");
const webhook = readFileSync(`${root}/app/api/stripe/webhook/route.ts`, "utf8");
assert(webhook.includes("checkout.session.expired") && webhook.includes("checkout.session.async_payment_failed") && webhook.includes("releaseOfferSession"), "An abandoned or failed checkout releases its payment hold.");
assert(!readFileSync(`${root}/supabase/offers.sql`, "utf8").includes("insert into public.listing_offer_settings"), "Existing listings stay with offers switched off.");
assert(account.includes("decideSubmission") && account.includes('eq("seller_id", user.id)') && account.includes("offer-write"), "Offer changes are signed in, limited, and tied to the seller.");
assert(!listing.includes("minimum") && !listing.includes("auto_accept"), "The public listing response has no private prices.");
assert(sql.includes("enable row level security") && sql.includes("revoke all") && !/update public\.products set/i.test(sql.replace(/update public\.products set stock/i, "")), "The migration locks offer tables and does not rewrite existing prices.");

console.log("Offer checks passed.");
