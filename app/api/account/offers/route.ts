import { NextRequest, NextResponse } from "next/server";
import { gbp } from "@/lib/catalog";
import { expireDueOffers, holdCount, notify, storageUnavailable } from "@/lib/offer-store";
import {
  counterAmount,
  OFFER_COOLDOWN_MESSAGE,
  decideSubmission,
  expiryHours,
  offerActionError,
  offerExpiry,
  offerExpired,
  offerPence,
  optionalOfferPence,
  presentOffer,
  settingsError
} from "@/lib/offers";
import { enforceRateLimit } from "@/lib/rate-limit";
import { minimumBeforePurchase, offerMinimumMessage } from "@/lib/loss-prevention";
import { userFromRequest } from "@/lib/require-user";
import { offerLimitMessage } from "@/lib/risk-store";
import { parcelQuote } from "@/lib/shipping";
import { readMinimumOrder } from "@/lib/shop-settings";
import { sellingBlockedResult } from "@/lib/seller-controls";
import { SEALED_TRADING_CLOSED_MESSAGE } from "@/lib/sealed";
import { COMMERCIAL_TRADING_CLOSED_MESSAGE, COMMERCIAL_TRADING_OPEN } from "@/lib/trading";
import { sealedPurchaseBlockedIds } from "@/lib/sealed-store";
import { supabaseAdmin } from "@/lib/supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } });
}

function offerPostage(postageSize: string | null | undefined, cardPence: number) {
  return parcelQuote([{ postageSize, quantity: 1, unitPricePence: cardPence, graded: false, cardsInListing: 1 }]).pence;
}

function notReady() {
  return json({ ready: false, error: "Offers are not ready on this shop yet." }, 503);
}

