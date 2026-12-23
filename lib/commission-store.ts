import {
  COMMISSION_CAP_PENCE,
  DEFAULT_COMMISSION_SCHEDULE,
  activeRates,
  commissionForSellers,
  commissionOnBasket,
  readRateBps,
  sellerRateBps,
  splitCommission,
  type CommissionSchedule,
  type SellerCommissionShare
} from "@/lib/commission";
import { supabaseAdmin } from "@/lib/supabase";

function missing(message: string) {
  return /commission_schedule|seller_commission_approvals|commission_rate_bps|commission_private_bps|schema cache/i.test(message);
}

export async function readCommissionSchedule(): Promise<CommissionSchedule> {
  const row = await supabaseAdmin().from("commission_schedule").select("live_private_bps,live_business_bps,proposed_private_bps,proposed_business_bps,published,cap_pence").eq("id", 1).maybeSingle();
  if (row.error) {
    if (missing(row.error.message)) return DEFAULT_COMMISSION_SCHEDULE;
    throw new Error("The commission schedule could not be read.");
  }
  if (!row.data) return { ...DEFAULT_COMMISSION_SCHEDULE, stored: true };
  const livePrivateBps = readRateBps(row.data.live_private_bps) ?? DEFAULT_COMMISSION_SCHEDULE.livePrivateBps;
  const liveBusinessBps = readRateBps(row.data.live_business_bps) ?? DEFAULT_COMMISSION_SCHEDULE.liveBusinessBps;
  const proposedPrivateBps = readRateBps(row.data.proposed_private_bps) ?? DEFAULT_COMMISSION_SCHEDULE.proposedPrivateBps;
  const proposedBusinessBps = readRateBps(row.data.proposed_business_bps) ?? DEFAULT_COMMISSION_SCHEDULE.proposedBusinessBps;
  return {
    livePrivateBps,
    liveBusinessBps,
    proposedPrivateBps,
    proposedBusinessBps,
    published: row.data.published === true,
    capPence: row.data.cap_pence === COMMISSION_CAP_PENCE ? COMMISSION_CAP_PENCE : COMMISSION_CAP_PENCE,
    stored: true
  };
}

export async function readDiscountApprovals(sellerIds: string[]) {
  const approved = new Set<string>();
  const ids = sellerIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!ids.length) return approved;
  const rows = await supabaseAdmin().from("seller_commission_approvals").select("seller_id,approved").in("seller_id", ids);
  if (rows.error) {
    if (missing(rows.error.message)) return approved;
    throw new Error("The business commission approvals could not be read.");
  }
  for (const row of rows.data ?? []) {
    if (row.approved === true && typeof row.seller_id === "string") approved.add(row.seller_id);
  }
  return approved;
}

export async function sellerCommissionRate(sellerId: string | null, sellerBusiness: boolean) {
  const schedule = await readCommissionSchedule();
  const rates = activeRates(schedule);
  const approved = sellerId ? await readDiscountApprovals([sellerId]) : new Set<string>();
  return {
    schedule,
    rateBps: sellerRateBps({
      sellerBusiness,
      discountedApproved: Boolean(sellerId && approved.has(sellerId)),
      privateBps: rates.privateBps,
      businessBps: rates.businessBps
    })
  };
}

type Line = {
  seller_id: string | null;
  seller_business?: boolean;
  lineTotal: number;
  commission_pence: number;
  commission_rate_bps?: number;
};

export async function applyOrderCommission(lines: Line[], snapshot?: CommissionSchedule) {
  const schedule = snapshot ?? await readCommissionSchedule();
  const rates = activeRates(schedule);
  if (!schedule.stored) {
    const basketFee = commissionOnBasket(lines.reduce((sum, line) => sum + line.lineTotal, 0));
    splitCommission(basketFee, lines.map((line) => line.lineTotal)).forEach((share, index) => {
      lines[index].commission_pence = share;
      lines[index].commission_rate_bps = 350;
    });
    return {
      schedule,
      commissionPence: basketFee,
      sellers: [] as SellerCommissionShare[]
    };
  }

  const sellerIds = [...new Set(lines.map((line) => line.seller_id).filter((id): id is string => Boolean(id)))];
  const approved = await readDiscountApprovals(sellerIds);
  const groups = new Map<string, { sellerId: string | null; goodsPence: number; rateBps: number; indexes: number[] }>();
  lines.forEach((line, index) => {
    const key = line.seller_id || "shop";
    const current = groups.get(key) ?? {
      sellerId: line.seller_id,
      goodsPence: 0,
      rateBps: sellerRateBps({
        sellerBusiness: line.seller_business === true,
        discountedApproved: Boolean(line.seller_id && approved.has(line.seller_id)),
        privateBps: rates.privateBps,
        businessBps: rates.businessBps
      }),
      indexes: []
    };
    current.goodsPence += line.lineTotal;
    current.indexes.push(index);
    groups.set(key, current);
  });

  const charged = commissionForSellers(
    [...groups.entries()].map(([sellerKey, group]) => ({
      sellerKey,
      goodsPence: group.goodsPence,
      rateBps: group.rateBps
    })),
    rates.capPence
  );

  for (const share of charged.sellers) {
    const group = groups.get(share.sellerKey);
    if (!group) continue;
    const lineShares = splitCommission(share.commissionPence, group.indexes.map((index) => lines[index].lineTotal));
    group.indexes.forEach((index, offset) => {
      lines[index].commission_pence = lineShares[offset] ?? 0;
      lines[index].commission_rate_bps = share.rateBps;
    });
  }

  return { schedule, commissionPence: charged.commissionPence, sellers: charged.sellers };
}

