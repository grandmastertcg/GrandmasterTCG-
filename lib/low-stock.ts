import { supabaseAdmin } from "@/lib/supabase";

export const LOW_STOCK_KIND = "low_stock";
export const LOW_STOCK_THRESHOLD = 1;

export function lowStockCopy(name: string, stock: number) {
  if (stock <= 0) return { title: `${name} is out of stock`, body: "This listing has no copies left. Update the quantity in inventory if more copies are available." };
  return { title: `${name} is low in stock`, body: `Only ${stock} ${stock === 1 ? "copy is" : "copies are"} left. Update the quantity in inventory if more copies are available.` };
}

export async function recordLowStockAlert(ownerId: string, listing: { id: string; name: string; stock: number; active?: boolean | null }) {
  if (listing.active === false) return;
  if (!Number.isInteger(listing.stock) || listing.stock > LOW_STOCK_THRESHOLD) return;
  const copy = lowStockCopy(listing.name, listing.stock);
  const db = supabaseAdmin();
  const prefs = await db.from("collection_settings").select("alerts_enabled").eq("owner_id", ownerId).maybeSingle();
  if (!prefs.error && prefs.data && prefs.data.alerts_enabled === false) return;
  const existing = await db.from("trust_notifications").select("id").eq("owner_id", ownerId).eq("kind", LOW_STOCK_KIND).eq("ref_id", listing.id).is("read_at", null).limit(1);
  if (existing.error && /trust_notifications/.test(existing.error.message)) return;
  if ((existing.data ?? []).length > 0) return;
  await db.from("trust_notifications").insert({
    owner_id: ownerId,
    kind: LOW_STOCK_KIND,
    title: copy.title.slice(0, 120),
    body: copy.body.slice(0, 500),
    ref_id: listing.id
  });
}

export async function loadSellerAlerts(ownerId: string) {
  const notes = await supabaseAdmin()
    .from("trust_notifications")
    .select("id,kind,title,body,ref_id,created_at,read_at")
    .eq("owner_id", ownerId)
    .eq("kind", LOW_STOCK_KIND)
    .order("created_at", { ascending: false })
    .limit(40);
  if (notes.error && /trust_notifications/.test(notes.error.message)) return [];
  if (notes.error) throw notes.error;
  return (notes.data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    listingId: row.ref_id,
    createdAt: row.created_at,
    readAt: row.read_at
  }));
}
