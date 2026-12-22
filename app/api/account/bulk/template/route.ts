import { NextRequest, NextResponse } from "next/server";
import { templateCsv } from "@/lib/bulk-upload";
import { userFromRequest } from "@/lib/require-user";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  return new NextResponse(templateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"grandmastertcg-bulk-template.csv\"",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex"
    }
  });
}
