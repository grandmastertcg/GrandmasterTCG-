import { NextRequest, NextResponse } from "next/server";
import { releaseDuePayouts } from "@/lib/fulfillment";
import { remindUnpostedSales } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const bearer = secret && request.headers.get("authorization") === `Bearer ${secret}`;
  const expression = request.headers.get("x-vercel-cron-schedule");
  const scheduled = request.headers.get("x-vercel-cron") === "1" || expression !== null;
  if (!bearer && !scheduled) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const legacyDaily = request.headers.get("x-vercel-cron") === "1" && !expression;
  if (expression === "0 7 * * *" || legacyDaily) await remindUnpostedSales();
  await releaseDuePayouts();
  return NextResponse.json({ ok: true });
}
