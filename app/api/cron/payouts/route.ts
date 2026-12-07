import { NextRequest, NextResponse } from "next/server";
import { releaseDuePayouts } from "@/lib/fulfillment";
import { remindUnpostedSales } from "@/lib/mail";
import { payoutCronAuthorised } from "@/lib/payment-guards";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!payoutCronAuthorised(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const expression = request.headers.get("x-vercel-cron-schedule");
  const legacyDaily = request.headers.get("x-vercel-cron") === "1" && !expression;
  if (expression === "0 7 * * *" || legacyDaily) await remindUnpostedSales();
  await releaseDuePayouts();
  return NextResponse.json({ ok: true });
}
