import { NextRequest, NextResponse } from "next/server";
import { userFromRequest } from "@/lib/require-user";
import { supabaseAdmin } from "@/lib/supabase";
import { enforceRateLimit } from "@/lib/rate-limit";
import { ownCardPhoto } from "@/lib/photos";
import { sellerPath } from "@/lib/seo";
import { SHOP_DESCRIPTION_LIMIT, SHOP_NAME_LIMIT, sellerSlug, shopImageOwned } from "@/lib/seller-tools";
import { loadSellerClassification } from "@/lib/seller-classification-store";
import { sellerKindLabel } from "@/lib/seller-classification";
import { readDiscountApprovals } from "@/lib/commission-store";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const db = supabaseAdmin();
  const loaded = await db.from("seller_profiles").select("display_name,slug,description,image_url,vacation,seller_business,business_legal_name,business_address,business_contact").eq("seller_id", user.id).maybeSingle();
  if (loaded.error && /seller_profiles/.test(loaded.error.message)) return NextResponse.json({ ready: false, shop: null });
  if (loaded.error) return NextResponse.json({ error: "The shop profile could not be loaded." }, { status: 500 });
  const classification = await loadSellerClassification(user.id);
  const approved = await readDiscountApprovals([user.id]);
  return NextResponse.json({
    ready: true,
    shop: loaded.data ? { ...loaded.data, path: sellerPath(loaded.data.slug) } : null,
    classification: {
      kind: classification.kind,
      label: sellerKindLabel(classification.kind, "seller"),
      conflict: classification.conflict,
      discountApproved: approved.has(user.id)
    }
  });
}

export async function PATCH(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await enforceRateLimit(request, "shop-profile", user.id);
  if (limited) return limited;
  const body = await request.json() as Record<string, unknown>;
  const db = supabaseAdmin();
  if (typeof body.vacation === "boolean" && Object.keys(body).length === 1) {
    const saved = await db.from("seller_profiles").update({ vacation: body.vacation, updated_at: new Date().toISOString() }).eq("seller_id", user.id).select("vacation").maybeSingle();
    if (saved.error && /seller_profiles/.test(saved.error.message)) {
      return NextResponse.json({ error: "Apply the seller tools migration before using vacation mode." }, { status: 503 });
    }
    if (!saved.data) return NextResponse.json({ error: "Save the shop profile before pausing the shop." }, { status: 400 });
    return NextResponse.json({ ok: true, vacation: saved.data.vacation });
  }

  const displayName = String(body.displayName ?? "").trim();
  const description = String(body.description ?? "").trim();
  const imageUrl = String(body.imageUrl ?? "").trim();
  const business = body.sellerBusiness === true;
  const legalName = String(body.businessLegalName ?? "").trim();
  const address = String(body.businessAddress ?? "").trim();
  const contact = String(body.businessContact ?? "").trim();
  if (displayName.length < 2 || displayName.length > SHOP_NAME_LIMIT) {
    return NextResponse.json({ error: "Enter a shop name of 2 to 40 characters." }, { status: 400 });
  }
  if (description.length > SHOP_DESCRIPTION_LIMIT) {
    return NextResponse.json({ error: "The shop description is too long." }, { status: 400 });
  }
  if (imageUrl && (!ownCardPhoto(imageUrl) || !shopImageOwned(imageUrl, user.id) || body.imageRight !== true)) {
    return NextResponse.json({ error: "Upload a profile image you have the right to use." }, { status: 400 });
  }
  if (business && (legalName.length < 2 || address.length < 8 || !contact.includes("@"))) {
    return NextResponse.json({ error: "A business shop needs the legal name, postal address and contact email." }, { status: 400 });
  }
  const existing = await db.from("seller_profiles").select("slug").eq("seller_id", user.id).maybeSingle();
  if (existing.error && /seller_profiles/.test(existing.error.message)) {
    return NextResponse.json({ error: "Apply the seller tools migration before saving a shop profile." }, { status: 503 });
  }
  if (existing.error) return NextResponse.json({ error: "The shop profile could not be saved." }, { status: 500 });
  const slug = existing.data?.slug ?? await unusedSlug(displayName);
  if (!slug) return NextResponse.json({ error: "Enter a shop name that can be used in a web address." }, { status: 400 });
  const row = {
    seller_id: user.id,
    display_name: displayName,
    slug,
    description,
    image_url: imageUrl || null,
    seller_business: business,
    business_legal_name: business ? legalName : null,
    business_address: business ? address : null,
    business_contact: business ? contact : null,
    updated_at: new Date().toISOString()
  };
  const saved = existing.data
    ? await db.from("seller_profiles").update(row).eq("seller_id", user.id).select("slug").maybeSingle()
    : await db.from("seller_profiles").insert({ ...row, vacation: false }).select("slug").maybeSingle();
  if (saved.error || !saved.data) return NextResponse.json({ error: "The shop profile could not be saved." }, { status: 500 });
  const classification = await loadSellerClassification(user.id);
  const approved = await readDiscountApprovals([user.id]);
  return NextResponse.json({
    ok: true,
    path: sellerPath(saved.data.slug),
    classification: {
      kind: classification.kind,
      label: sellerKindLabel(classification.kind, "seller"),
      conflict: classification.conflict,
      discountApproved: approved.has(user.id)
    }
  });
}

async function unusedSlug(name: string) {
  const base = sellerSlug(name);
  if (!base) return null;
  const db = supabaseAdmin();
  for (let suffix = 0; suffix < 20; suffix += 1) {
    const slug = suffix === 0 ? base : `${base}-${suffix + 1}`.slice(0, 80);
    const taken = await db.from("seller_profiles").select("seller_id").eq("slug", slug).maybeSingle();
    if (!taken.data) return slug;
  }
  return null;
}
