import { NextRequest, NextResponse } from "next/server";
import { requireFreshAuth, requireShopAdmin } from "@/lib/admin-guard";
import { activeRates, formatRate, readRateBps } from "@/lib/commission";
import { activateCommissionSchedule, readCommissionAudit, readCommissionSchedule, writeCommissionSchedule, writeDiscountApproval } from "@/lib/commission-store";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const schedule = await readCommissionSchedule();
  const rates = activeRates(schedule);
  const audit = await readCommissionAudit();
  return privateJson({
    stored: schedule.stored,
    published: schedule.published,
    livePrivateBps: rates.privateBps,
    liveBusinessBps: rates.businessBps,
    proposedPrivateBps: schedule.proposedPrivateBps,
    proposedBusinessBps: schedule.proposedBusinessBps,
    livePrivateLabel: formatRate(rates.privateBps),
    liveBusinessLabel: formatRate(rates.businessBps),
    proposedPrivateLabel: formatRate(schedule.proposedPrivateBps),
    proposedBusinessLabel: formatRate(schedule.proposedBusinessBps),
    capPence: rates.capPence,
    audit
  });
}

export async function POST(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  if (!admin.fresh) return privateJson({ error: "This action needs a new authenticator code.", code: "step_up_required" }, 403);
  const confirmed = await requireFreshAuth(request, admin, "commission-settings");
  if (!confirmed.ok) return confirmed.response;
  const body = await request.json().catch(() => null) as {
    proposedPrivateBps?: unknown;
    proposedBusinessBps?: unknown;
    activate?: unknown;
    sellerId?: unknown;
    approved?: unknown;
    note?: unknown;
  } | null;
  if (!body) return privateJson({ error: "The commission change could not be read." }, 400);

  if (typeof body.sellerId === "string") {
    if (!/^[0-9a-f-]{36}$/i.test(body.sellerId)) return privateJson({ error: "That seller could not be found." }, 400);
    if (body.sellerId === admin.id) return privateJson({ error: "A seller cannot approve their own discounted rate." }, 403);
    if (body.approved !== true && body.approved !== false) return privateJson({ error: "Choose approve or decline." }, 400);
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
    const saved = await writeDiscountApproval({ adminId: admin.id, sellerId: body.sellerId, approved: body.approved, note });
    if ("refused" in saved && saved.refused) return privateJson({ error: "A seller cannot approve their own discounted rate." }, 403);
    if (!saved.stored) return privateJson({ error: "The commission schedule is not in the database yet." }, 409);
    return privateJson({ ok: true, duplicate: saved.duplicate === true });
  }

  if (body.activate === true) {
    const saved = await activateCommissionSchedule(admin.id);
    if (!saved.stored) return privateJson({ error: "The commission schedule is not in the database yet." }, 409);
    if (saved.duplicate) return privateJson({ error: "Those rates are already active." }, 409);
    return privateJson({ ok: true, published: true });
  }
  if (body.activate != null && body.activate !== false) {
    return privateJson({ error: "Choose whether to activate the proposed rates." }, 400);
  }

  const current = await readCommissionSchedule();
  const proposedPrivateBps = body.proposedPrivateBps == null ? current.proposedPrivateBps : readRateBps(body.proposedPrivateBps);
  const proposedBusinessBps = body.proposedBusinessBps == null ? current.proposedBusinessBps : readRateBps(body.proposedBusinessBps);
  if (proposedPrivateBps == null || proposedBusinessBps == null) {
    return privateJson({ error: "Each commission rate must be a whole number of tenths of a percent, from 0% to 20%." }, 400);
  }
  const saved = await writeCommissionSchedule({
    adminId: admin.id,
    proposedPrivateBps,
    proposedBusinessBps
  });
  if (!saved.stored) return privateJson({ error: "The commission schedule is not in the database yet." }, 409);
  return privateJson({ ok: true, published: current.published, duplicate: saved.duplicate === true });
}
