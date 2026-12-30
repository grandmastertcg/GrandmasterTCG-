import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { listCases, openCase } from "@/lib/protection-cases";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  try {
    return NextResponse.json({ cases: await listCases(user.id) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Cases could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  try {
    const id = await openCase({ userId: user.id, shipmentId: String(body.shipmentId ?? ""), kind: String(body.kind ?? ""), reason: String(body.reason ?? "") });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The case could not be opened." }, { status: 400 });
  }
}
