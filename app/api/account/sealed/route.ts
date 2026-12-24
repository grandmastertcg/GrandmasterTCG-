import { NextRequest, NextResponse } from "next/server";
import { SALE_GAMES } from "@/lib/catalog";
import { MAX_CARD_MESSAGE, MAX_CARD_PENCE } from "@/lib/commission";
import { ownCardPhoto } from "@/lib/photos";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sellerName, userFromRequest } from "@/lib/require-user";
import { listingLimitMessage } from "@/lib/risk-store";
import { SEALED_TRADING_CLOSED_MESSAGE, SEALED_TRADING_OPEN, sealedCondition, sealedIdentityKey, readSealedDraft } from "@/lib/sealed";
import { sealedStorageMissing } from "@/lib/sealed-store";
import { sellingBlockedResult } from "@/lib/seller-controls";
import { SELLER_READY_MESSAGE, sellerPayoutsReady, sellerStillOwes } from "@/lib/seller-payout";
import { acceptedSellerPack, parcelQuote, type PackedItem } from "@/lib/shipping";
import { supabaseAdmin } from "@/lib/supabase";
import { listingTypeAllowed } from "@/lib/seller-classification-store";

export const dynamic = "force-dynamic";

function whole(value: unknown) {
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function measuredPack(body: Record<string, unknown>): { verified: Record<string, number> } | { error: string } {
  const length = whole(body.packed_length_mm);
  const width = whole(body.packed_width_mm);
  const height = whole(body.packed_height_mm);
  const grams = whole(body.packed_weight_g);
  const present = [length, width, height, grams].filter((value) => value != null);
  if (!present.length) return { verified: {} };
  if (present.length !== 4 || length == null || width == null || height == null || grams == null || length < 1 || width < 1 || height < 1 || grams < 1) {
    return { error: "Enter the packed length, width, height and weight, or leave all four blank." };
  }
  return { verified: { verifiedLengthMm: length, verifiedWidthMm: width, verifiedHeightMm: height, verifiedGrams: grams } };
}

function pricePence(price: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(price)) return null;
  const [pounds, pennies = ""] = price.split(".");
  const pence = Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
  return pence > 0 ? pence : null;
}

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "inventory-read", user.id);
  if (limited) return limited;
  const db = supabaseAdmin();
  const submissions = await db.from("sealed_submissions").select("id,identity_key,payload,status,review_note,sealed_product_id,created_at").eq("seller_id", user.id).order("created_at", { ascending: false }).limit(50);
  if (submissions.error) {
    if (sealedStorageMissing(submissions.error.message)) return NextResponse.json({ ready: false, submissions: [], listings: [], catalogue: [] });
    return NextResponse.json({ error: "Sealed products could not be loaded." }, { status: 500 });
  }
  const listings = await db.from("products").select("id,name,condition,price_pence,stock,active,image_url,sealed_product_id").eq("seller_id", user.id).not("sealed_product_id", "is", null).order("created_at", { ascending: false }).limit(100);
  const catalogue = await db.from("sealed_products").select("id,name,game,set_name,language,edition,product_kind").eq("status", "approved").order("name", { ascending: true }).limit(200);
  return NextResponse.json({
    ready: true,
    submissions: submissions.data ?? [],
    listings: listings.error ? [] : listings.data ?? [],
    catalogue: catalogue.error ? [] : catalogue.data ?? []
  });
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "catalogue-request", user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "The sealed product could not be read." }, { status: 400 });
  const action = String((body as { action?: unknown }).action ?? "propose");
  if (action === "list") return createListing(request, user.id, sellerName(user), body as Record<string, unknown>);
  return propose(user.id, body as Record<string, unknown>);
}

