import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { sellerName, userFromRequest } from "@/lib/require-user";
import { explicitLanguage, sameCatalogueText } from "@/lib/catalogue";
import { SALE_GAMES, conditionLabel, conditionNote, languagesFor, saleCondition, withConditionNote } from "@/lib/catalog";
import { MAX_CARD_MESSAGE, MAX_CARD_PENCE } from "@/lib/commission";
import { listingLimitMessage } from "@/lib/risk-store";
import { sellingBlockedResult } from "@/lib/seller-controls";
import { SELLER_READY_MESSAGE, sellerPayoutsReady, sellerStillOwes } from "@/lib/seller-payout";
import { GRADERS, GRADES, gradeLabel } from "@/lib/grades";
import { ownCardPhoto } from "@/lib/photos";
import { enforceRateLimit } from "@/lib/rate-limit";
import { bundleSize } from "@/lib/shipping";
import { listingTypeAllowed, loadSellerClassification } from "@/lib/seller-classification-store";
import { sellerKindLabel } from "@/lib/seller-classification";
import { duplicateListingMessage, listingIdentityKey, sameListingIdentity, type ListingIdentity } from "@/lib/listing-identity";
import { recordLowStockAlert } from "@/lib/low-stock";

const columns = "id,name,game,set_name,card_number,rarity,condition,grader,price_pence,stock,image_url,active,seller_business,language,postage_size,bundle_size,created_at";
const identity = "business_legal_name,business_address,business_contact";

