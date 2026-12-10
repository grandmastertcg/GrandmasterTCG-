import { HTML_LIMITED_BOTS } from "../lib/crawlers";
import { HTML_LIMITED_BOT_UA_RE_STRING } from "next/dist/shared/lib/router/utils/is-bot";
import { defaultMarketFilters } from "../lib/market-query";
import { PRIVATE_PATHS, publicSitemap, robotsPolicy } from "../lib/indexing";
import { pageAdvanced, planSitemaps, SUPABASE_MAX_ROWS } from "../lib/sitemap-plan";
import {
  gameFromSlug,
  gamePath,
  homeJsonLd,
  isPrivatePath,
  listingDescription,
  listingPath,
  listingCanonicalPath,
  marketIndexDecision,
  productJsonLd,
  publishedCanonical,
  setPath,
  slugify,
  socialMetadata
} from "../lib/seo";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(slugify("Pokémon") === "pokemon", "Pokémon keeps a stable slug.");
assert(slugify("Magic: The Gathering") === "magic-the-gathering", "Magic keeps a readable slug.");
assert(slugify("Yu-Gi-Oh!") === "yu-gi-oh", "Yu-Gi-Oh keeps a readable slug.");
assert(gameFromSlug("pokemon") === "Pokémon", "The Pokémon slug maps back to the game.");
assert(gameFromSlug("not-a-game") === null, "An unknown game slug is not a page.");
assert(gamePath("Pokémon") === "/games/pokemon", "Game URLs stay under /games.");
assert(setPath("Pokémon", "Ascended Heroes") === "/games/pokemon/ascended-heroes", "Set URLs stay under their game.");
assert(listingPath("ce8c74c9-13a9-4f66-9182-1d85896c4764") === "/listing/ce8c74c9-13a9-4f66-9182-1d85896c4764", "A listing URL uses the existing id.");

const home = marketIndexDecision(defaultMarketFilters(), new URLSearchParams());
assert(home.index && home.canonicalPath === "/", "The homepage is indexable and canonical to itself.");
const pageTwo = marketIndexDecision({ ...defaultMarketFilters(), page: 2 }, new URLSearchParams("page=2"));
assert(pageTwo.index && pageTwo.canonicalPath === "/?page=2", "Page two keeps its own canonical URL.");
const filtered = marketIndexDecision({ ...defaultMarketFilters(), q: "Giovanni", condition: "Near Mint (NM)", language: "English" }, new URLSearchParams("q=Giovanni"));
assert(!filtered.index && filtered.follow && filtered.canonicalPath === "/", "Combined filters stay out of the index.");
const gameFilter = marketIndexDecision({ ...defaultMarketFilters(), game: "Pokémon" }, new URLSearchParams("game=Pokémon"));
assert(!gameFilter.index && gameFilter.canonicalPath === "/games/pokemon", "A game filter points at the game page.");
const checkout = marketIndexDecision(defaultMarketFilters(), new URLSearchParams("checkout=success"));
assert(!checkout.index && !checkout.follow && checkout.canonicalPath === "/", "Checkout return URLs stay out of the index.");
const emptyStock = { games: [], graded: 0, sealed: 0, sports: 0 };
assert(publishedCanonical("/browse/graded", emptyStock) === "/", "An empty graded lane is not a canonical page.");
assert(publishedCanonical("/games/pokemon", emptyStock) === "/", "A game with no stock is not a canonical page.");
const stocked = { games: [{ href: "/games/pokemon", count: 44, sets: [{ href: "/games/pokemon/ascended-heroes", count: 27 }] }], graded: 0, sealed: 0, sports: 0 };
assert(publishedCanonical("/games/pokemon", stocked) === "/games/pokemon", "A stocked game stays canonical.");
assert(publishedCanonical("/games/pokemon?page=2", stocked) === "/games/pokemon?page=2", "A real second page keeps its own canonical URL.");
assert(publishedCanonical("/games/pokemon?page=9", stocked) === "/games/pokemon", "A page past the stock points at the game.");
assert(publishedCanonical("/?page=2", emptyStock) === "/", "A second page with no listings points at the homepage.");
assert(publishedCanonical("/?page=2", stocked) === "/?page=2", "A second page with enough listings keeps its own URL.");

assert(isPrivatePath("/account/parcels/1") && isPrivatePath("/admin") && isPrivatePath("/login") && isPrivatePath("/reset-password"), "Private routes stay private.");
assert(!isPrivatePath("/listing/abc") && !isPrivatePath("/games/pokemon") && !isPrivatePath("/card/pikachu"), "Public card paths stay public.");

const robots = robotsPolicy("https://grandmastertcg.co.uk");
const rules = robots.rules as { disallow?: string[] };
assert(!rules.disallow?.length, "robots.txt must not block noindex pages or public cards.");
assert(robots.sitemap === "https://grandmastertcg.co.uk/sitemap.xml", "The sitemap is advertised.");
assert(PRIVATE_PATHS.length === 5, "The private path list still covers account, admin, and sign-in.");
const urls = publicSitemap("https://grandmastertcg.co.uk", ["/card/pikachu", "/account"]);
assert(urls.every((entry) => !entry.url.includes("/account")), "The older sitemap helper still drops private URLs.");

