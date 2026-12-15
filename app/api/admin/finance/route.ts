import { NextRequest, NextResponse } from "next/server";
import { shopFinance } from "@/lib/finance-report";
import { reconcileReversalBooks } from "@/lib/fulfillment";
import { combinedFeeScenario, dashboardLines, DEFAULT_MODEL, feeScenarios, HOSTING_ASSUMPTION, minimumComparison, pounds, PROPOSED_MINIMUM_ORDER_PENCE, recordedMoney, reserveStress, sensitivityModel, volumeModel } from "@/lib/loss-prevention";
import { userFromRequest } from "@/lib/require-user";
import { debtKindLabel } from "@/lib/seller-debt";
import { budgetMark, normaliseSchedule, riskStress, STRIPE_DIRECT_CHARGE_STUDY, STRIPE_PRICING_FINDING } from "@/lib/risk-controls";
import { decideRiskReview, pendingRiskReviews, readRiskControls, riskSnapshot, writeRiskControls, writeSellerApproval } from "@/lib/risk-store";
import { readMinimumOrder, sellerDebtReport, writeMinimumOrder } from "@/lib/shop-settings";
import { readConnectedExposure } from "@/lib/stripe-balances";
import { stripeClient } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";

async function requireAdmin(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return null;
  const { data: admin } = await supabaseAdmin().from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return admin ? user : null;
}

function gbpBalance(rows: { amount: number; currency: string }[] | null | undefined) {
  return rows?.find((row) => row.currency === "gbp")?.amount ?? null;
}

