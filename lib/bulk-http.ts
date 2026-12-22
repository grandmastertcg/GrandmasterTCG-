import { NextResponse } from "next/server";
import { bulkNotReady } from "@/lib/bulk-store";

export function bulkJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export function bulkFailure(message: string) {
  if (bulkNotReady(message)) return bulkJson({ error: "Bulk upload storage is not ready yet.", ready: false }, 503);
  return bulkJson({ error: "The bulk upload could not be saved." }, 500);
}
