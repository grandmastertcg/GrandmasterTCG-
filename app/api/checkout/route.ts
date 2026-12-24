import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { stripeClient } from "@/lib/stripe";
import { userFromRequest } from "@/lib/require-user";
import { MAX_CARD_MESSAGE, MAX_CARD_PENCE } from "@/lib/commission";
import { applyOrderCommission, readCommissionSchedule } from "@/lib/commission-store";
import { createPendingOrder, sellerKey } from "@/lib/fulfillment";
import { bundleSize, parcelQuote, postageSize, type PackedItem, type ParcelCard } from "@/lib/shipping";
import { saleCondition } from "@/lib/catalog";
import { SEALED_TRADING_CLOSED_MESSAGE, isSealedCondition } from "@/lib/sealed";
import { COMMERCIAL_TRADING_CLOSED_MESSAGE, COMMERCIAL_TRADING_OPEN } from "@/lib/trading";
import { listingPacks, sealedPurchaseBlockedIds } from "@/lib/sealed-store";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sellingBlockedResult } from "@/lib/seller-controls";
import { BUYER_SELLING_BLOCK_MESSAGE } from "@/lib/support-centre";
import { sellerPayoutsReady } from "@/lib/seller-payout";
import { releaseCheckoutStock, reserveCheckoutStock } from "@/lib/checkout-holds";
import { holdCount } from "@/lib/offer-store";
import { minimumOrderMessage } from "@/lib/loss-prevention";
import { acceptedCheckout, offerPaymentError, offerStorageMissing } from "@/lib/offers";
import { reserveCheckout } from "@/lib/risk-store";
import { readMinimumOrder } from "@/lib/shop-settings";
import { overlayCheckoutClassification } from "@/lib/seller-classification-store";