const offer = productJsonLd({
  name: "Team Rocket's Giovanni",
  description: listingDescription({ name: "Team Rocket's Giovanni", game: "Pokémon", set_name: "Destined Rivals", card_number: "174/182", condition: "Near Mint (NM)", seller_name: "Ada" }),
  url: "https://grandmastertcg.co.uk/listing/ce8c74c9-13a9-4f66-9182-1d85896c4764",
  game: "Pokémon",
  offers: [{ pricePence: 99, stock: 1, url: "https://grandmastertcg.co.uk/listing/ce8c74c9-13a9-4f66-9182-1d85896c4764", sellerName: "Ada" }]
});
assert((offer.offers as { priceCurrency: string; price: number; seller: { name: string } }).priceCurrency === "GBP", "Offers use pounds.");
assert((offer.offers as { price: number }).price === 0.99, "The structured price matches a 99p listing.");
assert((offer.offers as { seller: { name: string } }).seller.name === "Ada", "An independent seller is named.");
const unnamed = productJsonLd({
  name: "Unnamed seller card",
  description: "A card.",
  url: "https://grandmastertcg.co.uk/listing/ce8c74c9-13a9-4f66-9182-1d85896c4764",
  game: "Pokémon",
  offers: [{ pricePence: 99, stock: 1, url: "https://grandmastertcg.co.uk/listing/ce8c74c9-13a9-4f66-9182-1d85896c4764", sellerName: "" }]
});
assert(!("seller" in (unnamed.offers as object)), "A missing seller name is not replaced with the shop.");
assert(listingCanonicalPath({ id: "ce8c74c9-13a9-4f66-9182-1d85896c4764", catalogue_slug: "giovanni", catalogue_language: "English", language: "English" }) === "/card/giovanni", "A grouped listing points search at its card.");
assert(listingCanonicalPath({ id: "ce8c74c9-13a9-4f66-9182-1d85896c4764", catalogue_slug: "giovanni", catalogue_language: "Japanese", language: "English" }) === "/listing/ce8c74c9-13a9-4f66-9182-1d85896c4764", "A different catalogue language keeps the listing address.");
assert(!JSON.stringify(offer).includes("aggregateRating"), "Ratings are not invented.");
assert(!JSON.stringify(offer).includes("review"), "Reviews are not invented.");
const social = socialMetadata({ title: "Giovanni", description: "A card", path: "/listing/ce8c74c9-13a9-4f66-9182-1d85896c4764" });
assert(!JSON.stringify(social).includes("0.99"), "Social metadata does not carry a price.");
const graph = JSON.stringify(homeJsonLd());
assert(graph.includes("Organization") && graph.includes("WebSite") && graph.includes("search_term_string"), "The homepage names the shop and its search box.");
assert(graph.includes("GRANDMASTERTCG LTD") && graph.includes("17621175") && graph.includes("EC2A 4NA") && graph.includes("66 Paul Street"), "The homepage names the registered company and office.");
assert(!graph.includes("vatID") && !/GB[0-9]{9}/.test(graph), "No VAT number is added to the business details.");

const defaults = new RegExp(HTML_LIMITED_BOT_UA_RE_STRING, "i");
for (const part of HTML_LIMITED_BOT_UA_RE_STRING.split("|")) assert(HTML_LIMITED_BOTS.source.includes(part), `Crawler pattern kept: ${part}`);
const crawlers = ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Mozilla/5.0 Chrome-Lighthouse", "Mozilla/5.0 (compatible; bingbot/2.0)", "Twitterbot/1.0", "facebookexternalhit/1.1", "Slackbot-LinkExpanding 1.0", "Discordbot/2.0", "WhatsApp/2.23", "LinkedInBot/1.0", "DuckDuckBot/1.1", "Mozilla/5.0 (compatible; Yahoo! Slurp)", "applebot", "Yeti"];
for (const agent of crawlers) {
  if (defaults.test(agent) || agent.includes("Googlebot")) assert(HTML_LIMITED_BOTS.test(agent), `Crawler still recognised: ${agent}`);
}
assert(planSitemaps(10, 44).length === 1, "The current catalogue fits in one sitemap.");
assert(planSitemaps(10, 90000).length === 3, "More than 50,000 URLs split across sitemap files.");
assert(planSitemaps(10, 90000)[0].productTo - planSitemaps(10, 90000)[0].productFrom + 10 <= 45000, "The first sitemap stays within the URL limit.");
assert(pageAdvanced(SUPABASE_MAX_ROWS, 0, 2500) === "continue", "A full page means more rows remain.");
assert(pageAdvanced(500, 0, 2500) === "short", "A short page before the count is a truncated response.");
assert(pageAdvanced(500, 2000, 2500) === "done", "The last short page is complete when it matches the count.");

console.log("seo checks passed");