async function propose(sellerId: string, body: Record<string, unknown>) {
  const read = readSealedDraft(body);
  if ("error" in read) return NextResponse.json({ error: read.error }, { status: 400 });
  const imageUrl = String(body.imageUrl ?? body.image_url ?? "").trim();
  const imageRight = body.imageRight === true || body.image_right === true;
  if (imageUrl && !ownCardPhoto(imageUrl)) return NextResponse.json({ error: "Add a photograph from this shop, or leave the photograph blank." }, { status: 400 });
  if (imageUrl && !imageRight) return NextResponse.json({ error: "Confirm that you have the right to use this image." }, { status: 400 });
  const draft = read.draft;
  const identity = sealedIdentityKey(draft);
  const db = supabaseAdmin();
  const existing = await db.from("sealed_products").select("id,slug,name").eq("identity_key", identity).eq("status", "approved").maybeSingle();
  if (existing.error) {
    if (sealedStorageMissing(existing.error.message)) return NextResponse.json({ error: "The sealed catalogue is not installed on this database yet." }, { status: 503 });
    return NextResponse.json({ error: "The sealed catalogue could not be checked." }, { status: 500 });
  }
  if (existing.data) {
    return NextResponse.json({ error: "That sealed product is already in the catalogue.", productId: existing.data.id, slug: existing.data.slug }, { status: 409 });
  }
  if (draft.barcode) {
    const barcode = await db.from("sealed_products").select("id,name").eq("barcode", draft.barcode).eq("status", "approved").maybeSingle();
    if (barcode.data) return NextResponse.json({ error: `That barcode is already used by ${barcode.data.name}.` }, { status: 409 });
  }
  const saved = await db.from("sealed_submissions").insert({
    seller_id: sellerId,
    identity_key: identity,
    payload: {
      name: draft.name,
      game: draft.game,
      setName: draft.setName,
      language: draft.language,
      edition: draft.edition,
      kind: draft.kind,
      releaseDate: draft.releaseDate ?? "",
      barcode: draft.barcode ?? "",
      manufacturer: draft.manufacturer,
      lengthMm: draft.pack.lengthMm,
      widthMm: draft.pack.widthMm,
      heightMm: draft.pack.heightMm,
      grams: draft.pack.grams,
      imageUrl: imageUrl || "",
      imageRight: imageUrl ? true : false
    },
    status: "pending"
  }).select("id").single();
  if (saved.error) {
    if (/sealed_submissions_one_pending|duplicate key/i.test(saved.error.message)) {
      return NextResponse.json({ error: "You already have a proposal waiting for this product." }, { status: 409 });
    }
    if (sealedStorageMissing(saved.error.message)) return NextResponse.json({ error: "The sealed catalogue is not installed on this database yet." }, { status: 503 });
    return NextResponse.json({ error: "The proposal could not be saved." }, { status: 500 });
  }
  return NextResponse.json({ submission: saved.data }, { status: 201 });
}

