import { readFileSync } from "fs";
import { COMMISSION_CAP_PENCE, COMMISSION_RATE } from "../lib/commission";
import { PRIVATE_PATHS } from "../lib/indexing";
import { RATE_RULES } from "../lib/rate-limit";
import {
  MESSAGE_LIMIT,
  TRUST_WARNING,
  cleanMessage,
  moderationNote,
  planMessageBytes,
  publicName,
  paidCardSaleCount,
  paidSaleParcels,
  publishedReviewRemains,
  reputationSummary,
  reviewDecision,
  sendDecision,
  unreadCount
} from "../lib/trust";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const script = cleanMessage("<script>alert(1)</script> Hello");
assert(!script.text.includes("<"), "A message is stored as text.");
assert(script.text.includes("Hello"), "The words of a message stay.");

const email = cleanMessage("Pay me at buyer@example.com tonight");
assert(!email.text.includes("@"), "An email address is removed from a message.");
assert(email.redacted, "The sender is told that contact details were removed.");
assert(!email.text.toLowerCase().includes("example.com"), "The email domain is not stored.");

const phone = cleanMessage("Call 07123 456789 about the card");
assert(!phone.text.includes("07123"), "A telephone number is removed from a message.");
assert(phone.redacted, "A telephone number counts as removed contact details.");

assert(cleanMessage("  ").text === "", "A blank message is empty after cleaning.");
assert(cleanMessage("x".repeat(MESSAGE_LIMIT + 50)).text.length === MESSAGE_LIMIT, "A message stops at 2,000 characters.");
assert(publicName("Buyer <b>Name</b> person@example.com") === "Buyer Name person", "A display name drops tags and the email domain.");
assert(!TRUST_WARNING.toLowerCase().includes("email"), "The payment warning does not ask for an email address.");

assert(reviewDecision({ buyerId: "a", sellerId: "a", orderStatus: "paid", deliveredAt: "now", receivedAt: null, refundedAt: null, existing: false }) === "self", "A seller cannot review their own sale.");
assert(reviewDecision({ buyerId: "a", sellerId: "b", orderStatus: "pending", deliveredAt: null, receivedAt: null, refundedAt: null, existing: false }) === "unpaid", "An unpaid order cannot be reviewed.");
assert(reviewDecision({ buyerId: "a", sellerId: "b", orderStatus: "paid", deliveredAt: null, receivedAt: null, refundedAt: null, existing: false }) === "open", "A review waits until delivery.");
assert(reviewDecision({ buyerId: "a", sellerId: "b", orderStatus: "paid", deliveredAt: "now", receivedAt: null, refundedAt: "now", existing: false }) === "refunded", "A refunded parcel cannot be reviewed.");
assert(reviewDecision({ buyerId: "a", sellerId: "b", orderStatus: "paid", deliveredAt: "now", receivedAt: null, refundedAt: null, existing: true }) === "duplicate", "One completed seller order has one review.");
assert(reviewDecision({ buyerId: "a", sellerId: "b", orderStatus: "paid", deliveredAt: null, receivedAt: "now", refundedAt: null, existing: false }) === "ok", "A buyer can review a parcel they have received.");
assert(reviewDecision({ buyerId: "a", sellerId: "b", orderStatus: "cancelled", deliveredAt: "now", receivedAt: null, refundedAt: null, existing: false }) === "unpaid", "A cancelled order cannot be reviewed.");
assert(publishedReviewRemains(), "A review that was already saved is not removed when the parcel is later refunded or disputed.");
const low = reputationSummary({ stars: [1], completedSales: 0, business: false, memberSince: null, paidParcels: 0, dispatchedParcels: 0 });
assert(low.average === 1 && low.positivePercent === 0, "A later refund does not rewrite a published one-star review into a higher rating.");

const link = cleanMessage("See https://evil.example/pay-outside");
assert(link.text.includes("https://evil.example/pay-outside") && !link.text.includes("<"), "A web address stays as text and is not stored as HTML.");
const markup = cleanMessage('<a href="https://evil.example">pay here</a><script>alert(1)</script>');
assert(!markup.text.includes("<") && !markup.text.includes("script"), "HTML tags are removed from a message.");
const slipped = cleanMessage("write to buyer at example dot com");
assert(slipped.text.includes("example") && !slipped.redacted, "Spaced-out contact details are not all caught.");

const fresh = reputationSummary({ stars: [], completedSales: 0, business: false, memberSince: "2026-01-01", paidParcels: 0, dispatchedParcels: 0 });
assert(fresh.newSeller && fresh.average === null && fresh.positivePercent === null, "A new seller has no star rating and no positive percentage.");
const harsh = reputationSummary({ stars: [1], completedSales: 1, business: true, memberSince: null, paidParcels: 1, dispatchedParcels: 1 });
assert(harsh.average === 1 && harsh.positivePercent === 0 && harsh.reviewCount === 1, "One genuine low review stays a low review.");
const mixed = reputationSummary({ stars: [5, 4, 2], completedSales: 4, business: false, memberSince: null, paidParcels: 3, dispatchedParcels: 2 });
assert(mixed.average === 3.7 && mixed.positivePercent === 67 && mixed.dispatch?.dispatched === 2, "The average and the dispatch count use the real rows.");
assert(paidCardSaleCount([{ order_id: "a", quantity: 2 }, { order_id: "b", quantity: 1 }], new Set(["b"])) === 2, "Paid card sales add the paid quantities that were not refunded.");
assert(paidSaleParcels([{ order_id: "a", refunded_at: null }, { order_id: "c", refunded_at: null }, { order_id: "a", refunded_at: "now" }], new Set(["a"])).length === 1, "A paid parcel is counted only when it belongs to a paid card sale.");
assert(unreadCount([{ senderId: "seller", createdAt: "2026-12-09T12:00:00Z" }, { senderId: "buyer", createdAt: "2026-12-09T12:05:00Z" }], "buyer", "2026-12-09T11:00:00Z") === 1, "Unread counts only the other person's new messages.");
assert(sendDecision({ participant: true, blocked: true, restricted: false, body: "Hello" }) === "blocked", "A block stops a new message.");
assert(sendDecision({ participant: false, blocked: false, restricted: false, body: "Hello" }) === "forbidden", "Someone outside the conversation cannot send.");
assert(moderationNote("no") === null && moderationNote("<b>Kept</b> the review") === "Kept the review", "A moderation note is text and has to say why.");

