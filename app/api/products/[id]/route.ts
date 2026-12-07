import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const limited = await enforceRateLimit(request, "market-read");
  if (limited) return limited;
  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "That card could not be found." }, { status: 404 });

  const db = supabaseAdmin();
  const loaded = await db.from("products").select("seller_name,seller_business,business_legal_name,business_address,business_contact").eq("id", id).eq("active", true).gt("stock", 0).maybeSingle();
  if (loaded.error && /business_legal_name|business_address|business_contact|seller_business/.test(loaded.error.message)) {
    return NextResponse.json({ seller: null }, { headers: { "Cache-Control": "no-store" } });
  }
  if (loaded.error) return NextResponse.json({ error: "The seller details could not be loaded." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  const row = loaded.data;
  if (!row || (row.seller_name && !row.seller_business)) {
    return NextResponse.json({ seller: null }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({
    seller: {
      legalName: row.business_legal_name ?? "",
      address: row.business_address ?? "",
      contact: row.business_contact ?? ""
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
