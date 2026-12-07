import { NextRequest, NextResponse } from "next/server";
import { PRODUCT_TYPES, explicitLanguage } from "@/lib/catalogue";
import { SALE_GAMES } from "@/lib/catalog";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";

function clean(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "catalogue-request", user.id);
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Enter the card you want added." }, { status: 400 });

  const game = clean(body.game, 80);
  const name = clean(body.name, 120);
  const setName = clean(body.set_name, 120);
  const cardNumber = clean(body.card_number, 40);
  const productType = clean(body.product_type, 20);
  const finish = clean(body.finish, 40);
  const edition = clean(body.edition, 40);
  const rarity = clean(body.rarity, 40);
  const note = clean(body.note, 400);
  if (!SALE_GAMES.includes(game as (typeof SALE_GAMES)[number])) {
    return NextResponse.json({ error: "Choose a supported game." }, { status: 400 });
  }
  if (!name || !setName) return NextResponse.json({ error: "Enter the card name and set." }, { status: 400 });
  if (!PRODUCT_TYPES.includes(productType as (typeof PRODUCT_TYPES)[number])) {
    return NextResponse.json({ error: "Choose single, sealed, or bundle." }, { status: 400 });
  }
  if (productType === "single" && !cardNumber) {
    return NextResponse.json({ error: "Enter the collector number." }, { status: 400 });
  }

  const requestRow = {
    user_id: user.id,
    game,
    name,
    set_name: setName,
    card_number: cardNumber,
    rarity: rarity || null,
    finish,
    edition,
    product_type: productType,
    note: note || null,
    language: explicitLanguage(game, clean(body.language, 40))
  };
  let saved = await supabaseAdmin().from("catalogue_requests").insert(requestRow).select("id").single();
  if (saved.error && /language/.test(saved.error.message)) {
    const { language: _language, ...withoutLanguage } = requestRow;
    saved = await supabaseAdmin().from("catalogue_requests").insert(withoutLanguage).select("id").single();
  }
  if (saved.error) {
    if (/catalogue_requests|relation/.test(saved.error.message)) {
      return NextResponse.json({ error: "Catalogue requests are not switched on yet." }, { status: 503 });
    }
    return NextResponse.json({ error: "That request could not be saved." }, { status: 500 });
  }
  return NextResponse.json({ id: saved.data.id });
}
