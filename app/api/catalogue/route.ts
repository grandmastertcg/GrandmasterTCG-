import { NextRequest, NextResponse } from "next/server";
import { PRODUCT_TYPES, fold } from "@/lib/catalogue";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const game = request.nextUrl.searchParams.get("game")?.trim() ?? "";
  if (query.length < 2) return NextResponse.json({ cards: [] });

  const db = supabaseAdmin();
  let lookup = db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,slug").is("retired_at", null).order("name").limit(80);
  if (game) lookup = lookup.eq("game", game);
  const pattern = `%${query.replace(/[%_]/g, "")}%`;
  let loaded = await lookup.or(`name.ilike.${pattern},set_name.ilike.${pattern},set_code.ilike.${pattern},card_number.ilike.${pattern}`);
  if (loaded.error && /retired_at/.test(loaded.error.message)) {
    let again = db.from("catalogue_cards").select("id,game,name,set_name,set_code,card_number,rarity,finish,edition,product_type,image_url,slug").order("name").limit(80);
    if (game) again = again.eq("game", game);
    loaded = await again.or(`name.ilike.${pattern},set_name.ilike.${pattern},set_code.ilike.${pattern},card_number.ilike.${pattern}`);
  }
  if (loaded.error) {
    if (/catalogue_cards|relation/.test(loaded.error.message)) return NextResponse.json({ cards: [], ready: false });
    return NextResponse.json({ error: "The catalogue could not be searched." }, { status: 500 });
  }

  const needle = fold(query);
  const cards = (loaded.data ?? [])
    .filter((card) => PRODUCT_TYPES.includes(card.product_type))
    .sort((a, b) => {
      const aName = fold(a.name) === needle ? 0 : 1;
      const bName = fold(b.name) === needle ? 0 : 1;
      return aName - bName || a.name.localeCompare(b.name, "en");
    })
    .slice(0, 12);
  return NextResponse.json({ cards });
}
