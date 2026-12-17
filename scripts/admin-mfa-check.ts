import { readFileSync } from "fs";
import {
  adminAccess,
  canActivateEnforcement,
  freshAuthRequired,
  latestTotpAt,
  reauthenticationAccepted,
  stepUpGrantDecision,
  STEP_UP_MS
} from "../lib/admin-mfa";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const now = Date.parse("2026-12-17T15:00:00Z");

assert(adminAccess({ signedIn: false, admin: false, enforced: true, aal: "aal2" }).status === 401, "An anonymous visitor is refused.");
assert(adminAccess({ signedIn: true, admin: false, enforced: true, aal: "aal2" }).status === 403, "An ordinary seller is refused.");
assert(adminAccess({ signedIn: true, admin: true, enforced: true, aal: "aal1" }).status === 403, "An administrator without authenticator sign-in is refused.");
assert(adminAccess({ signedIn: true, admin: true, enforced: false, aal: "aal1" }).status === 200, "Enforcement stays off until it is switched on.");
assert(adminAccess({ signedIn: true, admin: true, enforced: true, aal: "aal2" }).status === 200, "An administrator with authenticator sign-in is allowed.");

assert(reauthenticationAccepted({ required: true, grantAccepted: false }) === false, "A confirmation phrase was treated as fresh authentication.");
assert(reauthenticationAccepted({ required: true, grantAccepted: true }) === true, "A verified grant was refused.");
assert(freshAuthRequired({ enforced: false, verifiedFactor: false, storageReady: true }) === false, "Fresh authentication was required before enrolment.");
assert(freshAuthRequired({ enforced: false, verifiedFactor: true, storageReady: false }) === false, "Fresh authentication was required before its table existed.");
assert(freshAuthRequired({ enforced: true, verifiedFactor: true, storageReady: true }) === true, "Fresh authentication was skipped after enforcement.");

const totpAt = latestTotpAt([{ method: "password", timestamp: 1 }, { method: "totp", timestamp: Math.floor(now / 1000) - 60 }], now);
assert(totpAt === now - 60_000, "The authenticator time was not read.");
assert(latestTotpAt([{ method: "totp", timestamp: Math.floor((now - STEP_UP_MS - 1000) / 1000) }], now) === null, "An expired authenticator code was accepted.");

const grant = { action: "support-suspend", adminId: "admin", expiresAt: now + 60_000, maxUses: 1, usedNonces: [] as string[] };
assert(stepUpGrantDecision({ ...grant, requested: "support-suspend", actorId: "admin", now, nonce: "a".repeat(32) }), "A fresh grant was refused.");
assert(!stepUpGrantDecision({ ...grant, requested: "support-restore", actorId: "admin", now, nonce: "a".repeat(32) }), "A grant for one action was reused for another.");
assert(!stepUpGrantDecision({ ...grant, requested: "support-suspend", actorId: "other", now, nonce: "b".repeat(32) }), "Another administrator reused the grant.");
assert(!stepUpGrantDecision({ ...grant, requested: "support-suspend", actorId: "admin", now: grant.expiresAt, nonce: "c".repeat(32) }), "An expired grant was accepted.");
assert(!stepUpGrantDecision({ ...grant, requested: "support-suspend", actorId: "admin", now, nonce: "a".repeat(32), usedNonces: ["a".repeat(32)] }), "A request was replayed.");
assert(!canActivateEnforcement({ verifiedFactor: false, grantAccepted: true, alreadyEnforced: false }).ok, "Enforcement was switched on without an authenticator.");
assert(canActivateEnforcement({ verifiedFactor: true, grantAccepted: true, alreadyEnforced: false }).ok, "A confirmed authenticator could not switch enforcement on.");

for (const file of ["app/api/cron/catalogue/route.ts", "app/api/cron/payouts/route.ts", "app/api/stripe/webhook/route.ts"]) {
  const source = readFileSync(file, "utf8");
  assert(!source.includes("admin-guard") && !source.includes("requireShopAdmin"), `${file} now depends on administrator sign-in.`);
}

console.log("administrator MFA checks passed");
