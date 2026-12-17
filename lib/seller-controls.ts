import { sellingBlockMessage, sellingControlMissing, type SellingControl } from "@/lib/support-centre";
import { supabaseAdmin } from "@/lib/supabase";

/** A missing table leaves current selling and payout rules unchanged. */
export async function readSellingControl(userId: string): Promise<SellingControl | null> {
  const row = await supabaseAdmin().from("seller_account_controls").select("selling").eq("user_id", userId).maybeSingle();
  if (row.error) {
    if (sellingControlMissing(row.error.message)) return null;
    throw new Error("The selling check could not be completed.");
  }
  if (!row.data) return null;
  const selling = row.data.selling === "restricted" || row.data.selling === "suspended" ? row.data.selling : "open";
  return { selling };
}

export async function sellingBlocked(userId: string) {
  return sellingBlockMessage(await readSellingControl(userId));
}

export async function sellingBlockedResult(userId: string) {
  try {
    return { blocked: await sellingBlocked(userId), error: false as const };
  } catch {
    return { blocked: null, error: true as const };
  }
}

