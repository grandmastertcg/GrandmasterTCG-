import { NextResponse } from "next/server";
import { inventoryManageNotReady } from "@/lib/inventory-store";

export function inventoryJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

export function inventoryFailure(message: string) {
  if (inventoryManageNotReady(message)) return inventoryJson({ error: "Inventory update storage is not ready yet.", ready: false }, 503);
  return inventoryJson({ error: "The inventory update could not be saved." }, 500);
}
