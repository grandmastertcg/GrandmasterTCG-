import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase";
import { loadSellerClassification } from "@/lib/seller-classification-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const limited = await enforceRateLimit(request, "market-read");
  if (limited) return limited;
  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "That card could not be found." }, { status: 404 });

  const db = supabaseAdmin();
  const withPause = await db.from("products").select("seller_id,seller_name,seller_business,business_legal_name,business_address,business_contact").eq("id", id).eq("active", true).eq("paused", false).gt("stock", 0).maybeSingle();
  const loaded = withPause.error && /paused/.test(withPause.error.message)
    ? await db.from("products").select("seller_id,seller_name,seller_business,business_legal_name,business_address,business_contact").eq("id", id).eq("active", true).gt("stock", 0).maybeSingle()
    : withPause;
  if (loaded.error && /business_legal_name|business_address|business_contact|seller_business/.test(loaded.error.message)) {
    return NextResponse.json({ seller: null }, { headers: { "Cache-Control": "no-store" } });
  }
  if (loaded.error) return NextResponse.json({ error: "The seller details could not be loaded." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  const row = loaded.data;
  const away = row && "seller_id" in row && row.seller_id
    ? await db.from("seller_profiles").select("vacation").eq("seller_id", row.seller_id).maybeSingle()
    : { data: null, error: null };
  if (!row || (!away.error && away.data?.vacation === true)) {
    return NextResponse.json({ seller: null }, { headers: { "Cache-Control": "no-store" } });
  }
  const classification = row.seller_id ? await loadSellerClassification(row.seller_id) : null;
  if (!classification || classification.kind !== "business") {
    return NextResponse.json({ seller: null }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({
    seller: {
      legalName: classification.legalName ?? "",
      address: classification.address ?? "",
      contact: classification.contact ?? ""
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
