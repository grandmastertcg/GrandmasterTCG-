import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { enforceRateLimit } from "@/lib/rate-limit";
import { applyInventoryFilter } from "@/lib/seller-inventory";
import { INVENTORY_CSV_HEADER, csvLine, inventoryCsvRow, parseInventoryFilter } from "@/lib/seller-tools";

const columns = "id,name,game,set_name,card_number,rarity,language,condition,grader,grade,price_pence,stock,sku,active,paused,image_url,back_image_url,catalogue_cards(finish,edition)";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "inventory-export", user.id);
  if (limited) return limited;
  const ids = (request.nextUrl.searchParams.get("ids") ?? "").split(",").filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 500);
  const db = supabaseAdmin();
  const rows = [];
  if (ids.length) {
    const loaded = await db.from("products").select(columns).in("id", ids).eq("seller_id", user.id);
    if (loaded.error && /paused/.test(loaded.error.message)) {
      return NextResponse.json({ error: "Apply the seller tools migration before exporting inventory." }, { status: 503 });
    }
    if (loaded.error) return NextResponse.json({ error: "The inventory could not be exported." }, { status: 500 });
    rows.push(...(loaded.data ?? []));
  } else {
    const filter = parseInventoryFilter(request.nextUrl.searchParams);
    let after: string | null = null;
    for (let page = 0; page < 20; page += 1) {
      let query = applyInventoryFilter(db.from("products").select(columns), user.id, filter).order("id", { ascending: true }).limit(1000);
      if (after) query = query.gt("id", after);
      const loaded = await query;
      if (loaded.error && /paused/.test(loaded.error.message)) {
        return NextResponse.json({ error: "Apply the seller tools migration before exporting inventory." }, { status: 503 });
      }
      if (loaded.error) return NextResponse.json({ error: "The inventory could not be exported." }, { status: 500 });
      const chunk = loaded.data ?? [];
      rows.push(...chunk);
      if (chunk.length < 1000) break;
      after = chunk[chunk.length - 1]?.id ?? null;
      if (!after) break;
    }
  }
  const lines = [csvLine(INVENTORY_CSV_HEADER)];
  for (const row of rows) {
    const card = Array.isArray(row.catalogue_cards) ? row.catalogue_cards[0] : row.catalogue_cards;
    lines.push(inventoryCsvRow({ ...row, edition: card?.edition ?? null, finish: card?.finish ?? null }));
  }
  return new NextResponse(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"inventory.csv\"",
      "Cache-Control": "no-store"
    }
  });
}
