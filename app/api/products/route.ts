import { NextRequest, NextResponse } from "next/server";
import { conditionLabel } from "@/lib/catalog";
import { enforceRateLimit } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase";

async function completedParcelCounts(db: ReturnType<typeof supabaseAdmin>) {
  const loaded = await db.from("shipments").select("seller_id,seller_key").is("refunded_at", null).or("received_at.not.is.null,delivered_at.not.is.null,transfer_id.not.is.null,released_at.not.is.null");
  if (loaded.error) return null;
  const counts = new Map<string, number>();
  for (const row of loaded.data ?? []) {
    const key = row.seller_id || (row.seller_key === "shop" ? "shop" : "");
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export async function GET(request: NextRequest) {
  try {
    const limited = await enforceRateLimit(request, "market-read");
    if (limited) return limited;
    const db = supabaseAdmin();
    const listed = "id,name,game,set_name,card_number,rarity,condition,grader,grade,cert_number,price_pence,image_url,back_image_url,stock,description,seller_id,seller_name,seller_business,language";
    const withCatalogue = await db.from("products").select(`${listed},postage_size,bundle_size,catalogue_id,catalogue_cards(slug,finish,edition,product_type,set_code,image_url,language)`).eq("active", true).gt("stock", 0).order("created_at", { ascending: false });
    const full = withCatalogue.error && /language/.test(withCatalogue.error.message)
      ? await db.from("products").select(`${listed},postage_size,bundle_size,catalogue_id,catalogue_cards(slug,finish,edition,product_type,set_code,image_url)`).eq("active", true).gt("stock", 0).order("created_at", { ascending: false })
      : withCatalogue.error && /catalogue/.test(withCatalogue.error.message)
      ? await db.from("products").select(`${listed},postage_size,bundle_size`).eq("active", true).gt("stock", 0).order("created_at", { ascending: false })
      : withCatalogue;
    const withSeller = full.error && /bundle_size|postage_size/.test(full.error.message)
      ? await db.from("products").select(listed).eq("active", true).gt("stock", 0).order("created_at", { ascending: false })
      : full;
    if (withSeller.error && /seller_id|seller_name|seller_business|grader|grade|cert_number|back_image_url|language/.test(withSeller.error.message)) {
      const fallback = await db.from("products").select("id,name,game,set_name,card_number,rarity,condition,price_pence,image_url,stock,description").eq("active", true).gt("stock", 0).order("created_at", { ascending: false });
      if (fallback.error) throw fallback.error;
      return NextResponse.json(
        { products: (fallback.data ?? []).map((product) => ({ ...product, condition: conditionLabel(product.condition) })) },
        { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } }
      );
    }
    if (withSeller.error) throw withSeller.error;

    const counts = await completedParcelCounts(db);
    return NextResponse.json({
      products: (withSeller.data ?? []).map((product) => {
        const linked = "catalogue_cards" in product ? product.catalogue_cards : null;
        const catalogue = Array.isArray(linked) ? linked[0] : linked;
        const { catalogue_cards: _catalogue, ...row } = product as typeof product & { catalogue_cards?: unknown };
        return {
          ...row,
          condition: conditionLabel(product.condition),
          ...(catalogue && typeof catalogue === "object" ? {
            catalogue_slug: "slug" in catalogue ? catalogue.slug : null,
            finish: "finish" in catalogue ? catalogue.finish : null,
            edition: "edition" in catalogue ? catalogue.edition : null,
            product_type: "product_type" in catalogue ? catalogue.product_type : null,
            set_code: "set_code" in catalogue ? catalogue.set_code : null,
            image_url: product.image_url || ("image_url" in catalogue ? catalogue.image_url : null),
            ...("language" in catalogue ? { catalogue_language: catalogue.language ?? null } : {})
          } : {}),
          ...(counts ? { completed_parcels: counts.get(("seller_id" in product && product.seller_id) || "shop") ?? 0 } : {})
        };
      })
    }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("SUPABASE PRODUCTS ERROR:", error);

    return NextResponse.json(
      { products: [] },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
