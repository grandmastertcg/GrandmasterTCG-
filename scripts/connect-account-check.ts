import { readFileSync } from "fs";
import { hostedStripeUrl, sellerAccountBody, sellerOnboardingBody, STRIPE_V2_VERSION } from "../lib/connect-account";
import { shopFinance } from "../lib/finance-report";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const body = sellerAccountBody("seller@example.com", "11111111-1111-4111-8111-111111111111");
assert(body.dashboard === "express", "The seller keeps an Express dashboard.");
assert(body.identity.country === "GB", "The seller account is created in the United Kingdom.");
assert(body.defaults.responsibilities.fees_collector === "application", "The platform still collects Stripe's fees.");
assert(body.defaults.responsibilities.losses_collector === "application", "The platform still carries negative balances.");
assert(body.configuration.recipient.capabilities.stripe_balance.stripe_transfers.requested === true, "The seller can receive a separate transfer.");
assert(!JSON.stringify(body).includes("application_fee"), "Account creation does not add an application fee.");
assert(!JSON.stringify(body).includes("schedule"), "Account creation does not change the payout schedule.");
assert(STRIPE_V2_VERSION === "2026-11-18.preview", "The request uses the documented Accounts v2 preview version.");

const link = sellerOnboardingBody("acct_test", "https://example.com/return", "https://example.com/refresh");
assert(link.use_case.type === "account_onboarding", "Onboarding uses Stripe's hosted account link.");
assert(link.use_case.account_onboarding.collection_options.fields === "eventually_due", "Hosted onboarding collects the seller requirements.");

assert(hostedStripeUrl("https://connect.stripe.com/setup/e/acct_test/token")?.startsWith("https://connect.stripe.com/") === true, "A Connect onboarding address is accepted.");
assert(hostedStripeUrl("https://accounts.stripe.com/r/acct_test")?.startsWith("https://accounts.stripe.com/") === true, "An Accounts v2 onboarding address is accepted.");
assert(hostedStripeUrl("https://example.com/phishing") === null, "An onboarding address outside Stripe is refused.");
assert(hostedStripeUrl("http://connect.stripe.com/setup") === null, "An unencrypted onboarding address is refused.");

const finance = shopFinance([
  { refunded_at: "2026-12-09", stripe_fee_pence: 32, payout_error: null, hold_kind: null },
  { refunded_at: "2026-12-09", stripe_fee_pence: 86, payout_error: "owed:11111111-1111-4111-8111-111111111111:2000", hold_kind: "chargeback" },
  { refunded_at: null, stripe_fee_pence: 10, payout_error: "owed:11111111-1111-4111-8111-111111111111:2000", hold_kind: null }
]);
assert(finance.refundedParcels === 2, "Refunded parcels are counted.");
assert(finance.unrecoveredFeePence === 118, "Only fees on refunded parcels are unrecovered.");
assert(finance.openDisputes === 1, "An open chargeback is counted once.");
assert(finance.outstandingDebtPence === 2000, "The same seller debt is not counted twice.");
assert(finance.planningReservePence === 20000, "The planning reserve stays at £200.");

const route = readFileSync(new URL("../app/api/account/connect/route.ts", import.meta.url), "utf8");
const payouts = readFileSync(new URL("../lib/fulfillment.ts", import.meta.url), "utf8");
assert(!route.includes('type: "express"'), "New sellers are not created with Accounts v1.");
assert(payouts.includes("source_transaction"), "A seller is still paid by a separate transfer from the charge.");
assert(payouts.includes("transfers.create"), "The transfer call remains in place.");

console.log("CONNECT_ACCOUNT_OK");