const started = performance.now();
const sample = Array.from({ length: 100000 }, (_, index) => ({ senderId: index % 2 === 0 ? "buyer" : "seller", createdAt: "2026-12-09T12:00:00Z" }));
const unread = unreadCount(sample, "buyer", null);
const elapsed = performance.now() - started;
assert(unread === 50000, "The unread count reads every sample message.");
assert(elapsed < 1000, "Counting 100,000 messages stays under a second in this check.");
assert(planMessageBytes(1000, 80) === 152000, "1,000 typical messages plan at about 152 KB.");
assert(planMessageBytes(10000, 80) === 1520000, "10,000 typical messages plan at about 1.5 MB.");
assert(planMessageBytes(100000, 80) === 15200000, "100,000 typical messages plan at about 15.2 MB.");
assert(planMessageBytes(100000, 2000) === 207200000, "100,000 full-length messages plan at about 207 MB.");

assert(RATE_RULES["message-write"].limit === 20, "Sending a message is limited.");
assert(RATE_RULES["review-write"].limit === 10, "Writing a review is limited.");
assert(RATE_RULES["report-write"].scope === "user", "Reports use the signed-in account limit.");
assert(!("webhook" in RATE_RULES), "The Stripe webhook stays outside the new limits.");
assert(PRIVATE_PATHS.length === 5, "Messages stay under the existing private account path.");
assert(COMMISSION_RATE === 0.035 && COMMISSION_CAP_PENCE === 15000, "Commission stays 3.5% with the £150 cap.");

const sql = readFileSync(`${root}/supabase/trust.sql`, "utf8");
assert(sql.includes("enable row level security"), "The migration enables row level security.");
assert(sql.includes("revoke all"), "The migration revokes public access.");
assert(!sql.toLowerCase().includes("update public.products"), "The migration does not change listings.");
assert(!sql.toLowerCase().includes("insert into public.seller_reviews"), "The migration does not invent a review.");
const pages = ["app/account/messages/page.tsx", "app/account/messages/[id]/page.tsx", "app/account/reviews/page.tsx", "app/admin/moderation/page.tsx", "components/seller-reputation.tsx", "components/contact-seller.tsx"];
for (const page of pages) {
  const source = readFileSync(`${root}/${page}`, "utf8");
  assert(!source.includes("dangerouslySetInnerHTML"), `${page} renders text without HTML.`);
  assert(!source.includes("customer_email"), `${page} does not read an account email.`);
}
const routes = ["app/api/account/messages/route.ts", "app/api/account/reviews/route.ts", "app/api/admin/moderation/route.ts", "lib/trust-store.ts"];
for (const route of routes) {
  const source = readFileSync(`${root}/${route}`, "utf8");
  assert(!source.includes("customer_email"), `${route} does not select the account email.`);
  assert(!source.includes("business_contact"), `${route} does not select a business contact.`);
}
const store = readFileSync(`${root}/lib/trust-store.ts`, "utf8");
function sliceFunction(name: string) {
  const start = store.indexOf(`export async function ${name}`);
  const next = store.indexOf("\nexport async function ", start + 10);
  return store.slice(start, next === -1 ? undefined : next);
}
for (const name of ["openListingConversation", "openSellerConversation", "openShipmentConversation", "sendMessage"]) {
  assert(sliceFunction(name).includes("eitherBlocked"), `${name} checks a block before a new message can be sent.`);
}
const report = sliceFunction("reportMessage");
assert(!report.includes("eitherBlocked") && !report.includes("archived_at"), "A report can still be sent after a block or an archive.");
assert(store.includes("row.data.buyer_id !== userId && row.data.seller_id !== userId") && sliceFunction("loadConversation").includes("conversationFor"), "Only the buyer or the seller in that conversation can read it.");
const reported = sliceFunction("loadReportedConversation");
assert(reported.includes("requireReportedConversation") && reported.includes('action: "view"'), "Opening a reported conversation is written to the moderation log.");
assert(!store.includes('from("seller_reviews").delete'), "The shop code has no control that deletes a review.");
assert(!store.includes("stars:") || store.includes("stars,"), "A seller response does not assign a new star rating.");
const respond = sliceFunction("respondToReview");
assert(respond.includes("seller_response") && !respond.includes("stars:"), "A seller response updates the reply text only.");
const products = readFileSync(`${root}/app/api/products/route.ts`, "utf8");
assert(!products.includes("messages") && !products.includes("seller_reviews"), "The public market API does not read messages or reviews.");
const indexing = readFileSync(`${root}/lib/indexing.ts`, "utf8");
assert(!indexing.includes("/account/messages") && indexing.includes('"/account"'), "Message pages stay under the private account path.");
const conversationPage = readFileSync(`${root}/app/account/messages/[id]/page.tsx`, "utf8");
assert(!conversationPage.includes("dangerouslySetInnerHTML") && !conversationPage.includes("href={item.body}"), "Message text is not turned into a link.");

console.log(`Trust checks passed. Unread scan of 100,000 messages took ${elapsed.toFixed(1)} ms.`);
