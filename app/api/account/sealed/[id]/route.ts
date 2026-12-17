import { NextRequest, NextResponse } from "next/server";
import { MAX_CARD_MESSAGE, MAX_CARD_PENCE } from "@/lib/commission";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { listingLimitMessage } from "@/lib/risk-store";
import { SEALED_TRADING_CLOSED_MESSAGE, SEALED_TRADING_OPEN, sealedCondition } from "@/lib/sealed";
import { acceptedSellerPack, parcelQuote } from "@/lib/shipping";
import { supabaseAdmin } from "@/lib/supabase";

function whole(value: unknown) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function packedUpdate(body: Record<string, unknown>): { values?: { packed_length_mm: number | null; packed_width_mm: number | null; packed_height_mm: number | null; packed_weight_g: number | null; pack_stackable: boolean } } | { error: string } {
  if (!("packed_length_mm" in body) && !("cannot_stack" in body)) return {};
  const length = whole(body.packed_length_mm);
  const width = whole(body.packed_width_mm);
  const height = whole(body.packed_height_mm);
  const grams = whole(body.packed_weight_g);
  const present = [body.packed_length_mm, body.packed_width_mm, body.packed_height_mm, body.packed_weight_g].filter((value) => value != null && value !== "");
  if (present.length && (present.length !== 4 || length == null || width == null || height == null || grams == null || [length, width, height, grams].some((value) => value < 1))) {
    return { error: "Enter the packed length, width, height and weight, or leave all four blank." };
  }
  return { values: { packed_length_mm: length, packed_width_mm: width, packed_height_mm: height, packed_weight_g: grams, pack_stackable: body.cannot_stack !== true } };
}

function pricePence(price: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(price)) return null;
  const [pounds, pennies = ""] = price.split(".");
  const pence = Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
  return pence > 0 ? pence : null;
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!SEALED_TRADING_OPEN) return NextResponse.json({ error: SEALED_TRADING_CLOSED_MESSAGE }, { status: 403 });
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "listing-update", user.id);
  if (limited) return limited;
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown listing." }, { status: 400 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "The listing could not be read." }, { status: 400 });
  const pence = pricePence(String((body as { price?: unknown }).price ?? "").trim());
  if (pence == null) return NextResponse.json({ error: "Enter a valid price in pounds." }, { status: 400 });
  if (pence > MAX_CARD_PENCE) return NextResponse.json({ error: MAX_CARD_MESSAGE }, { status: 400 });
  const sellerLimit = await listingLimitMessage(user.id, pence);
  if (sellerLimit) return NextResponse.json({ error: sellerLimit }, { status: 400 });
  const stock = Number((body as { stock?: unknown }).stock);
  if (!Number.isInteger(stock) || stock < 0 || stock > 99) return NextResponse.json({ error: "Stock must be between 0 and 99." }, { status: 400 });
  const condition = sealedCondition(String((body as { condition?: unknown }).condition ?? ""));
  if (!condition) return NextResponse.json({ error: "Choose Factory sealed or Packaging damaged." }, { status: 400 });
  const db = supabaseAdmin();
  const existing = await db.from("products").select("id,sealed_product_id,active").eq("id", id).eq("seller_id", user.id).maybeSingle();
  if (existing.error) return NextResponse.json({ error: "The listing could not be checked." }, { status: 500 });
  if (!existing.data?.sealed_product_id) return NextResponse.json({ error: "That is not your sealed listing." }, { status: 404 });
  if (!existing.data.active) return NextResponse.json({ error: "This listing has been removed." }, { status: 400 });
  const packed = packedUpdate(body as Record<string, unknown>);
  if ("error" in packed) return NextResponse.json({ error: packed.error }, { status: 400 });
  if (packed.values) {
    let catalogue = await db.from("sealed_products").select("length_mm,width_mm,height_mm,weight_g,stackable").eq("id", existing.data.sealed_product_id).maybeSingle();
    if (catalogue.error && /stackable/.test(catalogue.error.message)) catalogue = await db.from("sealed_products").select("length_mm,width_mm,height_mm,weight_g").eq("id", existing.data.sealed_product_id).maybeSingle();
    if (!catalogue.data) return NextResponse.json({ error: "The sealed product could not be checked." }, { status: 400 });
    const pack = {
      lengthMm: catalogue.data.length_mm,
      widthMm: catalogue.data.width_mm,
      heightMm: catalogue.data.height_mm,
      grams: catalogue.data.weight_g,
      stackable: catalogue.data.stackable !== false && packed.values.pack_stackable,
      verifiedLengthMm: packed.values.packed_length_mm ?? undefined,
      verifiedWidthMm: packed.values.packed_width_mm ?? undefined,
      verifiedHeightMm: packed.values.packed_height_mm ?? undefined,
      verifiedGrams: packed.values.packed_weight_g ?? undefined
    };
    if (pack.verifiedLengthMm != null && !acceptedSellerPack(pack)) return NextResponse.json({ error: "The packed size has to be at least as large and heavy as the product, including your mailer and void fill." }, { status: 400 });
    const quote = parcelQuote([{ quantity: 1, unitPricePence: pence, pack }]);
    if (quote.outside || !quote.sizeId) return NextResponse.json({ error: quote.label }, { status: 400 });
  }
  let saved = await db.from("products").update({ price_pence: pence, stock, condition, ...("values" in packed ? packed.values : {}) }).eq("id", id).eq("seller_id", user.id).select("id,stock,price_pence").maybeSingle();
  if (saved.error && /packed_|pack_stackable/.test(saved.error.message)) {
    saved = await db.from("products").update({ price_pence: pence, stock, condition }).eq("id", id).eq("seller_id", user.id).select("id,stock,price_pence").maybeSingle();
    if (saved.data && "values" in packed) return NextResponse.json({ error: "Packed measurements are not stored on this database yet." }, { status: 503 });
  }
  if (saved.error || !saved.data) return NextResponse.json({ error: "The sealed listing could not be updated." }, { status: 500 });
  return NextResponse.json({ listing: saved.data });
}
