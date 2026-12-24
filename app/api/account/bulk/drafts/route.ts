import { NextRequest } from "next/server";
import { bulkFailure, bulkJson } from "@/lib/bulk-http";
import { MAX_CARD_MESSAGE, MAX_CARD_PENCE } from "@/lib/commission";
import { ownCardPhoto } from "@/lib/photos";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sellerName, userFromRequest } from "@/lib/require-user";
import { sellingBlockedResult } from "@/lib/seller-controls";
import { SELLER_READY_MESSAGE, sellerPayoutsReady, sellerStillOwes } from "@/lib/seller-payout";
import { SEALED_TRADING_CLOSED_MESSAGE, sealedPurchaseBlocked } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { listingTypeAllowed } from "@/lib/seller-classification-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return bulkJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "bulk-read", user.id);
  if (limited) return limited;
  const loaded = await supabaseAdmin().from("listing_drafts").select("id,name,game,set_name,card_number,language,edition,finish,rarity,condition,quantity,asking_pence,image_url,back_image_url,created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(100);
  if (loaded.error) return bulkFailure(loaded.error.message);
  return bulkJson({ drafts: loaded.data ?? [] });
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return bulkJson({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "listing-create", user.id);
  if (limited) return limited;
  if (!(await sellerPayoutsReady(user.id))) return bulkJson({ error: SELLER_READY_MESSAGE }, 400);
  if (await sellerStillOwes(user.id)) return bulkJson({ error: "A refund or chargeback is still unpaid. New listings stay off until that amount is taken from a payout." }, 400);
  const sellingGate = await sellingBlockedResult(user.id);
  if (sellingGate.error) return bulkJson({ error: "This listing could not be checked, so it was not saved." }, 503);
  if (sellingGate.blocked) return bulkJson({ error: sellingGate.blocked }, 403);
  const body = await request.json().catch(() => null);
  const id = String(body?.id ?? "");
  const selling = body?.sellerBusiness === "business" ? "business" : body?.sellerBusiness === "private" ? "private" : "";
  if (!selling) return bulkJson({ error: "Say whether you are a private seller or a business." }, 400);
  const classificationGate = await listingTypeAllowed(user.id, selling === "business");
  if (!classificationGate.ok) return bulkJson({ error: classificationGate.error }, 400);
  const draft = await supabaseAdmin().from("listing_drafts").select("*").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (draft.error) return bulkFailure(draft.error.message);
  if (!draft.data) return bulkJson({ error: "That draft is not on this account." }, 404);
  if (sealedPurchaseBlocked({ condition: draft.data.condition })) return bulkJson({ error: SEALED_TRADING_CLOSED_MESSAGE }, 403);
  const imageUrl = String(draft.data.image_url ?? "");
  const backImageUrl = String(draft.data.back_image_url ?? "");
  if (!imageUrl || !backImageUrl || !ownCardPhoto(imageUrl) || !ownCardPhoto(backImageUrl)) {
    return bulkJson({ error: "Add a photograph of the front and the back before listing this draft." }, 400);
  }
  const price = Number(draft.data.asking_pence);
  if (!Number.isInteger(price) || price <= 0) return bulkJson({ error: "Enter an asking price before listing this draft." }, 400);
  if (price > MAX_CARD_PENCE) return bulkJson({ error: MAX_CARD_MESSAGE }, 400);
  const saved = await supabaseAdmin().from("products").insert({
    name: draft.data.name,
    game: draft.data.game,
    set_name: draft.data.set_name,
    card_number: draft.data.card_number,
    rarity: draft.data.rarity,
    condition: draft.data.condition,
    price_pence: price,
    stock: draft.data.quantity,
    image_url: imageUrl,
    back_image_url: backImageUrl,
    active: true,
    seller_id: user.id,
    seller_name: sellerName(user),
    seller_business: selling === "business",
    language: draft.data.language,
    postage_size: "large-letter"
  }).select("id").single();
  if (saved.error) return bulkJson({ error: "The draft could not be listed." }, 500);
  await supabaseAdmin().from("listing_drafts").delete().eq("id", id).eq("owner_id", user.id);
  return bulkJson({ listingId: saved.data?.id ?? null });
}
