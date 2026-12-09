import { stripeAuthHeaders } from "@/lib/stripe";

/** Stripe Accounts v2 version named by the marketplace account guide. */
export const STRIPE_V2_VERSION = "2026-11-18.preview";

export function sellerAccountBody(email: string, userId: string) {
  return {
    contact_email: email,
    display_name: "GrandmasterTCG seller",
    dashboard: "express" as const,
    identity: { country: "GB" },
    metadata: { user_id: userId },
    defaults: {
      responsibilities: {
        fees_collector: "application" as const,
        losses_collector: "application" as const
      }
    },
    configuration: {
      recipient: {
        capabilities: {
          stripe_balance: {
            stripe_transfers: { requested: true }
          }
        }
      }
    },
    include: ["configuration.recipient", "identity", "requirements"]
  };
}

export function sellerOnboardingBody(accountId: string, returnUrl: string, refreshUrl: string) {
  return {
    account: accountId,
    use_case: {
      type: "account_onboarding" as const,
      account_onboarding: {
        collection_options: { fields: "eventually_due" as const },
        return_url: returnUrl,
        refresh_url: refreshUrl
      }
    }
  };
}

export function hostedStripeUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.hostname !== "connect.stripe.com" && url.hostname !== "accounts.stripe.com") return null;
    return url.toString();
  } catch {
    return null;
  }
}

type StripeErrorBody = { error?: { message?: string } };

export async function stripeV2<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`https://api.stripe.com${path}`, {
    method: "POST",
    headers: stripeAuthHeaders({
      "Content-Type": "application/json",
      "Stripe-Version": STRIPE_V2_VERSION
    }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  const payload = await response.json().catch(() => null) as (T & StripeErrorBody) | null;
  if (!response.ok) {
    const message = payload?.error?.message;
    throw new Error(message && message.length < 240 ? message : "Stripe payouts could not be started.");
  }
  return payload as T;
}
