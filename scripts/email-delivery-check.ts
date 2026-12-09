import { deliveryResult, RESEND_IDEMPOTENCY_MS, retryAllowed, SENDING_LEASE_MS } from "../lib/email-delivery";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const now = Date.parse("2026-12-09T15:00:00.000Z");
const recent = new Date(now - 60 * 1000).toISOString();
const stuck = new Date(now - SENDING_LEASE_MS - 1000).toISOString();
const expired = new Date(now - RESEND_IDEMPOTENCY_MS - 1000).toISOString();

assert(deliveryResult(200, "email_12345678") === "sent", "An accepted email is recorded as sent.");
assert(deliveryResult(422, null) === "failed", "A rejected email can be sent later.");
assert(deliveryResult(409, null) === "uncertain", "An idempotency conflict is not treated as a clean failure.");
assert(deliveryResult(408, null) === "uncertain", "A timeout is not treated as a clean failure.");
assert(deliveryResult(500, null) === "uncertain", "A server error may already have been accepted.");
assert(deliveryResult(null, null) === "uncertain", "A missing response may already have been accepted.");
assert(deliveryResult(200, null) === "uncertain", "A success without an email id is not recorded as sent.");

assert(retryAllowed("failed", null, expired, now), "A rejected email can be tried after the provider forgets the key.");
assert(!retryAllowed("failed", "email_12345678", recent, now), "An email id is never sent again.");
assert(retryAllowed("uncertain", null, recent, now), "An uncertain email can be checked inside 24 hours.");
assert(!retryAllowed("uncertain", null, expired, now), "An uncertain email is not sent again after 24 hours.");
assert(!retryAllowed("sending", null, recent, now), "A send still in progress is left alone.");
assert(retryAllowed("sending", null, stuck, now), "A stuck send can be checked inside 24 hours.");
assert(!retryAllowed("sending", null, expired, now), "A stuck send is not repeated after 24 hours.");
assert(!retryAllowed("sent", null, recent, now), "A sent email is not repeated.");

console.log("EMAIL_DELIVERY_OK");
