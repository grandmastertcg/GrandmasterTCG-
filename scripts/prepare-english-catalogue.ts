import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!match || process.env[match[1]]) continue;
  let value = match[2];
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
  process.env[match[1]] = value;
}

async function main() {
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!url.includes("supabase.co") || !key) {
  console.log("supabase-target-refused");
  process.exit(1);
}

const { selectEnglishPhysicalSets, resumeCatalogue, catalogueImportStatus } = await import("../lib/tcgdex-import");
const db = createClient(url, key, { auth: { persistSession: false } });

async function count(table: "catalogue_cards" | "products" | "catalogue_reviews", pending = false) {
  let query = db.from(table).select("id", { count: "exact", head: true });
  if (pending) query = query.eq("status", "pending");
  const result = await query;
  if (result.error) throw new Error(result.error.message);
  return result.count ?? 0;
}

const cards = await count("catalogue_cards");
const products = await count("products");
const reviews = await count("catalogue_reviews", true);
const sync = await db.from("catalogue_sync").select("paused").eq("id", 1).maybeSingle();
if (sync.error) throw new Error(sync.error.message);
if (cards !== 901 || products !== 44 || reviews !== 44 || sync.data?.paused !== true) {
  console.log(`refused cards=${cards} products=${products} reviews=${reviews} paused=${sync.data?.paused === true}`);
  process.exit(1);
}

const selected = await selectEnglishPhysicalSets();
const afterCards = await count("catalogue_cards");
const afterProducts = await count("products");
const afterReviews = await count("catalogue_reviews", true);
const status = await catalogueImportStatus();
const kept = await db.from("catalogue_sets").select("id,synced_at,selected,skipped").eq("provider", "tcgdex").eq("language", "en").in("id", ["sv10", "me02.5"]);
if (kept.error) throw new Error(kept.error.message);
const others = await db.from("catalogue_import_languages").select("code,selected,paused").eq("provider", "tcgdex").neq("code", "en");
if (others.error) throw new Error(others.error.message);
const otherOpen = (others.data ?? []).filter((row) => row.selected || row.paused === false);
console.log(`selected physical=${selected.physical} pocket=${selected.pocket} synced=${selected.synced}`);
console.log(`unchanged cards=${afterCards} products=${afterProducts} reviews=${afterReviews}`);
console.log(`summary sets=${status.summary?.setsTotal} done=${status.summary?.setsDone} remaining=${status.summary?.setsRemaining} printings=${status.summary?.printings} remainingCards=${status.summary?.remainingCards} estimateMinutes=${status.summary?.estimateMinutes} databaseBytes=${status.databaseBytes}`);
console.log(`known-sets ${JSON.stringify((kept.data ?? []).map((row) => ({ id: row.id, synced: Boolean(row.synced_at), selected: row.selected, skipped: row.skipped })))}`);
console.log(`other-languages-open=${otherOpen.length}`);
if (afterCards !== 901 || afterProducts !== 44 || afterReviews !== 44 || otherOpen.length !== 0) {
  console.log("selection-changed-shop-records");
  process.exit(1);
}
if (selected.physical < 200 || selected.pocket < 10 || selected.synced < 2 || (status.summary?.setsRemaining ?? 0) < 100) {
  console.log("selection-unexpected");
  process.exit(1);
}
if (process.argv.includes("--resume")) {
  await resumeCatalogue("en");
  const resumed = await db.from("catalogue_sync").select("paused").eq("id", 1).maybeSingle();
  const english = await db.from("catalogue_import_languages").select("selected,paused").eq("provider", "tcgdex").eq("code", "en").maybeSingle();
  console.log(`resumed globalPaused=${resumed.data?.paused === true} englishSelected=${english.data?.selected === true} englishPaused=${english.data?.paused === true}`);
} else {
  console.log("still-paused");
}
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "The English catalogue could not be prepared.";
  console.log(message.replace(/https?:\/\/\S+/g, "[redacted]"));
  process.exit(1);
});