export async function POST(req: NextRequest) {
  let releaseOffer: string | null = null;
  let reservedSession: string | null = null;
  try {
    const body = await req.json();
    if (!COMMERCIAL_TRADING_OPEN) {
      return NextResponse.json({ error: COMMERCIAL_TRADING_CLOSED_MESSAGE }, { status: 403 });
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) {
      return NextResponse.json({ error: "Your basket is empty or invalid." }, { status: 400 });
    }
    const quantities = new Map<string, number>();
    for (const item of body.items as { product_id?: unknown; quantity?: unknown }[]) {
      const productId = String(item?.product_id ?? "");
      const quantity = Number(item?.quantity);
      if (!/^[0-9a-f-]{36}$/i.test(productId)) {
        return NextResponse.json({ error: "Sample listings cannot be purchased. Add real products in the database first." }, { status: 400 });
      }
      if (!Number.isInteger(quantity) || quantity < 1) {
        return NextResponse.json({ error: "A card is no longer available in that quantity." }, { status: 400 });
      }
      const total = (quantities.get(productId) ?? 0) + quantity;
      if (!Number.isSafeInteger(total)) {
        return NextResponse.json({ error: "A card is no longer available in that quantity." }, { status: 400 });
      }
      quantities.set(productId, total);
    }
    const lines = [...quantities.entries()].map(([product_id, quantity]) => ({ product_id, quantity }));
    const ids = lines.map((line) => line.product_id);
    const buyer = await userFromRequest(req);
    if (!buyer?.email) {
      return NextResponse.json({ error: "Sign in before you check out." }, { status: 401 });
    }
    const limited = await enforceRateLimit(req, "checkout", buyer.id);
    if (limited) return limited;
    const db = supabaseAdmin();
    const withSale = await db.from("products").select("id,name,condition,language,grader,grade,catalogue_id,price_pence,stock,active,paused,seller_id,seller_name,seller_business,postage_size,bundle_size").in("id", ids);
    const withBusiness = withSale.error && /seller_business/.test(withSale.error.message)
      ? await db.from("products").select("id,name,condition,language,grader,grade,catalogue_id,price_pence,stock,active,paused,seller_id,seller_name,postage_size,bundle_size").in("id", ids)
      : withSale;
    const withPause = withBusiness.error && /language|grader|grade|catalogue_id/.test(withBusiness.error.message)
      ? await db.from("products").select("id,name,condition,price_pence,stock,active,paused,seller_id,seller_name,postage_size,bundle_size").in("id", ids)
      : withBusiness;
    const withBundle = withPause.error && /paused/.test(withPause.error.message)
      ? await db.from("products").select("id,name,condition,price_pence,stock,active,seller_id,seller_name,postage_size,bundle_size").in("id", ids)
      : withPause;
    const loaded = withBundle.error && /bundle_size|postage_size/.test(withBundle.error.message)
      ? await db.from("products").select("id,name,condition,price_pence,stock,active,seller_id,seller_name").in("id", ids)
      : withBundle;
    if (loaded.error || !loaded.data) throw loaded.error || new Error("Products unavailable");
    const products: Array<{ id: string; name: string; condition: string; language: string | null; grader: string | null; grade: string | null; catalogue_id: string | null; price_pence: number; stock: number; active: boolean; paused: boolean; seller_id: string | null; seller_name: string | null; seller_business: boolean; postage_size: string | null; bundle_size: number; pack: PackedItem | null }> = loaded.data.map((product) => ({
      id: product.id,
      name: product.name,
      condition: product.condition,
      language: "language" in product && typeof product.language === "string" ? product.language : null,
      grader: "grader" in product && typeof product.grader === "string" ? product.grader : null,
      grade: "grade" in product && typeof product.grade === "string" ? product.grade : null,
      catalogue_id: "catalogue_id" in product && typeof product.catalogue_id === "string" ? product.catalogue_id : null,
      price_pence: product.price_pence,
      stock: product.stock,
      active: product.active,
      paused: "paused" in product && product.paused === true,
      seller_id: product.seller_id,
      seller_name: product.seller_name,
      seller_business: "seller_business" in product && product.seller_business === true,
      postage_size: "postage_size" in product && typeof product.postage_size === "string" ? product.postage_size : null,
      bundle_size: "bundle_size" in product && typeof product.bundle_size === "number" ? bundleSize(product.bundle_size) : 1,
      pack: null
    }));
    const classified = await overlayCheckoutClassification(products);
    products.splice(0, products.length, ...classified);
    const packs = await listingPacks(products.map((product) => product.id));
    for (const product of products) product.pack = packs.get(product.id) ?? null;
    const sealedGate = await sealedPurchaseBlockedIds(ids);
    if (sealedGate.error) return NextResponse.json({ error: sealedGate.error }, { status: 503 });
    if (sealedGate.blocked.size > 0) return NextResponse.json({ error: SEALED_TRADING_CLOSED_MESSAGE }, { status: 400 });
    let offerId = "";
    const requestedOffer = typeof body.offerId === "string" ? body.offerId.trim() : "";
    if (requestedOffer) {
      if (!/^[0-9a-f-]{36}$/i.test(requestedOffer)) {
        return NextResponse.json({ error: "That offer could not be found." }, { status: 400 });
      }
      if (lines.length !== 1) {
        return NextResponse.json({ error: "An accepted offer pays for one copy." }, { status: 400 });
      }
      const loadedOffer = await db.from("offers").select("id,listing_id,buyer_id,status,amount_pence,expires_at").eq("id", requestedOffer).maybeSingle();
      if (loadedOffer.error) {
        if (offerStorageMissing(loadedOffer.error.message)) {
          return NextResponse.json({ error: "Offers are not ready on this shop yet." }, { status: 503 });
        }
        throw new Error(loadedOffer.error.message);
      }
      const offered = products.find((item) => item.id === lines[0].product_id);
      const held = await holdCount(lines[0].product_id, requestedOffer);
      const decision = acceptedCheckout({
        offer: loadedOffer.data ? {
          status: loadedOffer.data.status,
          amountPence: loadedOffer.data.amount_pence,
          buyerId: loadedOffer.data.buyer_id,
          listingId: loadedOffer.data.listing_id,
          expiresAt: loadedOffer.data.expires_at
        } : null,
        buyerId: buyer.id,
        listingId: lines[0].product_id,
        quantity: lines[0].quantity,
        stock: offered?.stock ?? 0,
        holds: held,
        now: new Date()
      });
      if ("error" in decision) return NextResponse.json({ error: decision.error }, { status: 400 });
      if (offered) offered.price_pence = decision.pricePence;
      offerId = requestedOffer;
    }
    const ownListings = products.filter((product) => product.seller_id === buyer.id);
    if (ownListings.length === 1) {
      return NextResponse.json({ error: `You cannot buy a card you listed: ${ownListings[0].name}.` }, { status: 400 });
    }
    if (ownListings.length > 1) {
      return NextResponse.json({ error: `You cannot buy these cards you listed: ${ownListings.map((product) => product.name).join("; ")}.` }, { status: 400 });
    }
    const sellerIds = [...new Set(products.flatMap((product) => product.seller_id ? [product.seller_id] : []))];
    const away = sellerIds.length
      ? await db.from("seller_profiles").select("seller_id").in("seller_id", sellerIds).eq("vacation", true)
      : { data: [], error: null };
    const awayIds = new Set((away.error ? [] : away.data ?? []).map((row) => row.seller_id));
    for (const sellerId of sellerIds) {
      const sellingGate = await sellingBlockedResult(sellerId);
      if (sellingGate.error) return NextResponse.json({ error: "This order could not be checked, so it was not taken." }, { status: 503 });
      if (sellingGate.blocked) return NextResponse.json({ error: BUYER_SELLING_BLOCK_MESSAGE }, { status: 400 });
      if (await sellerPayoutsReady(sellerId)) continue;
      const sellerName = products.find((product) => product.seller_id === sellerId)?.seller_name || "That seller";
      return NextResponse.json({ error: `${sellerName} has not finished the Stripe identity and bank check, so that card cannot be bought yet.` }, { status: 400 });
    }
    const reserved = new Map<string, number>();
    for (const line of lines) {
      const except = offerId && line.product_id === lines[0].product_id ? offerId : null;
      reserved.set(line.product_id, await holdCount(line.product_id, except));
    }
    const cardItems = lines.map((item) => {
      const p = products.find(x => x.id === item.product_id);
      const qty = item.quantity;
      const free = p ? p.stock - (reserved.get(p.id) ?? 0) : 0;
      if (!p || !p.active || p.paused || (p.seller_id && awayIds.has(p.seller_id)) || qty > free) throw new Error("A card is no longer available in that quantity.");
      if (isSealedCondition(p.condition) && !p.pack) throw new Error("This sealed product does not have a package size yet.");
      const title = p.bundle_size > 1 ? `${p.name} (${p.bundle_size} cards)` : p.name;
      return { price_data: { currency: "gbp", product_data: { name: `${title} (${p.condition})` }, unit_amount: p.price_pence }, quantity: qty, sellerId: p.seller_id, sellerKey: sellerKey(p.seller_id), sellerName: p.seller_name || "GrandmasterTCG", postageSize: postageSize(p.postage_size).id, graded: isSealedCondition(p.condition) ? false : saleCondition(p.condition) == null, cardsInListing: isSealedCondition(p.condition) ? 1 : p.bundle_size, pack: p.pack };
    });
    const postageGroups = new Map<string, { sellerId: string | null; sellerName: string; cards: ParcelCard[] }>();
    for (const item of cardItems) {
      const current = postageGroups.get(item.sellerKey) ?? { sellerId: item.sellerId, sellerName: item.sellerName, cards: [] as ParcelCard[] };
      current.cards.push({ postageSize: item.postageSize, quantity: item.quantity, unitPricePence: item.price_data.unit_amount, graded: item.graded, cardsInListing: item.cardsInListing, pack: item.pack });
      postageGroups.set(item.sellerKey, current);
    }
    const minimum = await readMinimumOrder();
    for (const group of postageGroups.values()) {
      const cards = group.cards.reduce((sum, card) => sum + card.unitPricePence * card.quantity, 0);
      if (cards > MAX_CARD_PENCE) {
        return NextResponse.json({ error: `${group.sellerName}: ${MAX_CARD_MESSAGE}` }, { status: 400 });
      }
      if (minimum.enabled && cards < minimum.minimumPence) {
        return NextResponse.json({ error: minimumOrderMessage(group.sellerName, cards, minimum.minimumPence) }, { status: 400 });
      }
    }
    for (const group of postageGroups.values()) {
      const quote = parcelQuote(group.cards);
      if (quote.outside) return NextResponse.json({ error: quote.label }, { status: 400 });
    }
    const risk = await reserveCheckout([...postageGroups.values()].map((group) => ({
      sellerId: group.sellerId,
      sellerName: group.sellerName,
      cardPence: group.cards.reduce((sum, card) => sum + card.unitPricePence * card.quantity, 0),
      postagePence: parcelQuote(group.cards).pence,
      offerId: offerId && postageGroups.size === 1 ? offerId : null
    })), buyer.id);
    if (!risk.ok) return NextResponse.json({ error: risk.error }, { status: 400 });
    const postageItems = [...postageGroups.values()].map((group) => {
      const quote = parcelQuote(group.cards);
      const service = quote.insured ? "Special Delivery" : "Royal Mail Tracked 48";
      return {
        price_data: { currency: "gbp", product_data: { name: `UK ${service} from ${group.sellerName} (${quote.label})` }, unit_amount: quote.pence },
        quantity: 1
      };
    });
    const line_items = [
      ...cardItems.map((item: { price_data: { currency: string; product_data: { name: string }; unit_amount: number }; quantity: number }) => ({ price_data: item.price_data, quantity: item.quantity })),
      ...postageItems
    ];
    const salePence = cardItems.reduce((sum: number, item: { price_data: { unit_amount: number }; quantity: number }) => sum + item.price_data.unit_amount * item.quantity, 0);
    const commissionLines = lines.map((item) => {
      const product = products.find((row) => row.id === item.product_id);
      return {
        seller_id: product?.seller_id ?? null,
        seller_business: product?.seller_business === true,
        lineTotal: (product?.price_pence ?? 0) * item.quantity,
        commission_pence: 0
      };
    });
    const schedule = await readCommissionSchedule();
    const commissionPence = (await applyOrderCommission(commissionLines, schedule)).commissionPence;
    const postagePence = postageItems.reduce((sum, item) => sum + item.price_data.unit_amount, 0);
    const stripe = stripeClient();
    const base = process.env.NEXT_PUBLIC_SITE_URL;
    if (!base) throw new Error("Site URL is not configured.");
    if (offerId) {
      const begun = await db.rpc("offer_begin_payment", { p_offer: offerId, p_buyer: buyer.id });
      if (begun.error) {
        if (offerStorageMissing(begun.error.message)) {
          return NextResponse.json({ error: "Offers are not ready on this shop yet." }, { status: 503 });
        }
        throw new Error(begun.error.message);
      }
      if (begun.data !== "ready") return NextResponse.json({ error: offerPaymentError(String(begun.data ?? "")) }, { status: 400 });
      releaseOffer = offerId;
    }
    const session = await stripe.checkout.sessions.create({
      mode: "payment", line_items,
      customer_email: buyer.email,
      payment_intent_data: { receipt_email: buyer.email },
      success_url: `${base}/account?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?checkout=cancelled`,
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      billing_address_collection: "required",
      shipping_address_collection: { allowed_countries: ["GB"] },
      metadata: {
        product_ids: ids.join(","),
        buyer_id: buyer.id,
        commission_pence: String(commissionPence),
        seller_proceeds_pence: String(salePence - commissionPence + postagePence),
        ...(offerId ? { offer_id: offerId } : {})
      }
    });
    const held = await reserveCheckoutStock(
      session.id,
      new Date((session.expires_at ?? Math.floor(Date.now() / 1000) + 31 * 60) * 1000),
      lines.map((line) => ({ listingId: line.product_id, quantity: line.quantity })),
      offerId || null
    );
    if (!held) {
      await stripe.checkout.sessions.expire(session.id);
      throw new Error("A card is no longer available in that quantity.");
    }
    reservedSession = session.id;
    const orderId = await createPendingOrder({
      sessionId: session.id,
      buyerId: buyer.id,
      email: buyer.email,
      products,
      items: lines,
      commissionPence,
      totalPence: salePence + postagePence,
      schedule
    });
    if (offerId) {
      const bound = await db.rpc("offer_bind_payment", { p_offer: offerId, p_session: session.id, p_order: orderId });
      if (bound.error) throw new Error(bound.error.message);
      if (bound.data !== true) throw new Error("The offer checkout could not be saved.");
      releaseOffer = null;
    }
    reservedSession = null;
    return NextResponse.json({ url: session.url });
  } catch (e) {
    if (reservedSession) await releaseCheckoutStock(reservedSession);
    if (releaseOffer) await supabaseAdmin().rpc("offer_release_payment", { p_offer: releaseOffer });
    const message = e instanceof Error ? e.message : "Unable to start checkout.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