export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const db = supabaseAdmin();
  const { data, error } = await db.from("shipments").select("id,refunded_at,stripe_fee_pence,commission_pence,proceeds_pence,transfer_id,payout_error,hold_kind");
  if (error) return NextResponse.json({ error: "The financial report could not be loaded." }, { status: 500 });
  const orders = await db.from("orders").select("status,stripe_fee_pence");
  if (orders.error) return NextResponse.json({ error: "The financial report could not be loaded." }, { status: 500 });
  let booksConfirmed = false;
  try {
    booksConfirmed = (await reconcileReversalBooks()).confirmed;
  } catch {
    booksConfirmed = false;
  }
  const connected = await readConnectedExposure();
  const shop = shopFinance(data ?? [], connected ? { reservedPence: connected.reservedPence, negativeBalancePence: connected.negativeBalancePence } : null);
  const recorded = recordedMoney(orders.data ?? [], data ?? []);
  const debt = await sellerDebtReport();
  shop.outstandingDebtPence = Math.max(shop.outstandingDebtPence, debt.outstandingPence);
  recorded.outstandingDebtPence = shop.outstandingDebtPence;
  recorded.recoveredDebtPence = debt.recoveredPence;
  const minimum = await readMinimumOrder();
  let stripe: { livemode: boolean; availablePence: number | null; pendingPence: number | null } | null = null;
  if (process.env.STRIPE_SECRET_KEY) {
    try {
      const balance = await stripeClient().balance.retrieve();
      stripe = {
        livemode: balance.livemode,
        availablePence: gbpBalance(balance.available),
        pendingPence: gbpBalance(balance.pending)
      };
    } catch {
      stripe = null;
    }
  }
  return NextResponse.json({
    shop,
    stripe,
    booksConfirmed,
    sellerPendingPence: connected?.pendingFundsPence ?? null,
    minimum,
    lines: dashboardLines(recorded),
    comparison: minimumComparison().map((row) => ({
      minimum: pounds(row.cardPence),
      commission: pounds(row.commissionPence),
      estimatedFee: pounds(row.estimatedFeePence),
      shopKeeps: pounds(row.shopKeepsPence),
      refundLoss: pounds(row.shopLosesOnRefundPence),
      refundRate: `${(row.refundRateBeforeLossBps / 100).toFixed(1)}%`
    })),
    scenarios: (() => {
      const model = feeScenarios();
      const line = (label: string, row: { extraPence: number; netPence: number; note: string }) =>
        `${label}: estimated result ${pounds(row.netPence)}. Unconfirmed amount ${pounds(row.extraPence)}. ${row.note}`;
      return [
        line("No additional Connect fees", model.none),
        line("£2 per active connected account", model.connect),
        line("Published payout fees", model.payout),
        line("Radar 8p per payment and 75p per active account", model.radar),
        line("VAT at 20% of kept commission, illustrative", model.vat),
        line("Connect, payout, and Radar together", combinedFeeScenario())
      ];
    })(),
    stress: reserveStress().map((row) => `${row.name}: exposure ${pounds(row.exposurePence)}. ${row.coveredByPlanningReserve ? "The £200 planning figure covers this case." : "The £200 planning figure does not cover this case."} This case needs ${pounds(row.recommendedReservePence)}.`),
    debtEvents: debt.events.map((event) => `${debtKindLabel(event.kind)} · ${pounds(event.amountPence)} · balance afterwards ${pounds(event.balanceAfterPence)}. ${event.note}`),
    debtStored: debt.stored,
    sensitivity: (() => {
      const model = sensitivityModel();
      const line = (label: string, row: { estimatedNetPence: number; estimatedNetIfDisputeFeeStaysPence: number; shownConnectPence: number; publishedConnectPence: number; publishedPayoutPence: number }) =>
        `${label}: estimated result ${pounds(row.estimatedNetPence)} if dispute fees are recovered later, ${pounds(row.estimatedNetIfDisputeFeeStaysPence)} if they are not. Shown Connect ${pounds(row.shownConnectPence)}, published Connect ${pounds(row.publishedConnectPence)}, published payout estimate ${pounds(row.publishedPayoutPence)}. The last three are not invoices.`;
      return [
        ...model.refunds.map((row) => line(`£10,000 of cards, refunds ${(row.refundRateBps / 100).toFixed(0)}%`, row)),
        ...model.disputes.map((row) => line(`£10,000 of cards, disputes ${(row.disputeRateBps / 100).toFixed(1)}%`, row)),
        ...model.orderValues.map((row) => line(`£10,000 of cards, average order ${pounds(row.averageCardPence)}`, row)),
        ...model.sellers.map((row) => line(`£10,000 of cards, ${row.activeSellers} active sellers`, row))
      ];
    })(),
    volume: volumeModel().map((row) => ({
      sales: pounds(row.cardSalesPence),
      commission: pounds(row.grossCommissionPence),
      net: pounds(row.estimatedNetPence),
      netIfDisputesStay: pounds(row.estimatedNetIfDisputeFeeStaysPence),
      reserve: pounds(row.recommendedReservePence)
    })),
    risk: await (async () => {
      const snapshot = await riskSnapshot();
      const known = snapshot.exposurePence != null;
      const mark = known ? budgetMark(snapshot.exposurePence ?? 0, snapshot.schedule) : null;
      return {
        enabled: snapshot.enabled,
        stored: snapshot.stored,
        budget: pounds(snapshot.schedule.budgetPence),
        exposure: known ? pounds(snapshot.exposurePence ?? 0) : "Not available",
        debt: snapshot.debtPence == null ? "Not available" : pounds(snapshot.debtPence),
        parcelTails: snapshot.parcelTailsPence == null ? "Not available" : pounds(snapshot.parcelTailsPence),
        window: snapshot.windowPence == null ? "Not available" : pounds(snapshot.windowPence),
        older: snapshot.olderPence == null ? "Not available" : pounds(snapshot.olderPence),
        reservations: snapshot.reservationPence == null ? "Not available" : pounds(snapshot.reservationPence),
        acceptedOffers: snapshot.acceptedOfferPence == null ? "Not available" : pounds(snapshot.acceptedOfferPence),
        reviewLine: mark ? pounds(mark.reviewPence) : "Not available",
        warning: mark ? (mark.warning ? "At or above the warning line." : "Below the warning line.") : "Exposure could not be calculated.",
        review: mark ? (mark.review ? "At or above the manual-review line. A new order waits for approval and the buyer is not charged." : "Below the manual-review line.") : "Exposure could not be calculated.",
        reviews: await pendingRiskReviews(),
        tiers: snapshot.schedule.tiers.map((tier) => tier.successfulOrders === 0 ? `New seller: ${pounds(tier.limitPence)}` : `${tier.successfulOrders} completed orders: ${pounds(tier.limitPence)}`),
        approved: pounds(snapshot.schedule.approvedLimitPence),
        stress: riskStress(snapshot.schedule).map((row) => `${row.name}: ${pounds(row.exposurePence)}. ${row.covered ? "Inside the risk budget." : "Outside the risk budget."}`),
        stripe: `${STRIPE_PRICING_FINDING.handlesPricing} ${STRIPE_PRICING_FINDING.youHandlePricing} ${STRIPE_PRICING_FINDING.directCharges} ${STRIPE_PRICING_FINDING.currentShape} ${STRIPE_PRICING_FINDING.compatibility} ${STRIPE_PRICING_FINDING.decision}`,
        directChargeStudy: `${STRIPE_DIRECT_CHARGE_STUDY.liability} ${STRIPE_DIRECT_CHARGE_STUDY.reserves} ${STRIPE_DIRECT_CHARGE_STUDY.fees} ${STRIPE_DIRECT_CHARGE_STUDY.basket} ${STRIPE_DIRECT_CHARGE_STUDY.accounts} ${STRIPE_DIRECT_CHARGE_STUDY.decision}`
      };
    })(),
    assumptions: {
      averageOrder: pounds(DEFAULT_MODEL.averageCardPence),
      postage: pounds(DEFAULT_MODEL.postagePence),
      refundRate: "2%",
      disputeRate: "0.2%",
      sellers: DEFAULT_MODEL.activeSellers,
      hosting: HOSTING_ASSUMPTION,
      proposedMinimum: pounds(PROPOSED_MINIMUM_ORDER_PENCE)
    }
  });
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Please sign in as the shop." }, { status: 401 });
  const body = await request.json().catch(() => null) as {
    enabled?: unknown;
    minimumPence?: unknown;
    riskEnabled?: unknown;
    budgetPence?: unknown;
    approveSellerId?: unknown;
    approved?: unknown;
    approvalNote?: unknown;
    reviewId?: unknown;
    reviewDecision?: unknown;
  } | null;
  if (body && body.reviewId != null) {
    const reviewId = Number(body.reviewId);
    if (!Number.isInteger(reviewId) || reviewId < 1) {
      return NextResponse.json({ error: "That review could not be found." }, { status: 400 });
    }
    const decision = body.reviewDecision === "approve";
    if (body.reviewDecision !== "approve" && body.reviewDecision !== "decline") {
      return NextResponse.json({ error: "Choose approve or decline." }, { status: 400 });
    }
    const saved = await decideRiskReview(reviewId, decision);
    if (!saved.stored) {
      return NextResponse.json({ error: "Risk reviews are not in the database yet." }, { status: 409 });
    }
    return NextResponse.json({ ok: true, updated: saved.updated });
  }
  if (body && (Object.prototype.hasOwnProperty.call(body, "riskEnabled") || typeof body.approveSellerId === "string")) {
    if (typeof body.approveSellerId === "string" && body.approveSellerId) {
      if (!/^[0-9a-f-]{36}$/i.test(body.approveSellerId)) {
        return NextResponse.json({ error: "Enter the seller’s account id." }, { status: 400 });
      }
      const approval = await writeSellerApproval(body.approveSellerId, body.approved === true, String(body.approvalNote ?? ""));
      if (!approval.stored) {
        return NextResponse.json({ error: "Seller approval is waiting for the database change. Nothing was saved, and no debt was cleared." }, { status: 409 });
      }
    }
    if (Object.prototype.hasOwnProperty.call(body, "riskEnabled")) {
      const current = await readRiskControls();
      const schedule = normaliseSchedule({
        ...current.schedule,
        budgetPence: body.budgetPence == null ? current.schedule.budgetPence : Number(body.budgetPence)
      });
      if (body.riskEnabled === true && schedule.budgetPence < 1) {
        return NextResponse.json({ error: "Enter a risk budget before turning the control on." }, { status: 400 });
      }
      const saved = await writeRiskControls(body.riskEnabled === true, schedule);
      if (!saved.stored) {
        return NextResponse.json({ error: "The risk control is waiting for approval and is not in the database yet. Checkout is unchanged." }, { status: 409 });
      }
    }
    return NextResponse.json({ ok: true, risk: await readRiskControls() });
  }
  const minimumPence = Number(body?.minimumPence);
  if (!Number.isInteger(minimumPence) || minimumPence < 0 || minimumPence > 250000) {
    return NextResponse.json({ error: "Enter a minimum between £0 and £2,500." }, { status: 400 });
  }
  if (body?.enabled === true && minimumPence < 1) {
    return NextResponse.json({ error: "Enter the minimum before turning it on. £5 is the proposed start." }, { status: 400 });
  }
  const saved = await writeMinimumOrder(body?.enabled === true, minimumPence);
  if (!saved.stored) {
    return NextResponse.json({ error: "The minimum order setting is waiting for approval and is not in the database yet. Checkout is unchanged." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, minimum: await readMinimumOrder() });
}