export async function writeCommissionSchedule(input: {
  adminId: string;
  proposedPrivateBps: number;
  proposedBusinessBps: number;
}) {
  const previous = await readCommissionSchedule();
  if (!previous.stored) return { stored: false as const };
  if (previous.proposedPrivateBps === input.proposedPrivateBps && previous.proposedBusinessBps === input.proposedBusinessBps) {
    return { stored: true as const, previous, duplicate: true as const };
  }
  const saved = await supabaseAdmin().from("commission_schedule").upsert({
    id: 1,
    live_private_bps: previous.livePrivateBps,
    live_business_bps: previous.liveBusinessBps,
    proposed_private_bps: input.proposedPrivateBps,
    proposed_business_bps: input.proposedBusinessBps,
    published: previous.published,
    cap_pence: COMMISSION_CAP_PENCE,
    updated_at: new Date().toISOString(),
    updated_by: input.adminId
  }, { onConflict: "id" });
  if (saved.error) {
    if (missing(saved.error.message)) return { stored: false as const };
    throw new Error(saved.error.message);
  }
  const logged = await supabaseAdmin().from("commission_schedule_audit").insert({
    admin_id: input.adminId,
    action: "configure",
    previous_private_bps: previous.proposedPrivateBps,
    previous_business_bps: previous.proposedBusinessBps,
    new_private_bps: input.proposedPrivateBps,
    new_business_bps: input.proposedBusinessBps,
    previous_published: previous.published,
    new_published: previous.published
  });
  if (logged.error) throw new Error("The commission change could not be recorded.");
  return { stored: true as const, previous, duplicate: false as const };
}

export async function activateCommissionSchedule(adminId: string) {
  const previous = await readCommissionSchedule();
  if (!previous.stored) return { stored: false as const };
  if (previous.published && previous.livePrivateBps === previous.proposedPrivateBps && previous.liveBusinessBps === previous.proposedBusinessBps) {
    return { stored: true as const, previous, duplicate: true as const };
  }
  const saved = await supabaseAdmin().from("commission_schedule").upsert({
    id: 1,
    live_private_bps: previous.proposedPrivateBps,
    live_business_bps: previous.proposedBusinessBps,
    proposed_private_bps: previous.proposedPrivateBps,
    proposed_business_bps: previous.proposedBusinessBps,
    published: true,
    cap_pence: COMMISSION_CAP_PENCE,
    updated_at: new Date().toISOString(),
    updated_by: adminId
  }, { onConflict: "id" });
  if (saved.error) {
    if (missing(saved.error.message)) return { stored: false as const };
    throw new Error(saved.error.message);
  }
  const logged = await supabaseAdmin().from("commission_schedule_audit").insert({
    admin_id: adminId,
    action: "publish",
    previous_private_bps: previous.livePrivateBps,
    previous_business_bps: previous.liveBusinessBps,
    new_private_bps: previous.proposedPrivateBps,
    new_business_bps: previous.proposedBusinessBps,
    previous_published: previous.published,
    new_published: true
  });
  if (logged.error) throw new Error("The commission change could not be recorded.");
  return { stored: true as const, previous, duplicate: false as const };
}

export async function writeDiscountApproval(input: { adminId: string; sellerId: string; approved: boolean; note: string }) {
  if (input.adminId === input.sellerId) return { stored: false as const, refused: true as const };
  const current = await supabaseAdmin().from("seller_commission_approvals").select("approved").eq("seller_id", input.sellerId).maybeSingle();
  if (!current.error && current.data && current.data.approved === input.approved) {
    return { stored: true as const, duplicate: true as const };
  }
  const saved = await supabaseAdmin().from("seller_commission_approvals").upsert({
    seller_id: input.sellerId,
    approved: input.approved,
    approved_at: input.approved ? new Date().toISOString() : null,
    approved_by: input.approved ? input.adminId : null,
    note: input.note
  }, { onConflict: "seller_id" });
  if (saved.error) {
    if (missing(saved.error.message)) return { stored: false as const };
    throw new Error(saved.error.message);
  }
  const logged = await supabaseAdmin().from("commission_schedule_audit").insert({
    admin_id: input.adminId,
    action: input.approved ? "approve-discount" : "revoke-discount",
    seller_id: input.sellerId
  });
  if (logged.error) throw new Error("The commission change could not be recorded.");
  return { stored: true as const, duplicate: false as const };
}

export async function readCommissionAudit(limit = 20) {
  const rows = await supabaseAdmin().from("commission_schedule_audit").select("id,admin_id,action,previous_private_bps,previous_business_bps,new_private_bps,new_business_bps,previous_published,new_published,seller_id,created_at").order("created_at", { ascending: false }).limit(limit);
  if (rows.error) {
    if (missing(rows.error.message)) return [];
    throw new Error("The commission history could not be read.");
  }
  return rows.data ?? [];
}
