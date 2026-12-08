import { decideRateFailure } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase";

const buckets = new Map<string, number[]>();
let tail = Promise.resolve();

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const gaps: Record<string, number> = { scryfall: 120 };

async function takeSlot(provider: string) {
  const windowMs = 60_000;
  const limit = 30;
  const stamps = buckets.get(provider) ?? [];
  const now = Date.now();
  const recent = stamps.filter((stamp) => now - stamp < windowMs);
  const gap = gaps[provider] ?? 0;
  if (gap && recent.length) {
    const wait = recent[recent.length - 1] + gap - now;
    if (wait > 0) {
      if (wait > 8000) throw new Error("The card provider is busy. Try again in a moment.");
      await delay(wait);
      return takeSlot(provider);
    }
  }
  if (recent.length >= limit) {
    const wait = recent[0] + windowMs - now;
    if (wait > 8000) throw new Error("The card provider is busy. Try again in a moment.");
    await delay(wait);
    return takeSlot(provider);
  }
  recent.push(Date.now());
  buckets.set(provider, recent);
}

/** One database counter for every import worker. A second process cannot keep its own allowance of 30. */
export async function sharedProviderSlot(provider: string) {
  let data: unknown;
  let error: { message: string } | null = null;
  try {
    const result = await supabaseAdmin().rpc("rate_limit_take", {
      p_bucket: `provider:${provider}`.slice(0, 200),
      p_maximum: 30,
      p_window_seconds: 60
    });
    data = result.data;
    error = result.error;
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "";
    if (message.includes("Supabase environment variables are not configured.")) return;
    throw caught;
  }
  if (error) {
    if (decideRateFailure(error.message) === "allow") return;
    throw new Error("The card provider is busy. Try again in a moment.");
  }
  const row = (Array.isArray(data) ? data[0] : data) as { allowed?: boolean } | null;
  if (!row || row.allowed !== true) throw new Error("The card provider is busy. Try again in a moment.");
}

export function pace(provider: string) {
  const run = tail.then(() => takeSlot(provider));
  tail = run.then(() => undefined, () => undefined);
  return run;
}

export async function providerFetch<T>(provider: string, url: string, headers?: Record<string, string>): Promise<T> {
  let last = "The card provider could not be reached.";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await pace(provider);
      await sharedProviderSlot(provider);
      const response = await fetch(url, { cache: "no-store", headers, signal: AbortSignal.timeout(8000) });
      if (response.status === 404) throw new Error("That card was not found.");
      if (response.status === 429 || response.status >= 500) {
        last = `The card provider returned ${response.status}.`;
        await delay(400 * 2 ** attempt);
        continue;
      }
      if (!response.ok) throw new Error(`The card provider returned ${response.status}.`);
      return await response.json() as T;
    } catch (error) {
      if (error instanceof Error && error.message === "That card was not found.") throw error;
      last = error instanceof Error ? error.message : last;
      if (attempt === 2) break;
      await delay(400 * 2 ** attempt);
    }
  }
  throw new Error(last);
}
