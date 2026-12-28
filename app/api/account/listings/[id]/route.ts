import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { userFromRequest } from "@/lib/require-user";
import { conditionNote, languagesFor, saleCondition, withConditionNote } from "@/lib/catalog";
import { SEALED_TRADING_CLOSED_MESSAGE, isSealedCondition, sealedCondition } from "@/lib/sealed";
import { sealedPurchaseBlockedIds } from "@/lib/sealed-store";
import { normaliseLanguage } from "@/lib/language-normalise";
import { MAX_CARD_MESSAGE, MAX_CARD_PENCE } from "@/lib/commission";
import { listingLimitMessage } from "@/lib/risk-store";
import { preservedRarity } from "@/lib/rarities";
import { enforceRateLimit } from "@/lib/rate-limit";
import { listingUpdateAllowed } from "@/lib/seller-classification-store";
import { recordLowStockAlert } from "@/lib/low-stock";

function pricePence(price: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(price)) return null;
  const [pounds, pennies = ""] = price.split(".");
  const pence = Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
  return pence > 0 ? pence : null;
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const limited = await enforceRateLimit(request, "listing-update", user.id);
    if (limited) return limited;

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ error: "Unknown listing." }, { status: 400 });
    }

    const body = await request.json();
    const pence = pricePence(String(body.price ?? "").trim());
    if (pence == null) return NextResponse.json({ error: "Enter a valid price in pounds." }, { status: 400 });
    if (pence > MAX_CARD_PENCE) return NextResponse.json({ error: MAX_CARD_MESSAGE }, { status: 400 });
    const sellerLimit = await listingLimitMessage(user.id, pence);
    if (sellerLimit) return NextResponse.json({ error: sellerLimit }, { status: 400 });

    const db = supabaseAdmin();
    const loaded = await db.from("products").select("id,name,active,condition,grader,stock,game,seller_business").eq("id", id).eq("seller_id", user.id).maybeSingle();
    let existing = loaded.data;
    if (loaded.error && /grader|seller_business/.test(loaded.error.message)) {
      const fallback = await db.from("products").select("id,active,condition,stock").eq("id", id).eq("seller_id", user.id).maybeSingle();
      if (fallback.error) throw fallback.error;
      existing = fallback.data ? { ...fallback.data, name: "This listing", grader: null, game: "", seller_business: false } : null;
    } else if (loaded.error) {
      throw loaded.error;
    }
    if (!existing) return NextResponse.json({ error: "That listing is not yours." }, { status: 404 });
    if (!existing.active) return NextResponse.json({ error: "This listing has been removed." }, { status: 400 });
    const sealedGate = await sealedPurchaseBlockedIds([id]);
    if (sealedGate.error) return NextResponse.json({ error: sealedGate.error }, { status: 503 });
    if (sealedGate.blocked.has(id)) return NextResponse.json({ error: SEALED_TRADING_CLOSED_MESSAGE }, { status: 403 });

    const sealed = isSealedCondition(existing.condition);
    const graded = !sealed && (Boolean(existing.grader) || !saleCondition(existing.condition));
    const update: { price_pence: number; stock?: number; condition?: string; seller_business?: boolean; language?: string; rarity?: string | null; business_legal_name?: string | null; business_address?: string | null; business_contact?: string | null } = { price_pence: pence };
    if (body.rarity !== undefined) update.rarity = preservedRarity(body.rarity) || null;
    const legalName = String(body.business_legal_name ?? "").trim();
    const businessAddress = String(body.business_address ?? "").trim();
    const businessContact = String(body.business_contact ?? "").trim();
    if (body.seller_business === "business" || body.seller_business === "private") {
      const requested = body.seller_business === "business";
      const allowed = await listingUpdateAllowed(user.id, existing.seller_business === true, requested);
      if (!allowed.ok) return NextResponse.json({ error: allowed.error }, { status: 400 });
      update.seller_business = requested;
    }
    if (update.seller_business === true) {
      if (legalName.length < 2 || businessAddress.length < 8 || !businessContact.includes("@")) {
        return NextResponse.json({ error: "A business listing needs the legal name, postal address and contact email." }, { status: 400 });
      }
      update.business_legal_name = legalName;
      update.business_address = businessAddress;
      update.business_contact = businessContact;
    } else if (update.seller_business === false) {
      update.business_legal_name = null;
      update.business_address = null;
      update.business_contact = null;
    }
    const languageOptions = languagesFor(String(existing.game ?? ""));
    const requestedLanguage = String(body.language ?? "").trim();
    const canonicalLanguage = normaliseLanguage(requestedLanguage);
    const chosenLanguage = canonicalLanguage && languageOptions.includes(canonicalLanguage)
      ? canonicalLanguage
      : languageOptions.find((item) => item === requestedLanguage);
    if (languageOptions.length > 1 && chosenLanguage) {
      update.language = chosenLanguage;
    }
    if (sealed) {
      const stock = Number(body.stock);
      const condition = sealedCondition(String(body.condition ?? existing.condition));
      if (!condition) return NextResponse.json({ error: "Choose Factory sealed or Packaging damaged." }, { status: 400 });
      if (!Number.isInteger(stock) || stock < 1 || stock > 99) return NextResponse.json({ error: "Stock must be between 1 and 99." }, { status: 400 });
      update.stock = stock;
      update.condition = condition;
    } else if (graded) {
      update.stock = 1;
      if (existing.game === "Pokémon" && body.condition_note !== undefined) {
        const note = String(body.condition_note ?? "").trim();
        if (note && !conditionNote(note)) return NextResponse.json({ error: "Choose Off Centre (OC) or Misprint/Error card." }, { status: 400 });
        update.condition = withConditionNote(String(existing.condition ?? ""), note);
      }
    } else {
      const stock = Number(body.stock);
      const condition = saleCondition(String(body.condition ?? ""), String(existing.game ?? ""));
      if (!condition) {
        return NextResponse.json({ error: "Choose a condition." }, { status: 400 });
      }
      if (!Number.isInteger(stock) || stock < 1 || stock > 99) {
        return NextResponse.json({ error: "Stock must be between 1 and 99." }, { status: 400 });
      }
      update.stock = stock;
      update.condition = condition;
    }

    let saved = await db.from("products").update(update).eq("id", id).eq("seller_id", user.id).select("id").maybeSingle();
    if (saved.error && /business_legal_name|business_address|business_contact/.test(saved.error.message)) {
      if (update.seller_business === true) {
        return NextResponse.json({ error: "Business seller details are not enabled in the database yet." }, { status: 500 });
      }
      const { business_legal_name: _name, business_address: _address, business_contact: _contact, ...withoutIdentity } = update;
      saved = await db.from("products").update(withoutIdentity).eq("id", id).eq("seller_id", user.id).select("id").maybeSingle();
    }
    if (saved.error && /seller_business|language/.test(saved.error.message)) {
      const retryUpdate = { ...update };
      if (/seller_business/.test(saved.error.message)) delete retryUpdate.seller_business;
      if (/language/.test(saved.error.message)) delete retryUpdate.language;
      saved = await db.from("products").update(retryUpdate).eq("id", id).eq("seller_id", user.id).select("id").maybeSingle();
    }
    if (saved.error) throw saved.error;
    const data = saved.data;
    if (!data) return NextResponse.json({ error: "That listing is not yours." }, { status: 404 });
    if (typeof update.stock === "number") {
      await recordLowStockAlert(user.id, { id, name: String(existing.name ?? "This listing"), stock: update.stock, active: true });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update this listing.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const limited = await enforceRateLimit(request, "listing-update", user.id);
    if (limited) return limited;

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ error: "Unknown listing." }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin()
      .from("products")
      .update({ active: false, stock: 0 })
      .eq("id", id)
      .eq("seller_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: "That listing is not yours." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to remove this listing.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
