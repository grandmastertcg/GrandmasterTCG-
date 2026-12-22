import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

export const RATE_RULES = {
  checkout: { limit: 30, windowSeconds: 600, scope: "user" },
  "checkout-confirm": { limit: 60, windowSeconds: 600, scope: "user" },
  "photo-upload": { limit: 80, windowSeconds: 600, scope: "user" },
  "listing-create": { limit: 240, windowSeconds: 600, scope: "user" },
  "listing-update": { limit: 600, windowSeconds: 600, scope: "user" },
  "csv-import": { limit: 12, windowSeconds: 600, scope: "user" },
  "catalogue-search": { limit: 90, windowSeconds: 300, scope: "ip" },
  "catalogue-import": { limit: 40, windowSeconds: 600, scope: "user" },
  "catalogue-request": { limit: 30, windowSeconds: 3600, scope: "user" },
  "catalogue-admin": { limit: 15, windowSeconds: 600, scope: "user" },
  "market-read": { limit: 300, windowSeconds: 300, scope: "ip" },
  "payout-connect": { limit: 20, windowSeconds: 3600, scope: "user" },
  "inventory-read": { limit: 120, windowSeconds: 300, scope: "user" },
  "inventory-bulk": { limit: 30, windowSeconds: 600, scope: "user" },
  "inventory-export": { limit: 30, windowSeconds: 600, scope: "user" },
  "inventory-update": { limit: 40, windowSeconds: 600, scope: "user" },
  "inventory-history": { limit: 120, windowSeconds: 300, scope: "user" },
  "shop-profile": { limit: 30, windowSeconds: 600, scope: "user" },
  analytics: { limit: 60, windowSeconds: 300, scope: "user" },
  "basket-optimise": { limit: 30, windowSeconds: 300, scope: "user" },
  "collection-read": { limit: 120, windowSeconds: 300, scope: "user" },
  "collection-write": { limit: 60, windowSeconds: 300, scope: "user" },
  "collection-import": { limit: 6, windowSeconds: 600, scope: "user" },
  "scan-search": { limit: 30, windowSeconds: 300, scope: "user" },
  "bulk-upload": { limit: 40, windowSeconds: 600, scope: "user" },
  "bulk-read": { limit: 120, windowSeconds: 300, scope: "user" },
  "offer-read": { limit: 120, windowSeconds: 300, scope: "user" },
  "offer-write": { limit: 30, windowSeconds: 300, scope: "user" },
  "message-read": { limit: 120, windowSeconds: 300, scope: "user" },
  "message-write": { limit: 20, windowSeconds: 300, scope: "user" },
  "review-write": { limit: 10, windowSeconds: 3600, scope: "user" },
  "report-write": { limit: 10, windowSeconds: 3600, scope: "user" },
  "moderation-read": { limit: 60, windowSeconds: 300, scope: "user" },
  "moderation-write": { limit: 30, windowSeconds: 600, scope: "user" },
  "support-read": { limit: 40, windowSeconds: 300, scope: "user" },
  "support-write": { limit: 10, windowSeconds: 600, scope: "user" },
  "support-recovery": { limit: 3, windowSeconds: 3600, scope: "user" },
  "support-verify": { limit: 3, windowSeconds: 3600, scope: "user" },
  "mfa-step": { limit: 8, windowSeconds: 600, scope: "user" }
} as const;

export type RateAction = keyof typeof RATE_RULES;

/** The address Vercel assigns. A browser-supplied forwarding header is not used. */
export function requestAddress(request: { headers: { get(name: string): string | null } }) {
  const vercel = request.headers.get("x-vercel-forwarded-for");
  const real = request.headers.get("x-real-ip");
  const candidate = (vercel ?? real ?? "").split(",")[0]?.trim() ?? "";
  if (!/^[0-9a-fA-F:.]+$/.test(candidate) || candidate.length > 64) return null;
  return candidate;
}

/** A short hash. The address itself is not stored. */
export function addressToken(address: string) {
  const pepper = process.env.CRON_SECRET ?? "";
  return createHash("sha256").update(`${pepper}\n${address}`).digest("hex").slice(0, 24);
}

export function rateBucket(action: RateAction, userId: string | null, address: string | null) {
  const rule = RATE_RULES[action];
  if (rule.scope === "user" && userId) return `${action}:user:${userId}`.slice(0, 200);
  if (!address) return null;
  return `${action}:ip:${addressToken(address)}`;
}

/** Only a missing limit function may allow the request. Any other database error must not. */
export function limitUnavailable(message: string) {
  return /rate_limit_take|rate_limits/i.test(message) && /does not exist|schema cache|could not find|relation/i.test(message);
}

export function decideRateFailure(message: string) {
  return limitUnavailable(message) ? "allow" as const : "block" as const;
}

export function tooManyRequests(retryAfter: number) {
  const seconds = Math.max(1, Math.min(86400, Math.ceil(retryAfter)));
  return NextResponse.json(
    { error: `Too many requests. Try again in ${seconds} seconds.` },
    { status: 429, headers: { "Retry-After": String(seconds), "Cache-Control": "no-store" } }
  );
}

export function rateLimitBusy() {
  return NextResponse.json(
    { error: "Please try again in a moment." },
    { status: 503, headers: { "Retry-After": "5", "Cache-Control": "no-store" } }
  );
}

export async function enforceRateLimit(request: NextRequest, action: RateAction, userId?: string | null) {
  const bucket = rateBucket(action, userId ?? null, requestAddress(request));
  if (!bucket) return null;
  const rule = RATE_RULES[action];
  try {
    const { data, error } = await supabaseAdmin().rpc("rate_limit_take", {
      p_bucket: bucket,
      p_maximum: rule.limit,
      p_window_seconds: rule.windowSeconds
    });
    if (error) {
      if (decideRateFailure(error.message) === "allow") return null;
      console.error(`[rate-limit] ${action} could not be checked`);
      return rateLimitBusy();
    }
    const row = (Array.isArray(data) ? data[0] : data) as { allowed?: boolean; retry_after?: number } | null;
    if (!row || typeof row.allowed !== "boolean") return rateLimitBusy();
    if (!row.allowed) return tooManyRequests(Number(row.retry_after) || rule.windowSeconds);
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (decideRateFailure(message) === "allow") return null;
    console.error(`[rate-limit] ${action} could not be checked`);
    return rateLimitBusy();
  }
}
