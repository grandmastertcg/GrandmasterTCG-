import { NextRequest, NextResponse } from "next/server";
import { importTcgdexBatch } from "@/lib/tcgdex-import";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const bearer = Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
  if (!bearer) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const result = await importTcgdexBatch();
  return NextResponse.json(result);
}
