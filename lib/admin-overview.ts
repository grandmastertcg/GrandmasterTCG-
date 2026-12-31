import { loadFinanceLedger } from "@/lib/finance-ledger";
import { loadAdminAudit } from "@/lib/admin-audit";
import { supabaseAdmin } from "@/lib/supabase";

function missing(message: string) {
  return /schema cache|does not exist|could not find/i.test(message);
}

async function countRows(table: string, filter?: { column: string; value: string | boolean }) {
  let query = supabaseAdmin().from(table).select("id", { count: "exact", head: true });
  if (filter) query = query.eq(filter.column, filter.value);
  const loaded = await query;
  if (loaded.error && missing(loaded.error.message)) return 0;
  if (loaded.error) throw new Error(`${table} could not be counted.`);
  return loaded.count ?? 0;
}

export async function loadAdminOverview() {
  const db = supabaseAdmin();
  const users = await db.auth.admin.listUsers({ perPage: 200 });
  const accounts = users.error ? 0 : users.data.users?.length ?? 0;
  const profiles = await db.from("seller_profiles").select("seller_id,seller_business,vacation");
  const listings = await db.from("products").select("id,stock,active,paused,catalogue_id,seller_id,seller_business,created_at");
  const orders = await db.from("orders").select("id,status");
  const shipments = await db.from("shipments").select("id,seller_id,shipped_at,delivered_at,refunded_at,hold_at,hold_kind,released_at,transfer_id,payout_error,proceeds_pence");
  const cases = await db.from("protection_cases").select("id,status,kind");
  const support = await db.from("seller_support_notes").select("id");
  const approvals = await db.from("seller_commission_approvals").select("seller_id,approved");
  const catalogue = await db.from("catalogue_cards").select("id", { count: "exact", head: true });
  const reviews = await db.from("catalogue_reviews").select("id,status");
  const events = await db.from("stripe_events").select("id,status,last_error");
  const controls = await db.from("seller_account_controls").select("user_id,selling");
  const recovery = await db.from("seller_recovery").select("user_id,owed_pence");

  const listingRows = listings.error && missing(listings.error.message) ? [] : listings.data ?? [];
  const profileRows = profiles.error && missing(profiles.error.message) ? [] : profiles.data ?? [];
  const orderRows = orders.error ? [] : orders.data ?? [];
  const shipmentRows = shipments.error ? [] : shipments.data ?? [];
  const caseRows = cases.error && missing(cases.error.message) ? [] : cases.data ?? [];
  const supportRows = support.error && missing(support.error.message) ? [] : support.data ?? [];
  const approvalRows = approvals.error && missing(approvals.error.message) ? [] : approvals.data ?? [];
  const reviewRows = reviews.error && missing(reviews.error.message) ? [] : reviews.data ?? [];
  const eventRows = events.error && missing(events.error.message) ? [] : events.data ?? [];
  const controlRows = controls.error && missing(controls.error.message) ? [] : controls.data ?? [];
  const recoveryRows = recovery.error && missing(recovery.error.message) ? [] : recovery.data ?? [];

  const privateSellers = profileRows.filter((row) => row.seller_business !== true).length;
  const businessSellers = profileRows.filter((row) => row.seller_business === true).length;
  const verifiedBusiness = approvalRows.filter((row) => row.approved === true).length;
  const suspended = controlRows.filter((row) => row.selling === "suspended").length;
  const restricted = controlRows.filter((row) => row.selling === "restricted").length;
  const activeListings = listingRows.filter((row) => row.active !== false && row.paused !== true);
  const stock = activeListings.reduce((sum, row) => sum + Math.max(0, row.stock ?? 0), 0);
  const linked = listingRows.filter((row) => row.catalogue_id).length;
  const paidOrders = orderRows.filter((row) => row.status === "paid").length;
  const completed = shipmentRows.filter((row) => row.delivered_at && !row.refunded_at).length;
  const delayed = shipmentRows.filter((row) => row.shipped_at && !row.delivered_at && !row.refunded_at).length;
  const missingDispatch = shipmentRows.filter((row) => !row.shipped_at && !row.refunded_at).length;
  const failedRefunds = shipmentRows.filter((row) => row.payout_error?.toLowerCase().includes("refund failed")).length;
  const disputes = shipmentRows.filter((row) => row.hold_kind === "chargeback").length;
  const pendingReviews = reviewRows.filter((row) => row.status === "pending" || !row.status).length;
  const pendingApprovals = approvalRows.filter((row) => row.approved !== true).length + pendingReviews;
  const openSupport = supportRows.length;
  const outstandingDebtAccounts = recoveryRows.filter((row) => (row.owed_pence ?? 0) > 0).length;
  const outstandingDebtPence = recoveryRows.reduce((sum, row) => sum + Math.max(0, row.owed_pence ?? 0), 0);
  const sellerExposurePence = shipmentRows.reduce((sum, row) => sum + (!row.refunded_at && !row.released_at ? Math.max(0, row.proceeds_pence ?? 0) : 0), 0);
  const pendingTransfers = shipmentRows.filter((row) => !row.refunded_at && !row.released_at && !row.transfer_id).length;
  const financialHolds = shipmentRows.filter((row) => row.hold_at && !row.refunded_at).length;
  const sellerIds = [...new Set(shipmentRows.map((row) => row.seller_id).filter(Boolean))];
  const completedBySeller = sellerIds.map((sellerId) => shipmentRows.filter((row) => row.seller_id === sellerId && row.delivered_at && !row.refunded_at).length);
  const refundedBySeller = sellerIds.map((sellerId) => shipmentRows.filter((row) => row.seller_id === sellerId && row.refunded_at).length);
  const sellersWithSales = completedBySeller.filter((count) => count > 0).length;
  const averageCompletedSales = sellersWithSales ? Math.round((completedBySeller.reduce((sum, count) => sum + count, 0) * 10) / sellersWithSales) / 10 : 0;
  const sellersWithRefunds = refundedBySeller.filter((count) => count > 0).length;
  const counterfeitReports = caseRows.filter((row) => row.kind === "counterfeit").length;
  const webhookErrors = eventRows.filter((row) => row.status === "failed" || row.last_error).length;
  const finance = await loadFinanceLedger();
  const audit = await loadAdminAudit(12);
  const alerts = [
    missingDispatch ? `${missingDispatch} parcels still need dispatch.` : "",
    delayed ? `${delayed} posted parcels are not yet delivered.` : "",
    failedRefunds ? `${failedRefunds} refunds failed.` : "",
    disputes ? `${disputes} parcels are on a chargeback hold.` : "",
    openSupport ? `${openSupport} support requests are open.` : "",
    webhookErrors ? `${webhookErrors} webhook events need review.` : "",
    outstandingDebtPence ? "Seller debt is outstanding." : "",
    counterfeitReports ? `${counterfeitReports} counterfeit reports need review.` : ""
  ].filter(Boolean);

  return {
    overview: {
      accounts,
      privateSellers,
      businessSellers,
      verifiedBusinessSellers: verifiedBusiness,
      activeAccounts: Math.max(0, accounts - suspended),
      suspendedAccounts: suspended,
      listings: listingRows.length,
      availableStock: stock,
      catalogueCards: catalogue.count ?? 0,
      catalogueCoverage: listingRows.length ? Math.round((linked * 1000) / listingRows.length) / 10 : 0,
      orders: orderRows.length,
      paidOrders,
      completedSales: completed,
      pendingApprovals,
      openSupport,
      restrictedAccounts: restricted
    },
    sellers: {
      verificationPending: approvalRows.filter((row) => row.approved !== true).length,
      businessDiscountApprovals: verifiedBusiness,
      suspendedAccounts: suspended,
      restrictedAccounts: restricted,
      outstandingDebtAccounts,
      outstandingDebtPence,
      financialExposurePence: sellerExposurePence,
      listingModeration: pendingReviews,
      counterfeitReports,
      sellersWithSales,
      averageCompletedSales,
      sellersWithRefunds
    },
    orders: {
      missingDispatch,
      delayed,
      refunds: shipmentRows.filter((row) => row.refunded_at).length,
      failedRefunds,
      disputes,
      openCases: caseRows.filter((row) => row.status !== "closed" && row.status !== "decided_refund" && row.status !== "decided_release").length,
      payoutEligible: shipmentRows.filter((row) => row.delivered_at && !row.refunded_at && !row.hold_at && !row.released_at).length,
      pendingTransfers,
      financialHolds
    },
    finance: {
      environment: finance.environment,
      pendingTransfers,
      financialHolds,
      lines: finance.lines.filter((item) => ["gmv", "commission", "processingFees", "sellerProceeds", "outstandingDebt", "unrecoverableLosses", "estimatedProfit", "recordedResults"].includes(item.key))
    },
    system: {
      webhookErrors,
      catalogueReviews: reviewRows.length,
      auditEvents: audit.length,
      backupNote: "Backup status is taken from the encrypted backup log. This page does not restore a backup.",
      databaseHealth: "Local or production reads use the existing service role. This page does not change schema."
    },
    alerts,
    recentActions: audit.map((row) => ({ action: row.action, createdAt: row.created_at, detail: row.detail }))
  };
}

export async function countAdminTable(table: string) {
  return countRows(table);
}
