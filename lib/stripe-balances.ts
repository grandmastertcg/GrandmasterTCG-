import { accountNegativePence, connectedShortfall } from "@/lib/exposure";
import { connectedBalanceAccepted, readingLivemode, stripeBalanceMode, stripeClient } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";

export type ConnectedReading = {
  reservedPence: number;
  negativeBalancePence: number;
  shortfallPence: number;
  pendingFundsPence: number;
};

function gbp(rows: { amount: number; currency: string }[] | null | undefined) {
  const amount = rows?.find((row) => row.currency === "gbp")?.amount;
  return Number.isInteger(amount) ? amount ?? 0 : null;
}

/** A failed or incomplete Stripe read is null. Callers must not replace it with zero. */
export async function readConnectedExposure(): Promise<ConnectedReading | null> {
  try {
    const stripe = stripeClient();
    const accounts = await supabaseAdmin().from("seller_payout_accounts").select("stripe_account_id");
    if (accounts.error) return null;
    const mode = stripeBalanceMode();
    const platform = await stripe.balance.retrieve();
    if (!connectedBalanceAccepted(mode, platform.livemode)) return null;
    const statedRaw = (platform as unknown as { connect_reserved?: { amount: number; currency: string }[] }).connect_reserved;
    const statedReserve = Array.isArray(statedRaw) ? (gbp(statedRaw) ?? 0) : null;
    let negative = 0;
    let pendingFunds = 0;
    for (const row of accounts.data ?? []) {
      const accountId = row.stripe_account_id;
      if (!accountId) return null;
      const balance = await stripe.balance.retrieve(undefined, { stripeAccount: accountId });
      if (!connectedBalanceAccepted(mode, balance.livemode)) return null;
      const available = gbp(balance.available);
      const pending = gbp(balance.pending);
      const owed = available == null || pending == null ? null : accountNegativePence(available, pending);
      if (owed == null || pending == null) return null;
      negative += owed;
      pendingFunds += Math.max(0, pending);
    }
    let reservedNet = 0;
    let startingAfter = "";
    for (let page = 0; page < 20; page += 1) {
      const listed = await stripe.balanceTransactions.list({
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {})
      });
      if (listed.data.some((row) => !connectedBalanceAccepted(mode, readingLivemode(row), false))) return null;
      if (listed.data.some((row) => row.currency === "gbp" && row.reporting_category === "connect_reserved_funds" && !Number.isInteger(row.net))) return null;
      for (const row of listed.data) {
        if (row.currency === "gbp" && row.reporting_category === "connect_reserved_funds") reservedNet += row.net;
      }
      if (!listed.has_more || listed.data.length === 0) break;
      startingAfter = listed.data[listed.data.length - 1]?.id ?? "";
      if (!startingAfter) return null;
      if (page === 19 && listed.has_more) return null;
    }
    const fromTransactions = Math.abs(Math.min(0, reservedNet));
    if (statedReserve != null && statedReserve !== fromTransactions) return null;
    const reservedPence = statedReserve ?? fromTransactions;
    const shortfall = connectedShortfall(reservedPence, negative);
    if (shortfall == null) return null;
    return { reservedPence, negativeBalancePence: negative, shortfallPence: shortfall, pendingFundsPence: pendingFunds };
  } catch {
    return null;
  }
}
