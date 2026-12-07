const buckets = new Map<string, number[]>();
let tail = Promise.resolve();

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function takeSlot(provider: string) {
  const windowMs = 60_000;
  const limit = 30;
  const stamps = buckets.get(provider) ?? [];
  const now = Date.now();
  const recent = stamps.filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) {
    const wait = recent[0] + windowMs - now;
    if (wait > 8000) throw new Error("The card provider is busy. Try again in a moment.");
    await delay(wait);
    return takeSlot(provider);
  }
  recent.push(Date.now());
  buckets.set(provider, recent);
}

export function pace(provider: string) {
  const run = tail.then(() => takeSlot(provider));
  tail = run.then(() => undefined, () => undefined);
  return run;
}

export async function providerFetch<T>(provider: string, url: string): Promise<T> {
  let last = "The card provider could not be reached.";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await pace(provider);
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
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
