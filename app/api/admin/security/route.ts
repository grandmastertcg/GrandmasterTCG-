import { NextRequest, NextResponse } from "next/server";
import { requireFreshAuth, requireShopAdmin } from "@/lib/admin-guard";
import { recordAdminAudit } from "@/lib/admin-audit";
import { buildFraudSnapshot } from "@/lib/fraud-monitor";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const confirmed = await requireFreshAuth(request, admin, "sensitive-export");
  if (!confirmed.ok) return confirmed.response;
  const db = supabaseAdmin();
  const orders = await db.from("orders").select("id,total_pence,status");
  const shipments = await db.from("shipments").select("id,seller_id,refunded_at,hold_kind,released_at,proceeds_pence");
  const cases = await db.from("protection_cases").select("id,kind");
  const debt = await db.from("seller_recovery").select("user_id,owed_pence");
  const listings = await db.from("products").select("seller_id,created_at");
  const profiles = await db.from("seller_profiles").select("seller_id,created_at");
  const users = await db.auth.admin.listUsers({ perPage: 200 });
  const orderRows = orders.data ?? [];
  const shipmentRows = shipments.data ?? [];
  const listingRows = listings.data ?? [];
  const profileRows = profiles.data ?? [];
  const refundsBySeller = new Map<string, number>();
  const disputesBySeller = new Map<string, number>();
  for (const row of shipmentRows) {
    const seller = row.seller_id || "shop";
    if (row.refunded_at) refundsBySeller.set(seller, (refundsBySeller.get(seller) ?? 0) + 1);
    if (row.hold_kind === "chargeback") disputesBySeller.set(seller, (disputesBySeller.get(seller) ?? 0) + 1);
  }
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentListings = new Map<string, number>();
  for (const row of listingRows) {
    if (!row.seller_id || !row.created_at || Date.parse(row.created_at) < weekAgo) continue;
    recentListings.set(row.seller_id, (recentListings.get(row.seller_id) ?? 0) + 1);
  }
  const newSellers = new Set(profileRows.filter((row) => row.created_at && Date.parse(row.created_at) >= monthAgo).map((row) => row.seller_id));
  const emailCounts = new Map<string, number>();
  for (const user of users.data.users ?? []) {
    const email = (user.email || "").trim().toLowerCase();
    if (!email) continue;
    emailCounts.set(email, (emailCounts.get(email) ?? 0) + 1);
  }
  const snapshot = buildFraudSnapshot({
    highValueOrders: orderRows.filter((row) => (row.total_pence ?? 0) >= 25000).length,
    rapidSellers: [...recentListings.values()].filter((count) => count >= 8).length,
    newSellerExposure: shipmentRows.filter((row) => row.seller_id && newSellers.has(row.seller_id) && !row.released_at && !row.refunded_at).length,
    repeatedRefunds: [...refundsBySeller.values()].filter((count) => count >= 2).length,
    repeatedDisputes: [...disputesBySeller.values()].filter((count) => count >= 2).length,
    suspiciousPayouts: shipmentRows.filter((row) => (row.proceeds_pence ?? 0) >= 50000 && !row.released_at).length,
    outstandingDebt: (debt.data ?? []).filter((row) => (row.owed_pence ?? 0) > 0).length,
    duplicateAccounts: [...emailCounts.values()].filter((count) => count > 1).length,
    highValueTransactions: shipmentRows.filter((row) => (row.proceeds_pence ?? 0) >= 50000).length,
    counterfeitComplaints: (cases.data ?? []).filter((row) => row.kind === "counterfeit").length
  });
  await recordAdminAudit({ adminId: admin.id, action: "security-read", detail: "Security monitor loaded. No control was changed." });
  return NextResponse.json({
    snapshot,
    findings: [
      "Administrator routes require requireShopAdmin and fresh MFA for sensitive reads.",
      "Row-level security and the permission audit remain the database boundary.",
      "This monitor does not activate limits, change controls, or suspend users.",
      "Active security tests run locally only."
    ]
  });
}
