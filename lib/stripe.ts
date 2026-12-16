import Stripe from "stripe";

function sandboxContext() {
  const context = process.env.STRIPE_ACCOUNT_CONTEXT?.trim();
  if (!context) return null;
  if (!/^acct_[A-Za-z0-9]+$/.test(context)) throw new Error("Stripe is not configured.");
  return context;
}

function productionSandboxBlocked() {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

function liveKey(key: string) {
  return key.startsWith("sk_" + "live") || key.startsWith("rk_" + "live");
}

export type StripeBalanceMode = "live" | "test" | "rejected";

/** Production accepts a live balance. A sandbox context accepts a test balance. A mixed pair is rejected. */
export function stripeBalanceMode(): StripeBalanceMode {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const context = process.env.STRIPE_ACCOUNT_CONTEXT?.trim() ?? "";
  const live = liveKey(key);
  if ((productionSandboxBlocked() && (Boolean(context) || !live)) || (Boolean(context) && live)) return "rejected";
  return live && !context ? "live" : "test";
}

export function connectedBalanceAccepted(mode: StripeBalanceMode, livemode: boolean | null | undefined, required = true) {
  if (mode === "rejected") return false;
  if (typeof livemode !== "boolean") return !required;
  return livemode === (mode === "live");
}

export function readingLivemode(value: object) {
  const mode = (value as { livemode?: unknown }).livemode;
  return typeof mode === "boolean" ? mode : undefined;
}

/** Auth headers for raw Stripe requests. A local sandbox session adds its account context and stays in test mode. */
export function stripeAuthHeaders(extra: Record<string, string> = {}) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured.");
  if (productionSandboxBlocked() && (sandboxContext() || !liveKey(key))) throw new Error("Stripe is not configured.");
  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, ...extra };
  const context = sandboxContext();
  if (context) {
    if (liveKey(key)) throw new Error("Stripe is not configured.");
    const account = extra["Stripe-Account"] ?? extra["stripe-account"];
    headers["Stripe-Context"] = account ? `${context}/${account}` : context;
    delete headers["Stripe-Account"];
    delete headers["stripe-account"];
    headers["Stripe-Livemode"] = "false";
  }
  return headers;
}

type NodeHttpClient = {
  getClientName: () => string;
  makeRequest: (
    host: string,
    port: number,
    path: string,
    method: string,
    headers: Record<string, string>,
    requestData: string | null,
    protocol: string,
    timeout: number
  ) => Promise<unknown>;
};

export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured.");
  const context = sandboxContext();
  if (productionSandboxBlocked() && (context || !liveKey(key))) throw new Error("Stripe is not configured.");
  if (!context) return new Stripe(key);
  if (liveKey(key)) throw new Error("Stripe is not configured.");
  const stripeWithClient = Stripe as unknown as {
    createNodeHttpClient: () => NodeHttpClient;
    HttpClient: new () => NodeHttpClient;
  };
  const inner = stripeWithClient.createNodeHttpClient();
  const httpClient = new stripeWithClient.HttpClient();
  httpClient.getClientName = () => inner.getClientName();
  httpClient.makeRequest = (host, port, path, method, headers, requestData, protocol, timeout) => {
    const account = headers["Stripe-Account"] ?? headers["stripe-account"];
    headers["Stripe-Context"] = account ? `${context}/${account}` : context;
    delete headers["Stripe-Account"];
    delete headers["stripe-account"];
    headers["Stripe-Livemode"] = "false";
    return inner.makeRequest(host, port, path, method, headers, requestData, protocol, timeout);
  };
  return new Stripe(key, { httpClient: httpClient as unknown as Stripe.HttpClient });
}
