import type { BatchCard } from "@/lib/batch-csv";
import { MAX_CARD_PENCE } from "@/lib/commission";
import { SEALED_TRADING_CLOSED_MESSAGE, sealedPurchaseBlocked } from "@/lib/sealed";
import { sealedPurchaseBlockedIds } from "@/lib/sealed-store";
import { postageSize } from "@/lib/shipping";
import { supabaseAdmin } from "@/lib/supabase";

const LIMIT = 200;

type Owner = { userId: string | null; sellerName: string | null; business: boolean; postageSize?: string | null; legalName?: string; address?: string; contact?: string };

function rowFor(card: BatchCard, owner: Owner) {
  return {
    name: card.name,
    game: card.game,
    set_name: card.set_name,
    card_number: card.card_number,
    sku: card.sku,
    rarity: card.rarity,
    condition: card.condition,
    grader: card.grader,
    grade: card.grade,
    cert_number: card.cert_number,
    price_pence: card.price_pence,
    stock: card.stock,
    image_url: card.image_url,
    back_image_url: card.back_image_url,
    active: true,
    seller_id: owner.userId,
    seller_name: owner.sellerName,
    seller_business: owner.business,
    ...(owner.business ? { business_legal_name: owner.legalName?.trim(), business_address: owner.address?.trim(), business_contact: owner.contact?.trim() } : {}),
    language: card.language,
    postage_size: postageSize(owner.postageSize).id
  };
}

async function insertCards(cards: BatchCard[], owner: Owner) {
  const db = supabaseAdmin();
  let saved = 0;
  let skuMissing = false;
  for (let index = 0; index < cards.length; index += 50) {
    let chunk: Record<string, unknown>[] = cards.slice(index, index + 50).map((card) => rowFor(card, owner));
    let { error } = await db.from("products").insert(chunk);
    if (error && /sku/.test(error.message)) {
      skuMissing = true;
      chunk = chunk.map(({ sku: _sku, ...card }) => card);
      const retrySku = await db.from("products").insert(chunk);
      error = retrySku.error;
    }
    if (error && /postage_size/.test(error.message)) {
      chunk = chunk.map(({ postage_size: _postage, ...card }) => card);
      const retryPostage = await db.from("products").insert(chunk);
      error = retryPostage.error;
    }
    if (error && /business_legal_name|business_address|business_contact/.test(error.message)) {
      return { saved, skuMissing, error: "Business seller details are not enabled in the database yet." };
    }
    if (error && /seller_business|grader|grade|cert_number|back_image_url|seller_id|seller_name|language/.test(error.message)) {
      const plain = chunk.map((card) => ({
        name: card.name,
        game: card.game,
        set_name: card.set_name,
        card_number: card.card_number,
        rarity: card.rarity,
        condition: card.condition,
        price_pence: card.price_pence,
        stock: card.stock,
        image_url: card.image_url,
        active: true,
        seller_id: owner.userId,
        seller_name: owner.sellerName
      }));
      const retry = await db.from("products").insert(plain);
      error = retry.error;
    }
    if (error) return { saved, skuMissing, error: "Some cards could not be saved. Upload the rest of the file again after checking the skipped rows." };
    saved += chunk.length;
  }
  return { saved, skuMissing, error: "" };
}

export async function saveBatchListings(cards: BatchCard[], owner: Owner, options?: { shareSku?: boolean }) {
  const priced = cards.filter((card) => card.price_pence <= MAX_CARD_PENCE);
  if (priced.some((card) => sealedPurchaseBlocked({ condition: card.condition }))) {
    return { saved: 0, updated: 0, error: SEALED_TRADING_CLOSED_MESSAGE };
  }
  if (!priced.length) return { saved: 0, updated: 0, error: cards.length ? "Every card in that file is over £2,500. A single card cannot be listed for more than that." : "No cards in that file could be listed." };
  if (options?.shareSku) {
    if (priced.length > LIMIT) return { saved: 0, updated: 0, error: `A batch can list ${LIMIT} cards. This file has ${priced.length}. Split it and upload the rest.` };
    if (owner.userId && owner.business && ((owner.legalName ?? "").trim().length < 2 || (owner.address ?? "").trim().length < 8 || !(owner.contact ?? "").includes("@"))) {
      return { saved: 0, updated: 0, error: "A business listing needs the legal name, postal address and contact email." };
    }
    const inserted = await insertCards(priced, owner);
    const error = inserted.error || (inserted.skuMissing ? "The cards were listed, but a SKU cannot be saved until that column is added to the database." : "");
    return { saved: inserted.saved, updated: 0, error };
  }
  const chosen = new Map<string, BatchCard>();
  const fresh: BatchCard[] = [];
  for (const card of priced) {
    if (card.sku) chosen.set(card.sku, card);
    else fresh.push(card);
  }
  const unique = [...fresh, ...chosen.values()];
  if (unique.length > LIMIT) return { saved: 0, updated: 0, error: `A batch can list ${LIMIT} cards. This file has ${unique.length}. Split it and upload the rest.` };
  if (owner.userId && owner.business && ((owner.legalName ?? "").trim().length < 2 || (owner.address ?? "").trim().length < 8 || !(owner.contact ?? "").includes("@"))) {
    return { saved: 0, updated: 0, error: "A business listing needs the legal name, postal address and contact email." };
  }

  const db = supabaseAdmin();
  const known = new Map<string, string>();
  const skuList = [...chosen.keys()];
  let skuMissing = false;
  for (let index = 0; index < skuList.length && !skuMissing; index += 100) {
    const chunk = skuList.slice(index, index + 100);
    const lookup = owner.userId
      ? await db.from("products").select("id,sku").eq("seller_id", owner.userId).in("sku", chunk)
      : await db.from("products").select("id,sku").is("seller_id", null).in("sku", chunk);
    if (lookup.error && /sku/.test(lookup.error.message)) {
      skuMissing = true;
      break;
    }
    if (lookup.error) return { saved: 0, updated: 0, error: lookup.error.message };
    for (const row of lookup.data ?? []) {
      if (row.sku) known.set(row.sku, row.id);
    }
  }
  if (known.size) {
    const sealedGate = await sealedPurchaseBlockedIds([...known.values()]);
    if (sealedGate.error) return { saved: 0, updated: 0, error: sealedGate.error };
    if (sealedGate.blocked.size) return { saved: 0, updated: 0, error: SEALED_TRADING_CLOSED_MESSAGE };
  }

  let updated = 0;
  for (const [sku, card] of chosen) {
    const id = known.get(sku);
    if (!id) {
      fresh.push(card);
      continue;
    }
    const { sku: _sku, seller_business: _business, business_legal_name: _name, business_address: _address, business_contact: _contact, ...changes } = rowFor(card, owner);
    const { error } = await db.from("products").update(changes).eq("id", id);
    if (error) return { saved: updated, updated, error: "A card with this SKU could not be updated." };
    updated += 1;
  }

  const inserted = await insertCards(fresh, owner);
  const saved = inserted.saved + updated;
  const error = inserted.error || (inserted.skuMissing || skuMissing ? "The cards were listed, but a SKU cannot be saved until that column is added to the database." : "");
  return { saved, updated, error };
}
