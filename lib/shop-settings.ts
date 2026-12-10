import { PROPOSED_MINIMUM_ORDER_PENCE, type MinimumOrderSetting } from "@/lib/loss-prevention";
import { supabaseAdmin } from "@/lib/supabase";

export const MINIMUM_ORDER_OFF: MinimumOrderSetting = {
  enabled: false,
  minimumPence: PROPOSED_MINIMUM_ORDER_PENCE,
  stored: false
};

function missingTable(message: string) {
  return /shop_settings|schema cache/i.test(message);
}

/** The minimum stays off when the setting table has not been added. A card below £5 can still be listed. */
export async function readMinimumOrder(): Promise<MinimumOrderSetting> {
  const { data, error } = await supabaseAdmin().from("shop_settings").select("minimum_order_enabled,minimum_order_pence").eq("id", 1).maybeSingle();
  if (error) {
    if (missingTable(error.message)) return MINIMUM_ORDER_OFF;
    throw new Error(error.message);
  }
  if (!data) return { enabled: false, minimumPence: PROPOSED_MINIMUM_ORDER_PENCE, stored: true };
  const minimumPence = Number(data.minimum_order_pence);
  const safe = Number.isInteger(minimumPence) && minimumPence >= 0 ? minimumPence : PROPOSED_MINIMUM_ORDER_PENCE;
  return { enabled: data.minimum_order_enabled === true && safe > 0, minimumPence: safe, stored: true };
}

export async function writeMinimumOrder(enabled: boolean, minimumPence: number) {
  const { error } = await supabaseAdmin().from("shop_settings").upsert({
    id: 1,
    minimum_order_enabled: enabled,
    minimum_order_pence: minimumPence
  }, { onConflict: "id" });
  if (error) {
    if (missingTable(error.message)) return { stored: false as const };
    throw new Error(error.message);
  }
  return { stored: true as const };
}

/** The same debt already stored on the Stripe account, also stored against the seller, so a new payout account does not clear it. A missing table changes nothing. */
export async function recordedSellerDebt(userId: string) {
  const state = await sellerDebtState(userId);
  return state.owedPence;
}

/** A missing table is not a zero balance. A seller row of zero is a settled balance and stays authoritative. */
export async function sellerDebtState(userId: string) {
  const { data, error } = await supabaseAdmin().from("seller_recovery").select("owed_pence").eq("user_id", userId).maybeSingle();
  if (error) {
    if (/seller_recovery|schema cache/i.test(error.message)) return { stored: false, hasRow: false, owedPence: 0 };
    throw new Error(error.message);
  }
  if (!data) return { stored: true, hasRow: false, owedPence: 0 };
  const owed = Number(data.owed_pence);
  return { stored: true, hasRow: true, owedPence: Number.isInteger(owed) && owed > 0 ? owed : 0 };
}

export async function writeSellerDebt(userId: string, owedPence: number) {
  const owed = Math.max(0, Math.round(owedPence));
  const { error } = await supabaseAdmin().from("seller_recovery").upsert({ user_id: userId, owed_pence: owed }, { onConflict: "user_id" });
  if (error && !/seller_recovery|schema cache/i.test(error.message)) throw new Error(error.message);
}

const DEBT_KINDS = new Set(["reversal_failed", "dispute_fee", "payout_deduction", "chargeback_repaid", "balance_sync"]);

function debtStorageMissing(message: string) {
  return /apply_seller_debt|seller_debt_events|seller_recovery|schema cache|function/i.test(message);
}

/** Apply one debt change once. A missing table leaves the existing Stripe record unchanged by this call. */
export async function recordSellerDebtChange(input: {
  userId: string;
  stripeAccountId: string | null;
  shipmentId: string | null;
  kind: string;
  amountPence: number;
  eventKey: string;
  note: string;
}) {
  if (!DEBT_KINDS.has(input.kind) || !input.eventKey) return { stored: false, balancePence: 0 };
  const { data, error } = await supabaseAdmin().rpc("apply_seller_debt", {
    p_user: input.userId,
    p_key: input.eventKey,
    p_kind: input.kind,
    p_amount: Math.trunc(input.amountPence),
    p_shipment: input.shipmentId,
    p_account: input.stripeAccountId,
    p_note: input.note.slice(0, 500)
  });
  if (error) {
    if (debtStorageMissing(error.message)) return { stored: false, balancePence: 0 };
    throw new Error(error.message);
  }
  const balance = Number(data);
  return { stored: true, balancePence: Number.isFinite(balance) ? Math.max(0, Math.round(balance)) : 0 };
}

export async function sellerDebtReport() {
  const db = supabaseAdmin();
  const balances = await db.from("seller_recovery").select("owed_pence");
  if (balances.error) {
    if (debtStorageMissing(balances.error.message)) return { stored: false, outstandingPence: 0, recoveredPence: 0, events: [] as { kind: string; amountPence: number; balanceAfterPence: number; note: string; createdAt: string }[] };
    throw new Error(balances.error.message);
  }
  const outstandingPence = (balances.data ?? []).reduce((sum, row) => sum + Math.max(0, Number(row.owed_pence) || 0), 0);
  const recoveredRows = await db.from("seller_debt_events").select("amount_pence").eq("kind", "payout_deduction");
  if (recoveredRows.error) {
    if (debtStorageMissing(recoveredRows.error.message)) return { stored: false, outstandingPence: 0, recoveredPence: 0, events: [] };
    throw new Error(recoveredRows.error.message);
  }
  const recoveredPence = (recoveredRows.data ?? []).reduce((sum, row) => sum + Math.max(0, -Number(row.amount_pence || 0)), 0);
  const events = await db.from("seller_debt_events").select("kind,amount_pence,balance_after_pence,note,created_at").order("created_at", { ascending: false }).limit(30);
  if (events.error) {
    if (debtStorageMissing(events.error.message)) return { stored: true, outstandingPence, recoveredPence, events: [] };
    throw new Error(events.error.message);
  }
  return {
    stored: true,
    outstandingPence,
    recoveredPence,
    events: (events.data ?? []).map((row) => ({
      kind: String(row.kind),
      amountPence: Number(row.amount_pence) || 0,
      balanceAfterPence: Number(row.balance_after_pence) || 0,
      note: String(row.note ?? ""),
      createdAt: String(row.created_at ?? "")
    }))
  };
}