async function createListing(request: NextRequest, sellerId: string, name: string, body: Record<string, unknown>) {
  if (!SEALED_TRADING_OPEN) return NextResponse.json({ error: SEALED_TRADING_CLOSED_MESSAGE }, { status: 403 });
  const limited = await enforceRateLimit(request, "listing-create", sellerId);
  if (limited) return limited;
  if (!(await sellerPayoutsReady(sellerId))) return NextResponse.json({ error: SELLER_READY_MESSAGE }, { status: 400 });
  if (await sellerStillOwes(sellerId)) return NextResponse.json({ error: "A refund or chargeback is still unpaid. New listings stay off until that amount is taken from a payout." }, { status: 400 });
  const sellingGate = await sellingBlockedResult(sellerId);
  if (sellingGate.error) return NextResponse.json({ error: "This listing could not be checked, so it was not saved." }, { status: 503 });
  if (sellingGate.blocked) return NextResponse.json({ error: sellingGate.blocked }, { status: 403 });
  const productId = String(body.sealedProductId ?? body.sealed_product_id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(productId)) return NextResponse.json({ error: "Choose a sealed product from the catalogue." }, { status: 400 });
  const condition = sealedCondition(String(body.condition ?? ""));
  if (!condition) return NextResponse.json({ error: "Choose Factory sealed or Packaging damaged." }, { status: 400 });
  const pence = pricePence(String(body.price ?? "").trim());
  if (pence == null) return NextResponse.json({ error: "Enter a valid price in pounds." }, { status: 400 });
  if (pence > MAX_CARD_PENCE) return NextResponse.json({ error: MAX_CARD_MESSAGE }, { status: 400 });
  const sellerLimit = await listingLimitMessage(sellerId, pence);
  if (sellerLimit) return NextResponse.json({ error: sellerLimit }, { status: 400 });
  const stock = Number(body.stock);
  if (!Number.isInteger(stock) || stock < 1 || stock > 99) return NextResponse.json({ error: "Stock must be between 1 and 99." }, { status: 400 });
  const imageUrl = String(body.image_url ?? "").trim();
  if (!imageUrl || !ownCardPhoto(imageUrl)) return NextResponse.json({ error: "Add a photograph of this sealed package." }, { status: 400 });
  const selling = body.seller_business === "business" ? "business" : body.seller_business === "private" ? "private" : "";
  if (!selling) return NextResponse.json({ error: "Say whether you are a private seller or a business." }, { status: 400 });
  const classificationGate = await listingTypeAllowed(sellerId, selling === "business");
  if (!classificationGate.ok) return NextResponse.json({ error: classificationGate.error }, { status: 400 });
  const legalName = String(body.business_legal_name ?? "").trim();
  const businessAddress = String(body.business_address ?? "").trim();
  const businessContact = String(body.business_contact ?? "").trim();
  if (selling === "business" && (legalName.length < 2 || businessAddress.length < 8 || !businessContact.includes("@"))) {
    return NextResponse.json({ error: "A business listing needs the legal name, postal address and contact email." }, { status: 400 });
  }
  const db = supabaseAdmin();
  let product = await db.from("sealed_products").select("id,name,game,set_name,language,length_mm,width_mm,height_mm,weight_g,stackable,status").eq("id", productId).maybeSingle();
  if (product.error && /stackable/.test(product.error.message)) product = await db.from("sealed_products").select("id,name,game,set_name,language,length_mm,width_mm,height_mm,weight_g,status").eq("id", productId).maybeSingle();
  if (product.error) {
    if (sealedStorageMissing(product.error.message)) return NextResponse.json({ error: "The sealed catalogue is not installed on this database yet." }, { status: 503 });
    return NextResponse.json({ error: "The sealed product could not be checked." }, { status: 500 });
  }
  if (!product.data || product.data.status !== "approved") return NextResponse.json({ error: "That sealed product is not in the catalogue." }, { status: 400 });
  if (!SALE_GAMES.includes(product.data.game as (typeof SALE_GAMES)[number])) return NextResponse.json({ error: "Choose one of the shop's games." }, { status: 400 });
  const measured = measuredPack(body);
  if ("error" in measured) return NextResponse.json({ error: measured.error }, { status: 400 });
  const pack: PackedItem = {
    lengthMm: product.data.length_mm,
    widthMm: product.data.width_mm,
    heightMm: product.data.height_mm,
    grams: product.data.weight_g,
    stackable: (!("stackable" in product.data) || product.data.stackable !== false) && body.cannot_stack !== true,
    ...measured.verified
  };
  if (measured.verified && !acceptedSellerPack(pack)) return NextResponse.json({ error: "The packed size has to be at least as large and heavy as the product, including your mailer and void fill." }, { status: 400 });
  const quote = parcelQuote([{ quantity: 1, unitPricePence: pence, pack }]);
  if (quote.outside || !quote.sizeId) return NextResponse.json({ error: quote.label }, { status: 400 });
  const row = {
    name: product.data.name,
    game: product.data.game,
    set_name: product.data.set_name,
    card_number: "",
    condition,
    price_pence: pence,
    stock,
    image_url: imageUrl,
    active: true,
    seller_id: sellerId,
    seller_name: name,
    seller_business: selling === "business",
    language: product.data.language,
    postage_size: quote.sizeId,
    packed_length_mm: pack.verifiedLengthMm ?? null,
    packed_width_mm: pack.verifiedWidthMm ?? null,
    packed_height_mm: pack.verifiedHeightMm ?? null,
    packed_weight_g: pack.verifiedGrams ?? null,
    pack_stackable: pack.stackable !== false,
    bundle_size: 1,
    sealed_product_id: product.data.id,
    ...(selling === "business" ? { business_legal_name: legalName, business_address: businessAddress, business_contact: businessContact } : {})
  };
  let saved = await db.from("products").insert(row).select("id").single();
  if (saved.error && /packed_|pack_stackable/.test(saved.error.message)) {
    const { packed_length_mm: _length, packed_width_mm: _width, packed_height_mm: _height, packed_weight_g: _grams, pack_stackable: _stack, ...plain } = row;
    saved = await db.from("products").insert(plain).select("id").single();
  }
  if (saved.error) {
    if (sealedStorageMissing(saved.error.message)) return NextResponse.json({ error: "Apply the sealed catalogue migration before a sealed listing can be saved." }, { status: 503 });
    if (/products_condition_check|condition/.test(saved.error.message)) return NextResponse.json({ error: "Factory sealed and Packaging damaged are not enabled in the database yet." }, { status: 503 });
    return NextResponse.json({ error: "The sealed listing could not be saved." }, { status: 500 });
  }
  return NextResponse.json({ listing: saved.data }, { status: 201 });
}
