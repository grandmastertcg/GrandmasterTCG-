export const STEP_UP_MS = 5 * 60 * 1000;
export const STEP_UP_FUTURE_MS = 60 * 1000;

export const SENSITIVE_ACTIONS = [
  "sensitive-export",
  "support-record",
  "support-restrict",
  "support-suspend",
  "support-restore",
  "support-recovery",
  "support-verify",
  "refund-approve",
  "payout-release",
  "finance-settings",
  "commission-settings",
  "admin-permissions",
  "admin-mfa-enforce"
] as const;

export type SensitiveAction = (typeof SENSITIVE_ACTIONS)[number];

const EXPORT_USES = 6;

export function isSensitiveAction(action: string): action is SensitiveAction {
  return (SENSITIVE_ACTIONS as readonly string[]).includes(action);
}

export function stepUpUses(action: SensitiveAction) {
  return action === "sensitive-export" ? EXPORT_USES : 1;
}

export function supportStepAction(action: string): SensitiveAction | null {
  if (action === "restrict") return "support-restrict";
  if (action === "suspend") return "support-suspend";
  if (action === "restore") return "support-restore";
  if (action === "recovery") return "support-recovery";
  if (action === "verify") return "support-verify";
  return null;
}

export function refundStepAction(action: string): SensitiveAction | null {
  if (action === "refund") return "refund-approve";
  if (action === "release" || action === "approve") return "payout-release";
  return null;
}

type Amr = { method?: unknown; timestamp?: unknown };

export function assuranceLevel(aal: unknown) {
  return aal === "aal2" ? "aal2" : "aal1";
}

export function latestTotpAt(amr: unknown, now: number) {
  if (!Array.isArray(amr)) return null;
  let latest = 0;
  for (const entry of amr as Amr[]) {
    if (entry?.method !== "totp") continue;
    const timestamp = Number(entry.timestamp);
    if (!Number.isFinite(timestamp)) continue;
    const at = timestamp > 10_000_000_000 ? timestamp : timestamp * 1000;
    if (at > latest) latest = at;
  }
  if (!latest) return null;
  if (latest > now + STEP_UP_FUTURE_MS) return null;
  if (now - latest > STEP_UP_MS) return null;
  return latest;
}

export function adminAccess(input: { signedIn: boolean; admin: boolean; enforced: boolean; aal: string }) {
  if (!input.signedIn) return { status: 401 as const, error: "Administrator access required." };
  if (!input.admin) return { status: 403 as const, error: "Administrator access required." };
  if (input.enforced && assuranceLevel(input.aal) !== "aal2") {
    return { status: 403 as const, error: "Administrator sign-in needs an authenticator code.", code: "mfa_required" as const };
  }
  return { status: 200 as const };
}

/** A confirmation phrase never satisfies fresh authentication. */
export function reauthenticationAccepted(input: { required: boolean; grantAccepted: boolean }) {
  if (!input.required) return true;
  return input.grantAccepted;
}

export function freshAuthRequired(input: { enforced: boolean; verifiedFactor: boolean; storageReady: boolean }) {
  if (!input.storageReady) return false;
  return input.enforced || input.verifiedFactor;
}

export function canActivateEnforcement(input: { verifiedFactor: boolean; grantAccepted: boolean; alreadyEnforced: boolean }) {
  if (input.alreadyEnforced) return { ok: true as const };
  if (!input.verifiedFactor || !input.grantAccepted) return { ok: false as const, error: "Enrol an authenticator app and confirm a new code before making it mandatory." };
  return { ok: true as const };
}

export function stepUpGrantDecision(input: {
  action: string;
  requested: string;
  adminId: string;
  actorId: string;
  expiresAt: number;
  now: number;
  nonce: string;
  usedNonces: string[];
  maxUses: number;
}) {
  if (input.action !== input.requested || input.adminId !== input.actorId) return false;
  if (input.expiresAt <= input.now) return false;
  if (!/^[A-Za-z0-9]{16,80}$/.test(input.nonce)) return false;
  if (input.usedNonces.includes(input.nonce)) return false;
  if (input.usedNonces.length >= input.maxUses) return false;
  return true;
}

export function readTokenClaims(token: string) {
  const parts = token.split(".");
  if (parts.length < 2) return { aal: "aal1" as const, amr: [] as unknown[] };
  try {
    const json = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { aal?: unknown; amr?: unknown };
    return { aal: assuranceLevel(json.aal), amr: Array.isArray(json.amr) ? json.amr : [] };
  } catch {
    return { aal: "aal1" as const, amr: [] as unknown[] };
  }
}
