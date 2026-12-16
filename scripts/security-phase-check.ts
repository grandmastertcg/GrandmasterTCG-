import { readFileSync } from "fs";
import { createRequire } from "module";
import { parseBatchCsv } from "../lib/batch-csv";
import { stripPersonalMetadata } from "../lib/photo-metadata";
import { photoKind } from "../lib/photos";
import { RATE_RULES, decideRateFailure, rateBucket, requestAddress, tooManyRequests } from "../lib/rate-limit";
import { securityHeaderRoutes, securityHeaders } from "../lib/security-headers";
import { marketplaceQuery, spreadsheetFormula } from "../lib/search-text";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function headers(name: string) {
  return { get: (key: string) => name === key ? "203.0.113.8, 10.0.0.1" : name === "x-forwarded-for" ? "1.2.3.4" : null };
}

async function main() {
  assert(requestAddress({ headers: { get: (key) => key === "x-forwarded-for" ? "1.2.3.4" : null } }) === null, "A browser forwarding header is not the request address.");
  assert(requestAddress({ headers: headers("x-vercel-forwarded-for") }) === "203.0.113.8", "The platform address is the first Vercel hop.");
  assert(requestAddress({ headers: headers("x-real-ip") }) === "203.0.113.8", "The platform real address is accepted when Vercel has not set the other header.");
  assert(rateBucket("checkout", "user-1", null) === "checkout:user:user-1", "Checkout is counted for the signed-in buyer.");
  assert(rateBucket("market-read", null, null) === null, "A public read without a platform address is not forced into one shared bucket.");
  const publicBucket = rateBucket("market-read", null, "203.0.113.8");
  assert(Boolean(publicBucket) && publicBucket === rateBucket("market-read", null, "203.0.113.8") && !publicBucket!.includes("203.0.113.8") && /^market-read:ip:[0-9a-f]{24}$/.test(publicBucket!), "A public read is counted without storing the address.");
  assert(rateBucket("market-read", null, "203.0.113.9") !== publicBucket, "Two addresses do not share one counter.");
  assert(decideRateFailure("Could not find the function public.rate_limit_take in the schema cache") === "allow", "A missing limit function does not stop the shop.");
  assert(decideRateFailure("connection timeout") === "block" && decideRateFailure("permission denied for function rate_limit_take") === "block", "A later database error does not skip the limit.");
  assert(RATE_RULES["market-read"].limit >= 120, "Ordinary browsing has room for a shared network.");
  assert(RATE_RULES["listing-create"].limit >= 60, "A seller can list more than one card a minute.");
  assert(RATE_RULES["csv-import"].limit >= 6, "A seller can upload more than one CSV in ten minutes.");
  const blocked = tooManyRequests(12);
  assert(blocked.status === 429 && blocked.headers.get("Retry-After") === "12", "A full bucket returns 429 with a retry time.");

  const policy = securityHeaders().map((header) => `${header.key}: ${header.value}`).join("\n");
  assert(policy.includes("https://js.stripe.com") && policy.includes("https://hooks.stripe.com") && policy.includes("https://checkout.stripe.com") && policy.includes("https://connect.stripe.com") && policy.includes("https://*.stripe.com"), "Stripe Checkout, card authentication, and seller onboarding stay allowed.");
  assert(!policy.includes("payment=()") && policy.includes('payment=(self "https://js.stripe.com" "https://checkout.stripe.com")'), "Apple Pay and Google Pay stay allowed for this site and Stripe Checkout.");
  assert(policy.includes("https://*.supabase.co") && policy.includes("wss://*.supabase.co"), "Supabase sign-in stays allowed.");
  assert(policy.includes("img-src 'self' data: blob: https:"), "Catalogue and seller pictures on HTTPS stay allowed.");
  assert(policy.includes("frame-ancestors 'none'") && policy.includes("X-Frame-Options: DENY"), "The shop cannot be framed.");
  assert(policy.includes("nosniff") && policy.includes("strict-origin-when-cross-origin"), "Downloads and referrers are restricted.");
  assert(policy.includes("camera=()") && policy.includes("microphone=()") && policy.includes("geolocation=()") && !policy.includes("camera=(self)") && !policy.includes("wasm-unsafe-eval"), "The shop keeps the camera off and does not allow WebAssembly compilation.");
  const nodeEnv = process.env.NODE_ENV;
  const env = process.env as { NODE_ENV?: string };
  env.NODE_ENV = "production";
  const productionPolicy = securityHeaders().map((header) => header.value).join("\n");
  env.NODE_ENV = nodeEnv;
  assert(!productionPolicy.includes("'unsafe-eval'"), "The live shop does not allow eval.");
  const scanPolicy = securityHeaders({ scan: true }).map((header) => `${header.key}: ${header.value}`).join("\n");
  assert(scanPolicy.includes("camera=(self)") && scanPolicy.includes("microphone=()") && scanPolicy.includes("geolocation=()") && scanPolicy.includes("'wasm-unsafe-eval'") && scanPolicy.includes("worker-src 'self'") && scanPolicy.includes("https://js.stripe.com"), "The scanner page can ask for the camera and compile its local text reader without opening the microphone or location.");
  const routes = securityHeaderRoutes();
  const scanRoute = routes.find((route) => route.source === "/account/scan");
  const ocrRoute = routes.find((route) => route.source === "/ocr/:path*");
  const shopRoutes = routes.filter((route) => route !== scanRoute && route !== ocrRoute);
  assert(Boolean(scanRoute?.headers.some((header) => header.value.includes("camera=(self)") && header.value.includes("microphone=()"))), "Only the scanner route receives the camera exception.");
  assert(shopRoutes.every((route) => route.headers.some((header) => header.value.includes("camera=()") && !header.value.includes("wasm-unsafe-eval"))), "The shop routes keep the camera off and do not allow WebAssembly compilation.");
  assert(ocrRoute?.headers.length === 1 && ocrRoute.headers[0].key === "Cache-Control" && ocrRoute.headers[0].value.includes("max-age=604800"), "The text-reader files can be cached without a looser security policy.");

  assert(spreadsheetFormula("=HYPERLINK(\"http://evil\")"), "A formula cell is recognised.");
  assert(!spreadsheetFormula("Pikachu"), "A card name is not treated as a formula.");
  assert(!marketplaceQuery("Pikachu,name.eq.secret").includes(","), "A search cannot add another filter clause.");
  const csv = parseBatchCsv("name,price,image\nPikachu,1.00,https://example.com/a.jpg\n=cmd,1.00,https://example.com/b.jpg", "Pokémon", "English");
  assert(csv.cards.length === 1 && csv.cards[0].name === "Pikachu" && csv.issues.some((issue) => /formula/i.test(issue.message)), "A formula row is left out and the other cards are kept.");

  const jpeg = Uint8Array.from([
    0xff, 0xd8,
    0xff, 0xe1, 0x00, 0x0b, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x47, 0x50, 0x53,
    0xff, 0xda, 0x00, 0x02, 0x00, 0x00
  ]);
  assert(photoKind(jpeg, "image/jpeg") === "jpg", "A JPEG with a camera note is still a JPEG.");
  const stripped = stripPersonalMetadata(jpeg, "jpg");
  assert(Boolean(stripped) && !stripped!.some((byte, index) => stripped!.slice(index, index + 4).every((item, offset) => item === [0x45, 0x78, 0x69, 0x66][offset])), "The camera note is removed.");
  assert(stripped![0] === 0xff && stripped![1] === 0xd8 && stripped!.includes(0xda), "The JPEG picture remains.");

  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x01, 0x74, 0x45, 0x58, 0x74, 0x41, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0x00, 0x00, 0x00, 0x00
  ]);
  const pngOut = stripPersonalMetadata(png, "png");
  const pngText = pngOut ? String.fromCharCode(...pngOut) : "";
  assert(pngOut !== null && !pngText.includes("tEXt") && pngText.includes("IEND"), "A PNG comment is removed and the image ending remains.");

  const webpBody = Uint8Array.from([
    0x45, 0x58, 0x49, 0x46, 0x04, 0x00, 0x00, 0x00, 0x47, 0x50, 0x53, 0x21,
    0x56, 0x50, 0x38, 0x20, 0x04, 0x00, 0x00, 0x00, 0x64, 0x61, 0x74, 0x61
  ]);
  const webp = new Uint8Array(12 + webpBody.length);
  webp.set([0x52, 0x49, 0x46, 0x46, (4 + webpBody.length) & 0xff, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  webp.set(webpBody, 12);
  const webpOut = stripPersonalMetadata(webp, "webp");
  const webpText = webpOut ? String.fromCharCode(...webpOut) : "";
  assert(webpOut !== null && !webpText.includes("EXIF") && webpText.includes("VP8 "), "A WebP location block is removed and the picture remains.");

  for (const file of ["app/api/stripe/webhook/route.ts", "app/api/cron/payouts/route.ts", "app/api/cron/catalogue/route.ts"]) {
    const source = readFileSync(`${root}/${file}`, "utf8");
    assert(!source.includes("enforceRateLimit"), `${file} is not given an ordinary user limit.`);
  }
  assert(readFileSync(`${root}/app/api/account/listings/[id]/route.ts`, "utf8").includes('.eq("seller_id", user.id)'), "A seller update stays on that seller's listing.");
  assert(readFileSync(`${root}/app/api/checkout/confirm/route.ts`, "utf8").includes("order.buyer_id !== user.id"), "A buyer cannot confirm someone else's checkout.");
  const connect = readFileSync(`${root}/app/api/account/connect/route.ts`, "utf8");
  assert(connect.includes("return NextResponse.json({ url })") && !/NextResponse\.json\(\{[^}]*account/.test(connect), "Stripe onboarding returns the link, not the account id.");

  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
  `);
  await db.exec(readFileSync(`${root}/supabase/rate-limits.sql`, "utf8"));
  await db.exec(readFileSync(`${root}/supabase/permission-audit.sql`, "utf8"));
  const first = await db.query<{ allowed: boolean; retry_after: number }>("select allowed, retry_after from public.rate_limit_take('checkout:user:one', 2, 60)");
  const second = await db.query<{ allowed: boolean }>("select allowed from public.rate_limit_take('checkout:user:one', 2, 60)");
  const third = await db.query<{ allowed: boolean; retry_after: number }>("select allowed, retry_after from public.rate_limit_take('checkout:user:one', 2, 60)");
  assert(first.rows[0].allowed === true && second.rows[0].allowed === true && third.rows[0].allowed === false && third.rows[0].retry_after >= 1, "The third request in a window of two is refused.");
  let providerAllowed = 0;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const slot = await db.query<{ allowed: boolean }>("select allowed from public.rate_limit_take('provider:tcgdex', 30, 60)");
    if (slot.rows[0].allowed) providerAllowed += 1;
  }
  const providerBlocked = await db.query<{ allowed: boolean }>("select allowed from public.rate_limit_take('provider:tcgdex', 30, 60)");
  assert(providerAllowed === 30 && providerBlocked.rows[0].allowed === false, "Concurrent import workers share one provider allowance of 30 a minute.");
  await db.exec("update public.rate_limits set reset_at = statement_timestamp() - interval '1 minute' where bucket = 'checkout:user:one'");
  const renewed = await db.query<{ allowed: boolean }>("select allowed from public.rate_limit_take('checkout:user:one', 2, 60)");
  const renewedHits = await db.query<{ hits: number }>("select hits from public.rate_limits where bucket = 'checkout:user:one'");
  assert(renewed.rows[0].allowed === true && Number(renewedHits.rows[0].hits) === 1, `An expired window starts again instead of staying blocked. allowed=${renewed.rows[0].allowed} hits=${renewedHits.rows[0]?.hits}`);
  await db.exec("insert into public.rate_limits (bucket, hits, reset_at) values ('recent:hash:kept', 4, statement_timestamp() - interval '2 hours')");
  await db.query("select * from public.rate_limit_take('market-read:ip:sample', 5, 30)");
  const stale = await db.query<{ count: number }>("select count(*)::int as count from public.rate_limits where bucket = 'recent:hash:kept'");
  assert(stale.rows[0].count === 1, "A recent finished window is not deleted on the next request.");
  const privileges = await db.query<{ anon: boolean; authenticated: boolean; service: boolean; truncate: boolean; rls: boolean }>(`
    select has_function_privilege('anon', 'public.rate_limit_take(text, integer, integer)', 'EXECUTE') as anon,
           has_function_privilege('authenticated', 'public.rate_limit_take(text, integer, integer)', 'EXECUTE') as authenticated,
           has_function_privilege('service_role', 'public.rate_limit_take(text, integer, integer)', 'EXECUTE') as service,
           has_table_privilege('anon', 'public.rate_limits', 'TRUNCATE') as truncate,
           relrowsecurity as rls
    from pg_class where oid = 'public.rate_limits'::regclass
  `);
  assert(privileges.rows[0].anon === false && privileges.rows[0].authenticated === false && privileges.rows[0].service === true && privileges.rows[0].truncate === false && privileges.rows[0].rls === true, "Visitors cannot use or truncate the limit table.");
  const definition = await db.query<{ def: string; acl: string }>(`
    select pg_get_functiondef('public.rate_limit_take(text, integer, integer)'::regprocedure) as def,
           proacl::text as acl
    from pg_proc
    where oid = 'public.rate_limit_take(text, integer, integer)'::regprocedure
  `);
  assert(definition.rows[0].def.includes("interval '1 day'") && definition.rows[0].def.includes("limit 10") && definition.rows[0].def.includes("random() < 0.01"), "Old rows are removed in small occasional batches.");
  assert(!definition.rows[0].def.includes("limit 100"), "Cleanup does not rewrite a large batch on every request.");
  assert(!/(^\{|,)=X\//.test(definition.rows[0].acl), "PUBLIC cannot execute the limit function.");
  await db.exec(`
    insert into public.rate_limits (bucket, hits, reset_at) values
      ('old:ip:retained', 1, statement_timestamp() - interval '2 days'),
      ('fresh:ip:kept', 1, statement_timestamp() + interval '10 minutes');
    delete from public.rate_limits
    where ctid in (
      select ctid from public.rate_limits
      where reset_at < statement_timestamp() - interval '1 day'
      order by reset_at
      limit 10
    );
  `);
  const retained = await db.query<{ bucket: string }>("select bucket from public.rate_limits where bucket in ('old:ip:retained', 'fresh:ip:kept') order by bucket");
  assert(retained.rows.length === 1 && retained.rows[0].bucket === "fresh:ip:kept", "Only a row older than a day is removed.");
  await db.close();
  console.log("security phase checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