export async function GET(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "offer-read", user.id);
  if (limited) return limited;
  try {
    await expireDueOffers();
    const db = supabaseAdmin();
    const sent = await db.from("offers").select("id,listing_id,seller_id,buyer_id,status,amount_pence,asking_pence,expires_at,turn,created_at").eq("buyer_id", user.id).order("created_at", { ascending: false }).limit(100);
    if (storageUnavailable(sent.error)) return notReady();
    if (sent.error) throw new Error(sent.error.message);
    const received = await db.from("offers").select("id,listing_id,seller_id,buyer_id,status,amount_pence,asking_pence,expires_at,turn,created_at").eq("seller_id", user.id).order("created_at", { ascending: false }).limit(100);
    if (received.error) throw new Error(received.error.message);
    const rows = [...(sent.data ?? []), ...(received.data ?? [])];
    const ids = [...new Set(rows.map((row) => row.id))];
    const events = ids.length
      ? await db.from("offer_events").select("offer_id,action,amount_pence,note,created_at").in("offer_id", ids).order("created_at", { ascending: true })
      : { data: [], error: null };
    if (events.error) throw new Error(events.error.message);
    const listingIds = [...new Set(rows.map((row) => row.listing_id))];
    const names = listingIds.length
      ? await db.from("products").select("id,name").in("id", listingIds)
      : { data: [], error: null };
    if (names.error) throw new Error(names.error.message);
    const nameOf = new Map((names.data ?? []).map((row) => [row.id, row.name]));
    const eventsOf = new Map<string, { action: string; amountPence: number; createdAt: string; note: string }[]>();
    for (const event of events.data ?? []) {
      const list = eventsOf.get(event.offer_id) ?? [];
      list.push({ action: event.action, amountPence: event.amount_pence, createdAt: event.created_at, note: event.note ?? "" });
      eventsOf.set(event.offer_id, list);
    }
    const offers = rows.flatMap((row) => {
      const view = presentOffer({
        id: row.id,
        listingId: row.listing_id,
        listingName: nameOf.get(row.listing_id) ?? "Listing",
        viewerId: user.id,
        buyerId: row.buyer_id,
        sellerId: row.seller_id,
        status: row.status,
        amountPence: row.amount_pence,
        askingPence: row.asking_pence,
        expiresAt: row.expires_at,
        turn: row.turn,
        createdAt: row.created_at,
        events: eventsOf.get(row.id) ?? []
      });
      return view ? [view] : [];
    });
    const notes = await db.from("offer_notifications").select("id,offer_id,title,body,created_at,read_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(50);
    if (storageUnavailable(notes.error)) return notReady();
    if (notes.error) throw new Error(notes.error.message);
    const listings = await db.from("products").select("id,name,price_pence,stock,active").eq("seller_id", user.id).eq("active", true).order("created_at", { ascending: false });
    if (listings.error) throw new Error(listings.error.message);
    const settings = await db.from("listing_offer_settings").select("listing_id,enabled,minimum_pence,auto_accept_pence,expiry_hours").eq("seller_id", user.id);
    if (storageUnavailable(settings.error)) return notReady();
    if (settings.error) throw new Error(settings.error.message);
    const settingOf = new Map((settings.data ?? []).map((row) => [row.listing_id, row]));
    const shopMinimum = await readMinimumOrder();
    return json({
      ready: true,
      shopMinimumPence: shopMinimum.enabled ? shopMinimum.minimumPence : 0,
      shopMinimumNotice: shopMinimum.enabled ? minimumBeforePurchase(shopMinimum.minimumPence) : "",
      offers,
      notifications: (notes.data ?? []).map((row) => ({ id: row.id, offerId: row.offer_id, title: row.title, body: row.body, createdAt: row.created_at, readAt: row.read_at })),
      listings: (listings.data ?? []).map((row) => {
        const setting = settingOf.get(row.id);
        return {
          id: row.id,
          name: row.name,
          askingPence: row.price_pence,
          stock: row.stock,
          enabled: setting?.enabled === true,
          minimumPence: setting?.minimum_pence ?? null,
          autoAcceptPence: setting?.auto_accept_pence ?? null,
          expiryHours: setting?.expiry_hours ?? 48
        };
      })
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Offers could not be loaded.";
    return json({ error: message }, 400);
  }
}

async function ownedListing(listingId: string, sellerId: string) {
  const db = supabaseAdmin();
  const loaded = await db.from("products").select("id,name,seller_id,price_pence,stock,active,paused").eq("id", listingId).eq("seller_id", sellerId).maybeSingle();
  if (loaded.error) throw new Error(loaded.error.message);
  return loaded.data;
}

async function saveSettings(userId: string, body: { listingId?: unknown; enabled?: unknown; minimum?: unknown; autoAccept?: unknown; expiryHours?: unknown }) {
  const listingId = String(body.listingId ?? "");
  if (!UUID.test(listingId)) return json({ error: "Unknown listing." }, 400);
  const listing = await ownedListing(listingId, userId);
  if (!listing) return json({ error: "That listing is not yours." }, 404);
  if (body.enabled === true) {
    const sealedGate = await sealedPurchaseBlockedIds([listingId]);
    if (sealedGate.error) return json({ error: sealedGate.error }, 503);
    if (sealedGate.blocked.has(listingId)) return json({ error: SEALED_TRADING_CLOSED_MESSAGE }, 403);
  }
  const minimum = optionalOfferPence(String(body.minimum ?? ""));
  if ("error" in minimum) return json({ error: minimum.error }, 400);
  const autoAccept = optionalOfferPence(String(body.autoAccept ?? ""));
  if ("error" in autoAccept) return json({ error: autoAccept.error }, 400);
  const hours = expiryHours(body.expiryHours);
  const invalid = settingsError({ askingPence: listing.price_pence, minimumPence: minimum.pence, autoAcceptPence: autoAccept.pence, hours });
  if (invalid) return json({ error: invalid }, 400);
  const db = supabaseAdmin();
  const saved = await db.from("listing_offer_settings").upsert({
    listing_id: listingId,
    seller_id: userId,
    enabled: body.enabled === true,
    minimum_pence: minimum.pence,
    auto_accept_pence: autoAccept.pence,
    expiry_hours: hours,
    updated_at: new Date().toISOString()
  }, { onConflict: "listing_id" });
  if (storageUnavailable(saved.error)) return notReady();
  if (saved.error) throw new Error(saved.error.message);
  return json({ ok: true });
}

async function submitOffer(userId: string, body: { listingId?: unknown; amount?: unknown }) {
  if (!COMMERCIAL_TRADING_OPEN) return json({ error: COMMERCIAL_TRADING_CLOSED_MESSAGE }, 403);
  const listingId = String(body.listingId ?? "");
  if (!UUID.test(listingId)) return json({ error: "Unknown listing." }, 400);
  const amount = offerPence(String(body.amount ?? ""));
  if ("error" in amount) return json({ error: amount.error }, 400);
  const minimum = await readMinimumOrder();
  if (minimum.enabled && amount.pence < minimum.minimumPence) return json({ error: offerMinimumMessage(amount.pence, minimum.minimumPence) }, 400);
  const db = supabaseAdmin();
  const loaded = await db.from("products").select("id,name,seller_id,seller_name,price_pence,stock,active,paused,postage_size").eq("id", listingId).maybeSingle();
  if (loaded.error) throw new Error(loaded.error.message);
  const listing = loaded.data;
  if (!listing || !listing.seller_id) return json({ error: "This listing cannot take an offer." }, 400);
  const sellingGate = await sellingBlockedResult(listing.seller_id);
  if (sellingGate.error) return json({ error: "This offer could not be checked, so it was not saved." }, 503);
  if (sellingGate.blocked) return json({ error: sellingGate.blocked }, 403);
  const sealedGate = await sealedPurchaseBlockedIds([listingId]);
  if (sealedGate.error) return json({ error: sealedGate.error }, 503);
  if (sealedGate.blocked.has(listingId)) return json({ error: SEALED_TRADING_CLOSED_MESSAGE }, 403);
  const overSellerLimit = await offerLimitMessage(listing.seller_id, listing.seller_name || "This seller", amount.pence, offerPostage(listing.postage_size, amount.pence));
  if (overSellerLimit) return json({ error: overSellerLimit }, 400);
  const settings = await db.from("listing_offer_settings").select("enabled,minimum_pence,auto_accept_pence,expiry_hours").eq("listing_id", listingId).eq("seller_id", listing.seller_id).maybeSingle();
  if (storageUnavailable(settings.error)) return notReady();
  if (settings.error) throw new Error(settings.error.message);
  const away = await db.from("seller_profiles").select("vacation").eq("seller_id", listing.seller_id).maybeSingle();
  const vacation = !away.error && away.data?.vacation === true;
  const holds = await holdCount(listingId, null);
  const decision = decideSubmission({
    enabled: settings.data?.enabled === true,
    vacation,
    paused: listing.paused === true,
    active: listing.active === true,
    owner: listing.seller_id === userId,
    askingPence: listing.price_pence,
    amountPence: amount.pence,
    minimumPence: settings.data?.minimum_pence ?? null,
    autoAcceptPence: settings.data?.auto_accept_pence ?? null,
    stock: listing.stock,
    holds
  });
  if (!decision.ok) return json({ error: decision.error }, 400);
  const hours = settings.data?.expiry_hours ?? 48;
  const placed = await db.rpc("offer_place", {
    p_listing: listingId,
    p_seller: listing.seller_id,
    p_buyer: userId,
    p_amount: amount.pence,
    p_asking: listing.price_pence,
    p_expires: offerExpiry(hours, new Date()),
    p_declined: decision.outcome === "declined"
  });
  if (placed.error) {
    if (storageUnavailable(placed.error)) return notReady();
    throw new Error(placed.error.message);
  }
  const placedText = String(placed.data ?? "");
  if (placedText === "blocked") return json({ error: OFFER_COOLDOWN_MESSAGE }, 400);
  if (placedText === "open") return json({ error: "You already have an open offer on this card." }, 400);
  if (!placedText.startsWith("placed:")) return json({ error: "The offer could not be saved." }, 400);
  const offerId = placedText.slice("placed:".length);
  if (decision.outcome === "accepted") {
    const reserved = await db.rpc("offer_try_accept", { p_offer: offerId, p_hours: hours });
    if (reserved.error) {
      if (storageUnavailable(reserved.error)) return notReady();
      throw new Error(reserved.error.message);
    }
    if (reserved.data === "accepted") {
      await db.from("offer_events").insert({ offer_id: offerId, actor_id: userId, action: "auto_accept", amount_pence: amount.pence, note: "" });
      await notify(db, userId, offerId, "Your offer was accepted", `${listing.name} can be paid from your offers at ${gbp(amount.pence)}. You have 24 hours to pay.`);
      await notify(db, listing.seller_id, offerId, "An offer was accepted", `An offer of ${gbp(amount.pence)} for ${listing.name} was accepted.`);
      return json({ ok: true, status: "accepted" });
    }
    if (reserved.data === "expired") return json({ error: "This offer has expired." }, 400);
  }
  const action = decision.outcome === "declined" ? "decline" : "submit";
  await db.from("offer_events").insert({
    offer_id: offerId,
    actor_id: userId,
    action,
    amount_pence: amount.pence,
    note: decision.note ?? ""
  });
  if (decision.outcome === "declined") {
    await notify(db, listing.seller_id, offerId, "An offer was declined", `An offer of ${gbp(amount.pence)} for ${listing.name} was below your minimum.`);
    return json({ ok: true, status: "declined" });
  }
  await notify(db, listing.seller_id, offerId, "New offer", `A buyer offered ${gbp(amount.pence)} for ${listing.name}.`);
  return json({ ok: true, status: "pending" });
}

async function changeOffer(userId: string, body: { action?: unknown; offerId?: unknown; amount?: unknown }) {
  const action = String(body.action ?? "");
  if (action !== "accept" && action !== "decline" && action !== "counter" && action !== "withdraw") {
    return json({ error: "That offer action is not available." }, 400);
  }
  if ((action === "accept" || action === "counter") && !COMMERCIAL_TRADING_OPEN) {
    return json({ error: COMMERCIAL_TRADING_CLOSED_MESSAGE }, 403);
  }
  const offerId = String(body.offerId ?? "");
  if (!UUID.test(offerId)) return json({ error: "That offer could not be found." }, 400);
  const db = supabaseAdmin();
  const loaded = await db.from("offers").select("id,listing_id,seller_id,buyer_id,status,amount_pence,asking_pence,expires_at,turn").eq("id", offerId).maybeSingle();
  if (storageUnavailable(loaded.error)) return notReady();
  if (loaded.error) throw new Error(loaded.error.message);
  const offer = loaded.data;
  if (!offer || (offer.buyer_id !== userId && offer.seller_id !== userId)) return json({ error: "That offer could not be found." }, 404);
  const actor = offer.buyer_id === userId ? "buyer" : "seller";
  if (offerExpired(offer.expires_at, new Date()) && offer.status !== "paid") {
    await db.from("offers").update({ status: "expired", turn: "none", updated_at: new Date().toISOString() }).eq("id", offer.id).in("status", ["pending", "countered", "accepted"]);
    return json({ error: "This offer has expired." }, 400);
  }
  const blocked = offerActionError({ actor, action, status: offer.status, turn: offer.turn, expired: false });
  if (blocked) return json({ error: blocked }, 400);
  if (action === "accept" || action === "counter") {
    if (!COMMERCIAL_TRADING_OPEN) return json({ error: COMMERCIAL_TRADING_CLOSED_MESSAGE }, 403);
    const sellingGate = await sellingBlockedResult(offer.seller_id);
    if (sellingGate.error) return json({ error: "This offer could not be checked, so it was not saved." }, 503);
    if (sellingGate.blocked) return json({ error: sellingGate.blocked }, 403);
    const sealedGate = await sealedPurchaseBlockedIds([offer.listing_id]);
    if (sealedGate.error) return json({ error: sealedGate.error }, 503);
    if (sealedGate.blocked.has(offer.listing_id)) return json({ error: SEALED_TRADING_CLOSED_MESSAGE }, 403);
  }
  const listing = await db.from("products").select("id,name,price_pence,stock,active,paused").eq("id", offer.listing_id).maybeSingle();
  if (listing.error) throw new Error(listing.error.message);
  const card = listing.data;
  const settings = await db.from("listing_offer_settings").select("expiry_hours").eq("listing_id", offer.listing_id).maybeSingle();
  if (settings.error && !storageUnavailable(settings.error)) throw new Error(settings.error.message);
  const hours = settings.data?.expiry_hours ?? 48;
  const now = new Date().toISOString();
  if (action === "counter") {
    const amount = counterAmount(String(body.amount ?? ""), card?.price_pence ?? offer.asking_pence);
    if ("error" in amount) return json({ error: amount.error }, 400);
    const minimum = await readMinimumOrder();
    if (minimum.enabled && amount.pence < minimum.minimumPence) return json({ error: offerMinimumMessage(amount.pence, minimum.minimumPence) }, 400);
    const overSellerLimit = await offerLimitMessage(offer.seller_id, "This seller", amount.pence, offerPostage(null, amount.pence));
    if (overSellerLimit) return json({ error: overSellerLimit }, 400);
    const saved = await db.from("offers").update({
      status: "countered",
      turn: "buyer",
      amount_pence: amount.pence,
      asking_pence: card?.price_pence ?? offer.asking_pence,
      expires_at: offerExpiry(hours, new Date()),
      updated_at: now
    }).eq("id", offer.id).eq("status", "pending").select("id").maybeSingle();
    if (saved.error) throw new Error(saved.error.message);
    if (!saved.data) return json({ error: "That offer cannot be changed." }, 400);
    await db.from("offer_events").insert({ offer_id: offer.id, actor_id: userId, action: "counter", amount_pence: amount.pence, note: "" });
    await notify(db, offer.buyer_id, offer.id, "Counteroffer", `The seller countered at ${gbp(amount.pence)} for ${card?.name ?? "a card"}.`);
    return json({ ok: true, status: "countered" });
  }
  if (action === "decline" || action === "withdraw") {
    const status = action === "decline" ? "declined" : "withdrawn";
    const saved = await db.from("offers").update({ status, turn: "none", updated_at: now }).eq("id", offer.id).eq("status", offer.status).select("id").maybeSingle();
    if (saved.error) throw new Error(saved.error.message);
    if (!saved.data) return json({ error: "That offer cannot be changed." }, 400);
    await db.from("offer_events").insert({ offer_id: offer.id, actor_id: userId, action, amount_pence: offer.amount_pence, note: "" });
    const other = actor === "buyer" ? offer.seller_id : offer.buyer_id;
    await notify(db, other, offer.id, action === "decline" ? "An offer was declined" : "An offer was withdrawn", `${card?.name ?? "A card"} is no longer under that offer.`);
    return json({ ok: true, status });
  }
  const away = await db.from("seller_profiles").select("vacation").eq("seller_id", offer.seller_id).maybeSingle();
  if (!away.error && away.data?.vacation === true) return json({ error: "This seller is not taking new orders." }, 400);
  if (!card || card.active === false || card.paused === true) return json({ error: "This listing is not available." }, 400);
  const minimum = await readMinimumOrder();
  if (minimum.enabled && offer.amount_pence < minimum.minimumPence) return json({ error: offerMinimumMessage(offer.amount_pence, minimum.minimumPence) }, 400);
  const overSellerLimit = await offerLimitMessage(offer.seller_id, "This seller", offer.amount_pence, offerPostage(null, offer.amount_pence));
  if (overSellerLimit) return json({ error: overSellerLimit }, 400);
  const reserved = await db.rpc("offer_try_accept", { p_offer: offer.id, p_hours: hours });
  if (reserved.error) {
    if (storageUnavailable(reserved.error)) return notReady();
    throw new Error(reserved.error.message);
  }
  if (reserved.data === "stock" || reserved.data === "unavailable") return json({ error: "This card is no longer available in that quantity." }, 400);
  if (reserved.data === "expired") return json({ error: "This offer has expired." }, 400);
  if (reserved.data !== "accepted") return json({ error: "That offer cannot be changed." }, 400);
  await db.from("offer_events").insert({ offer_id: offer.id, actor_id: userId, action: "accept", amount_pence: offer.amount_pence, note: "" });
  await notify(db, offer.buyer_id, offer.id, "Offer accepted", `${card.name} can be paid from your offers at ${gbp(offer.amount_pence)}. You have 24 hours to pay.`);
  if (actor === "buyer") await notify(db, offer.seller_id, offer.id, "Counteroffer accepted", `Your counteroffer of ${gbp(offer.amount_pence)} for ${card.name} was accepted.`);
  return json({ ok: true, status: "accepted" });
}

export async function POST(request: NextRequest) {
  const user = await userFromRequest(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const limited = await enforceRateLimit(request, "offer-write", user.id);
  if (limited) return limited;
  try {
    const body = await request.json();
    const action = String(body.action ?? "");
    if (action === "settings") return await saveSettings(user.id, body);
    if (action === "submit") return await submitOffer(user.id, body);
    if (action === "read") {
      const noteId = String(body.notificationId ?? "");
      if (!UUID.test(noteId)) return json({ error: "That update could not be found." }, 400);
      const saved = await supabaseAdmin().from("offer_notifications").update({ read_at: new Date().toISOString() }).eq("id", noteId).eq("owner_id", user.id);
      if (storageUnavailable(saved.error)) return notReady();
      if (saved.error) throw new Error(saved.error.message);
      return json({ ok: true });
    }
    return await changeOffer(user.id, body);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The offer could not be saved.";
    return json({ error: message }, 400);
  }
}