export async function GET(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

    const db = supabaseAdmin();
    const withPaused = await db.from("products").select(`${identity},${columns},sku,paused`).eq("seller_id", user.id).order("created_at", { ascending: false });
    const withSku = withPaused.error && /paused/.test(withPaused.error.message)
      ? await db.from("products").select(`${identity},${columns},sku`).eq("seller_id", user.id).order("created_at", { ascending: false })
      : withPaused;
    const full = withSku.error && /sku/.test(withSku.error.message)
      ? await db.from("products").select(`${identity},${columns}`).eq("seller_id", user.id).order("created_at", { ascending: false })
      : withSku;
    const withBundle = full.error && /business_legal_name|business_address|business_contact/.test(full.error.message)
      ? await db.from("products").select(columns).eq("seller_id", user.id).order("created_at", { ascending: false })
      : full;
    const loaded = withBundle.error && /bundle_size|postage_size/.test(withBundle.error.message)
      ? await db.from("products").select(columns.replace(",postage_size,bundle_size", "")).eq("seller_id", user.id).order("created_at", { ascending: false })
      : withBundle;
    const { data, error } = loaded;
    if (error && /grader|seller_business|language/.test(error.message)) {
      const fallback = await db.from("products").select("id,name,game,set_name,card_number,rarity,condition,price_pence,stock,image_url,active,created_at").eq("seller_id", user.id).order("created_at", { ascending: false });
      if (fallback.error) throw fallback.error;
      return NextResponse.json({ listings: (fallback.data ?? []).map((listing) => ({ ...listing, condition: conditionLabel(listing.condition) })) });
    }
    if (error) throw error;
    const listings = (data ?? []).flatMap((listing) => {
      if (!listing || typeof listing !== "object" || !("condition" in listing)) return [];
      return [{ ...listing, condition: conditionLabel(String(listing.condition)) }];
    });
    const classification = await loadSellerClassification(user.id);
    return NextResponse.json({
      listings,
      classification: {
        kind: classification.kind,
        label: sellerKindLabel(classification.kind, "seller"),
        conflict: classification.conflict
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Listings could not be loaded.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const limited = await enforceRateLimit(request, "listing-create", user.id);
    if (limited) return limited;
    if (!(await sellerPayoutsReady(user.id))) return NextResponse.json({ error: SELLER_READY_MESSAGE }, { status: 400 });
    if (await sellerStillOwes(user.id)) return NextResponse.json({ error: "A refund or chargeback is still unpaid. New listings stay off until that amount is taken from a payout." }, { status: 400 });
    const sellingGate = await sellingBlockedResult(user.id);
    if (sellingGate.error) return NextResponse.json({ error: "This listing could not be checked, so it was not saved." }, { status: 503 });
    if (sellingGate.blocked) return NextResponse.json({ error: sellingGate.blocked }, { status: 403 });

    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const game = String(body.game ?? "").trim();
    const setName = String(body.set_name ?? "").trim();
    const cardNumber = String(body.card_number ?? "").trim();
    const rarity = String(body.rarity ?? "").trim();
    const price = String(body.price ?? "").trim();
    let stock = Number(body.stock);
    const graded = Boolean(body.graded);
    let condition = String(body.condition ?? "").trim();
    let grader: string | null = null;
    let grade: string | null = null;
    let certNumber: string | null = null;

    if (!name || name.length > 120 || !setName || setName.length > 120) {
      return NextResponse.json({ error: "Enter the card name and set." }, { status: 400 });
    }
    if (!SALE_GAMES.includes(game as (typeof SALE_GAMES)[number])) {
      return NextResponse.json({ error: "Choose a supported game." }, { status: 400 });
    }
    const languageOptions = languagesFor(game);
    const language = languageOptions.find((item) => item === String(body.language ?? "").trim()) ?? null;
    if (languageOptions.length > 1 && !language) {
      return NextResponse.json({ error: `Choose a language for ${game}: ${languageOptions.join(", ")}.` }, { status: 400 });
    }
    if (graded) {
      grader = String(body.grader ?? "").trim();
      grade = String(body.grade ?? "").trim();
      certNumber = String(body.cert_number ?? "").trim() || null;
      if (!GRADERS.includes(grader as (typeof GRADERS)[number]) || !GRADES.includes(grade as (typeof GRADES)[number])) {
        return NextResponse.json({ error: "Choose the grading company and grade." }, { status: 400 });
      }
      if (certNumber && !/^[A-Za-z0-9-]{4,24}$/.test(certNumber)) {
        return NextResponse.json({ error: "Enter the certificate number from the slab." }, { status: 400 });
      }
      condition = gradeLabel(grader, grade);
      if (game === "Pokémon" && String(body.condition_note ?? "").trim()) {
        const note = conditionNote(String(body.condition_note));
        if (!note) return NextResponse.json({ error: "Choose Off Centre (OC) or Misprint/Error card." }, { status: 400 });
        condition = withConditionNote(condition, note);
      }
      stock = 1;
    } else {
      const chosen = saleCondition(condition, game);
      if (!chosen) return NextResponse.json({ error: "Choose a condition." }, { status: 400 });
      condition = chosen;
    }
    const imageUrl = String(body.image_url ?? "").trim();
    const backImageUrl = String(body.back_image_url ?? "").trim();
    if (!imageUrl || !backImageUrl || !ownCardPhoto(imageUrl) || !ownCardPhoto(backImageUrl)) {
      return NextResponse.json({ error: "Add a photo of the front and the back." }, { status: 400 });
    }
    if (cardNumber.length > 40 || rarity.length > 80) {
      return NextResponse.json({ error: "Card number or rarity is too long." }, { status: 400 });
    }
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(price)) {
      return NextResponse.json({ error: "Enter a valid price in pounds." }, { status: 400 });
    }
    const [pounds, pennies = ""] = price.split(".");
    const pricePence = Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
    if (pricePence <= 0) {
      return NextResponse.json({ error: "Price must be greater than zero." }, { status: 400 });
    }
    if (pricePence > MAX_CARD_PENCE) {
      return NextResponse.json({ error: MAX_CARD_MESSAGE }, { status: 400 });
    }
    const sellerLimit = await listingLimitMessage(user.id, pricePence);
    if (sellerLimit) return NextResponse.json({ error: sellerLimit }, { status: 400 });
    if (!Number.isInteger(stock) || stock < 1 || stock > 99) {
      return NextResponse.json({ error: "Stock must be between 1 and 99." }, { status: 400 });
    }
    let catalogueId: string | null = null;
    const requestedCatalogue = String(body.catalogue_id ?? "").trim();
    if (requestedCatalogue) {
      const linked = await supabaseAdmin().from("catalogue_cards").select("id,game,set_name,card_number,language").eq("id", requestedCatalogue).maybeSingle();
      if (linked.error && /language/.test(linked.error.message)) {
        return NextResponse.json({ error: "Apply the catalogue language migration before attaching a catalogue card." }, { status: 503 });
      }
      if (linked.error && !/catalogue_cards|relation/.test(linked.error.message)) {
        return NextResponse.json({ error: "The catalogue card could not be checked." }, { status: 500 });
      }
      const catalogueLanguage = linked.data ? explicitLanguage(linked.data.game, linked.data.language) : null;
      if (!linked.data || !catalogueLanguage || catalogueLanguage !== language || !sameCatalogueText(linked.data.game, game) || !sameCatalogueText(linked.data.set_name, setName) || !sameCatalogueText(linked.data.card_number, cardNumber)) {
        return NextResponse.json({ error: "Choose a catalogue card that matches this set, collector number and language." }, { status: 400 });
      }
      catalogueId = linked.data.id;
    }
    const rawBundle = body.bundle_size == null || body.bundle_size === "" ? 1 : Number(body.bundle_size);
    const cardsInListing = graded ? 1 : bundleSize(rawBundle);
    if (!graded && rawBundle !== cardsInListing) {
      return NextResponse.json({ error: "A bundle can contain 1 to 40 cards." }, { status: 400 });
    }

    const selling = body.seller_business === "business" ? "business" : body.seller_business === "private" ? "private" : "";
    if (!selling) {
      return NextResponse.json({ error: "Say whether you are a private seller or a business." }, { status: 400 });
    }
    const classificationGate = await listingTypeAllowed(user.id, selling === "business");
    if (!classificationGate.ok) return NextResponse.json({ error: classificationGate.error }, { status: 400 });
    const legalName = String(body.business_legal_name ?? "").trim();
    const businessAddress = String(body.business_address ?? "").trim();
    const businessContact = String(body.business_contact ?? "").trim();
    if (selling === "business" && (legalName.length < 2 || businessAddress.length < 8 || !businessContact.includes("@"))) {
      return NextResponse.json({ error: "A business listing needs the legal name, postal address and contact email." }, { status: 400 });
    }
    const incoming: ListingIdentity = {
      catalogueId,
      game,
      name,
      setName,
      cardNumber,
      language: language ?? "",
      rarity,
      condition,
      grader,
      grade
    };
    const existingListings = await supabaseAdmin()
      .from("products")
      .select("id,name,game,set_name,card_number,language,rarity,condition,grader,grade,catalogue_id,active")
      .eq("seller_id", user.id)
      .eq("active", true)
      .limit(500);
    const catalogueIds = [...new Set([catalogueId, ...(existingListings.data ?? []).map((listing) => listing.catalogue_id)].filter((id): id is string => Boolean(id)))];
    const printingFacts = new Map<string, { finish: string | null; edition: string | null }>();
    if (catalogueIds.length) {
      const printings = await supabaseAdmin().from("catalogue_cards").select("id,finish,edition").in("id", catalogueIds);
      for (const printing of printings.data ?? []) {
        printingFacts.set(printing.id, { finish: printing.finish ?? null, edition: printing.edition ?? null });
      }
    }
    const incomingFacts = catalogueId ? printingFacts.get(catalogueId) : undefined;
    incoming.finish = incomingFacts?.finish ?? null;
    incoming.edition = incomingFacts?.edition ?? null;
    const duplicates = (existingListings.data ?? []).filter((listing) => {
      const facts = listing.catalogue_id ? printingFacts.get(listing.catalogue_id) : undefined;
      return sameListingIdentity(incoming, {
        id: listing.id,
        catalogueId: listing.catalogue_id,
        game: listing.game,
        name: listing.name,
        setName: listing.set_name ?? "",
        cardNumber: listing.card_number ?? "",
        language: listing.language ?? "",
        rarity: listing.rarity ?? "",
        condition: listing.condition ?? "",
        grader: listing.grader,
        grade: listing.grade,
        finish: facts?.finish ?? null,
        edition: facts?.edition ?? null
      });
    });
    if (duplicates.length > 0 && body.confirm_duplicate !== true) {
      return NextResponse.json({
        error: duplicateListingMessage(duplicates.length),
        duplicates: duplicates.map((listing) => ({ id: listing.id, name: listing.name })),
        identity: listingIdentityKey(incoming)
      }, { status: 409 });
    }
    const row = {
      name,
      game,
      set_name: setName,
      card_number: cardNumber,
      rarity,
      condition,
      grader,
      grade,
      cert_number: certNumber,
      price_pence: pricePence,
      stock,
      image_url: imageUrl || null,
      back_image_url: backImageUrl || null,
      active: true,
      seller_id: user.id,
      seller_name: sellerName(user),
      seller_business: selling === "business",
      ...(selling === "business" ? { business_legal_name: legalName, business_address: businessAddress, business_contact: businessContact } : {}),
      language,
      postage_size: "large-letter",
      bundle_size: cardsInListing,
      ...(catalogueId ? { catalogue_id: catalogueId } : {})
    };
    let saved = await supabaseAdmin().from("products").insert(row).select("id").single();
    if (saved.error && catalogueId && /catalogue_id/.test(saved.error.message)) {
      const { catalogue_id: _catalogue, ...withoutCatalogue } = row;
      saved = await supabaseAdmin().from("products").insert(withoutCatalogue).select("id").single();
    }
    if (saved.error && /bundle_size/.test(saved.error.message)) {
      if (cardsInListing > 1) {
        return NextResponse.json({ error: "Bundles are not enabled in the database yet." }, { status: 500 });
      }
      const { bundle_size: _bundle, ...withoutBundle } = row;
      saved = await supabaseAdmin().from("products").insert(withoutBundle).select("id").single();
    }
    if (saved.error && /postage_size/.test(saved.error.message)) {
      const { postage_size: _postage, bundle_size: _bundle, ...withoutPostage } = row;
      saved = await supabaseAdmin().from("products").insert(withoutPostage).select("id").single();
    }
    const { data, error } = saved;

    if (error) {
      const missingBusiness = /business_legal_name|business_address|business_contact/.test(error.message);
      const missingColumn = /seller_id|seller_name|seller_business|grader|grade|cert_number|back_image_url|language|postage_size|bundle_size/.test(error.message);
      return NextResponse.json(
        { error: missingBusiness ? "Business seller details are not enabled in the database yet." : missingColumn ? "Card photos and grades are not enabled in the database yet." : "Unable to save this listing." },
        { status: 500 }
      );
    }

    if (data?.id) await recordLowStockAlert(user.id, { id: data.id, name, stock, active: true });
    return NextResponse.json({ listing: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save this listing.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
