import { NextRequest, NextResponse } from "next/server";
import { requireFreshAuth, requireShopAdmin } from "@/lib/admin-guard";
import { recordAdminAudit } from "@/lib/admin-audit";
import { ledgerCsv, loadFinanceLedger } from "@/lib/finance-ledger";
import { reconciliationCsv } from "@/lib/stripe-reconciliation";
import { csvLine } from "@/lib/seller-tools";
import { compareCommissionScenarios, DEFAULT_PROFIT_INPUT, runProfitScenario, type ProfitScenarioInput } from "@/lib/profitability";
import { PROVIDER_MODELS, estimateProviderCost } from "@/lib/provider-compare";
import { loadStripeReconciliation } from "@/lib/stripe-reconciliation";

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const confirmed = await requireFreshAuth(request, admin, "sensitive-export");
  if (!confirmed.ok) return confirmed.response;
  const url = new URL(request.url);
  try {
    const ledger = await loadFinanceLedger();
    const reconciliation = await loadStripeReconciliation();
    if (url.searchParams.get("format") === "csv") {
      await recordAdminAudit({ adminId: admin.id, action: "finance-csv", detail: "Accounting CSV exported." });
      const csv = [...ledgerCsv(ledger), ...reconciliationCsv(reconciliation)].map((row) => csvLine(row)).join("\n");
      return new NextResponse(csv, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": "attachment; filename=grandmastertcg-accounts.csv",
          "cache-control": "private, no-store"
        }
      });
    }
    await recordAdminAudit({ adminId: admin.id, action: "finance-report", detail: "Financial report loaded." });
    return NextResponse.json({
      ledger,
      reconciliation,
      scenarios: compareCommissionScenarios(),
      providers: PROVIDER_MODELS.map((model) => ({
        ...model,
        estimate: estimateProviderCost(model, DEFAULT_PROFIT_INPUT.monthlyTransactions, DEFAULT_PROFIT_INPUT.averageBasketPence, DEFAULT_PROFIT_INPUT.monthlyActiveSellers)
      }))
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The financial report could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;
  const confirmed = await requireFreshAuth(request, admin, "sensitive-export");
  if (!confirmed.ok) return confirmed.response;
  const body = await request.json().catch(() => ({})) as Partial<ProfitScenarioInput>;
  const input = { ...DEFAULT_PROFIT_INPUT, ...body };
  await recordAdminAudit({ adminId: admin.id, action: "profit-scenario", detail: "Profitability scenario calculated. Assumptions only." });
  return NextResponse.json({ result: runProfitScenario(input), assumptions: true });
}
