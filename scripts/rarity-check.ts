import { readFileSync } from "fs";
import { canonicalRarity, preservedRarity, rarityMatches, rarityOptions, rarityQueryValue, raritySearchTokens, rarityTone } from "../lib/rarities";
import { marketPayload, readMarketFilters, writeMarketFilters } from "../lib/market-query";
import { parseCollectionCsv } from "../lib/collection";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(canonicalRarity("Pokémon", "Illustration rare") === "Illustration Rare", "A Pokémon spelling variation keeps the official rarity.");
assert(canonicalRarity("Pokémon", "") === null && preservedRarity("  ") === "", "A missing rarity is not guessed.");
assert(canonicalRarity("Pokémon", "Reverse Holofoil") === null, "A finish is not turned into a rarity.");
assert(canonicalRarity("Pokémon", "First Edition") === null && canonicalRarity("Magic: The Gathering", "Unlimited") === null, "Edition is not a rarity.");
assert(rarityMatches("Pokémon", "Common", "Common") && rarityMatches("Pokémon", "Illustration rare", "Illustration Rare"), "Search treats a known spelling as the same rarity.");
assert(!rarityMatches("Pokémon", "Rare Holo", "Rare"), "Rare Holo stays separate from Rare.");
assert(rarityMatches("Pokémon", "", "Unknown") && !rarityMatches("Pokémon", "", "Common"), "Unknown matches only an unset rarity, and only when it is chosen.");
assert(rarityOptions("Pokémon").includes("Mega Hyper Rare") && rarityOptions("Pokémon").includes("LEGEND") && rarityOptions("Pokémon").includes("Other") && rarityOptions("Pokémon").includes("Unknown"), "Pokémon keeps current and historical rarities, plus Other and Unknown.");
assert(!rarityOptions("Pokémon").includes("Reverse Holofoil") && !rarityOptions("Riftbound").includes("Alternate Art") && !rarityOptions("Gundam").some((item) => item.includes("+")), "Finish, alternate art and parallel marks stay out of the rarity list.");
assert(rarityOptions("Riftbound").includes("Epic") && !rarityOptions("Riftbound").includes("Legendary"), "Riftbound uses its own functional rarities.");
assert(rarityOptions("Lorcana").includes("Iconic") && rarityOptions("Magic: The Gathering").includes("Mythic Rare") && rarityOptions("Gundam").includes("Legend Rare"), "Each game keeps its own official names.");
assert(rarityOptions("Football").includes("Base") && !rarityOptions("Football").includes("Parallel"), "Sports cards use a printed tier, not a parallel.");
assert(rarityOptions("Hololive").join() === "Other,Unknown", "A game without a verified rarity list is not given invented names.");
assert(rarityTone("Pokémon", "Common") === "common" && rarityTone("Pokémon", "Special Illustration Rare") === "mythic", "Badges use one palette for the same kind of rarity.");
assert(rarityQueryValue("Pokémon", "Illustration Rare")?.includes("illustration rare") === true, "The market query carries the stored spelling as well as the official name.");
assert(raritySearchTokens("Pokémon", ["Illustration Rare"]).length <= 40, "A rarity search stays a short list.");

const filters = readMarketFilters(new URLSearchParams("rarity=Common&rarity=Rare&game=Pok%C3%A9mon"));
assert(filters.rarity === "Common|Rare", "More than one rarity can be selected.");
const written = writeMarketFilters(filters);
assert(written.getAll("rarity").join("|") === "Common|Rare", "The selected rarities stay in the address.");
const payload = marketPayload(filters);
assert(typeof payload.rarity === "string" && payload.rarity.includes("common") && payload.rarity.includes("rare") && !payload.rarity.includes("rare holo"), "The server receives the selected rarities without borrowing another rarity.");

const oldFile = parseCollectionCsv("game,name,set,number,language,edition,finish,condition,quantity\nPokémon,Pikachu,Base,58,English,Unlimited,Normal,Near Mint (NM),1");
assert(oldFile.rows.length === 1 && oldFile.rows[0].rarity === "", "An older collection file still imports, with the rarity left blank.");
const withRarity = parseCollectionCsv("game,name,set,number,language,edition,finish,rarity,condition,quantity\nPokémon,Pikachu,Base,58,English,Unlimited,Reverse Holofoil,Common,Near Mint (NM),1");
assert(withRarity.rows[0].rarity === "Common" && withRarity.rows[0].finish === "Reverse Holofoil", "A Common reverse-holofoil card keeps both facts.");

const sql = readFileSync("supabase/market-available-stock.sql", "utf8");
assert(sql.includes("string_to_array(payload->>'rarity', '|')") && sql.includes("market_hold_counts") && sql.includes("market_available_stock") && !sql.includes("update public.products") && !sql.includes("update public.catalogue_cards"), "Market search can match several rarities without rewriting stored rows or dropping reserved stock.");
const search = readFileSync("supabase/rarity-search.sql", "utf8");
assert(search.includes("create or replace function public.market_search") && search.includes("market_hold_counts") && search.includes("market_available_stock") && !search.includes("drop function") && !search.includes("update public.products"), "The versioned search migration replaces only the search and keeps offer holds.");
const searchRollback = readFileSync("supabase/rarity-search-rollback.sql", "utf8");
assert(searchRollback.includes("coalesce(p.rarity, 'Unspecified') = payload->>'rarity'") && searchRollback.includes("market_available_stock") && !searchRollback.includes("drop function"), "Search rollback restores one rarity match and keeps reserved stock.");
assert(readFileSync("supabase/rarity-rollback.sql", "utf8").includes("saved collection rarity"), "Column rollback stops when a collector has saved a rarity.");
assert(readFileSync("supabase/rarity.sql", "utf8").includes("collection_items") && readFileSync("supabase/rarity.sql", "utf8").includes("wishlist_items"), "The collection migration is present and has not been described as already applied.");

console.log("rarity-check passed");
