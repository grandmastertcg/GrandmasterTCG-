import { readFileSync } from "fs";
import { createRequire } from "module";
import { normaliseLanguage, providerLanguage } from "../lib/language-normalise";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new (options?: { extensions?: Record<string, unknown> }) => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const migration = readFileSync(`${root}/supabase/catalogue-language.sql`, "utf8");
const rollback = readFileSync(`${root}/supabase/catalogue-language-rollback.sql`, "utf8");

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const schema = `
create table public.catalogue_cards (
  id uuid primary key,
  game text not null,
  name text not null,
  set_name text not null,
  set_code text not null default '',
  card_number text not null,
  finish text not null default '',
  edition text not null default '',
  product_type text not null,
  slug text not null unique,
  identity_key text not null unique,
  source text,
  source_id text,
  edited_at timestamptz,
  created_at timestamptz not null default transaction_timestamp()
);
create table public.catalogue_requests (
  id uuid primary key,
  user_id uuid not null,
  game text not null,
  name text not null,
  set_name text not null,
  status text not null default 'pending'
);
create table public.products (
  id uuid primary key,
  name text not null,
  game text not null,
  price_pence integer not null,
  stock integer not null,
  image_url text,
  back_image_url text,
  active boolean not null default true,
  language text,
  catalogue_id uuid references public.catalogue_cards(id) on delete set null,
  created_at timestamptz not null default transaction_timestamp()
);
create table public.catalogue_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  catalogue_id uuid references public.catalogue_cards(id) on delete set null,
  reason text not null,
  status text not null default 'pending',
  created_at timestamptz not null default transaction_timestamp()
);
create unique index catalogue_reviews_one_pending on public.catalogue_reviews (product_id) where status = 'pending';
create table public.orders (
  id uuid primary key,
  stripe_session_id text unique not null,
  total_pence integer not null,
  status text not null
);
create table public.order_items (
  id uuid primary key,
  order_id uuid not null references public.orders(id),
  product_id uuid references public.products(id),
  quantity integer not null,
  unit_price_pence integer not null
);
create table public.shipments (
  id uuid primary key,
  order_id uuid references public.orders(id)
);
alter table public.catalogue_cards enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
`;

const card = {
  game: "Pokémon",
  set_name: "Base",
  set_code: "base1",
  card_number: "58",
  finish: "",
  edition: "",
  product_type: "single"
};

function fold(value: string | null) {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function nextKey(name: string, language: string | null) {
  return [fold(card.game), fold(name), fold(card.set_name), fold(card.set_code), fold(card.card_number), "", "", card.product_type, fold(language)].join("|");
}

async function database() {
  const { pgcrypto } = require("C:/Users/james/AppData/Local/Temp/gm-pglite/node_modules/@electric-sql/pglite/dist/contrib/pgcrypto.cjs") as { pgcrypto: unknown };
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec("create extension if not exists pgcrypto; create schema if not exists public;");
  await db.exec(schema);
  return db;
}

async function seedShop(db: Awaited<ReturnType<typeof database>>) {
  await db.exec(`
    insert into public.catalogue_cards
      (id, game, name, set_name, set_code, card_number, finish, edition, product_type, slug, identity_key, source, source_id)
    values
      ('10000000-0000-4000-8000-000000000001', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', '', '', 'single', 'pikachu-en', 'old-en', 'tcgdex', 'tcgdex:en:base1-58:normal'),
      ('10000000-0000-4000-8000-000000000002', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', '', '', 'single', 'pikachu-ja', 'old-ja', 'tcgdex', 'tcgdex:ja:base1-58:normal'),
      ('10000000-0000-4000-8000-000000000003', 'Pokémon', 'Typed card', 'Base', 'base1', '4', '', '', 'single', 'typed-card', 'old-manual', null, null);
    insert into public.products
      (id, name, game, price_pence, stock, image_url, back_image_url, active, language, catalogue_id)
    values
      ('20000000-0000-4000-8000-000000000001', 'Pikachu', 'Pokémon', 250, 3, 'https://photos.example/front.jpg', 'https://photos.example/back.jpg', true, 'EN', '10000000-0000-4000-8000-000000000001'),
      ('20000000-0000-4000-8000-000000000002', 'Pikachu', 'Pokémon', 900, 1, 'https://photos.example/ja.jpg', null, true, 'JA', '10000000-0000-4000-8000-000000000001'),
      ('20000000-0000-4000-8000-000000000003', 'Pikachu', 'Pokémon', 100, 2, 'https://photos.example/blank.jpg', null, true, null, '10000000-0000-4000-8000-000000000003'),
      ('20000000-0000-4000-8000-000000000004', 'Other', 'Pokémon', 50, 1, 'https://photos.example/other.jpg', null, true, 'French', null);
    insert into public.orders (id, stripe_session_id, total_pence, status)
    values ('30000000-0000-4000-8000-000000000001', 'cs_test', 900, 'paid');
    insert into public.order_items (id, order_id, product_id, quantity, unit_price_pence)
    values ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 1, 900);
    insert into public.catalogue_reviews (product_id, catalogue_id, reason, status)
    values ('20000000-0000-4000-8000-000000000004', null, 'A seller asked about postage.', 'pending');
  `);
}

async function main() {
  const aliases = ["EN", " ENG ", "JA", "JP", "KO", "FR", "DE", "ES", "zh-cn", "zh-tw", "Chinese", "zh", "", "   ", null];
  const rules = await database();
  const functionSql = migration.slice(migration.indexOf("create or replace function pg_temp.catalogue_language"), migration.indexOf("create or replace function pg_temp.catalogue_provider_language"));
  const providerSql = migration.slice(migration.indexOf("create or replace function pg_temp.catalogue_provider_language"), migration.indexOf("create or replace function pg_temp.catalogue_next_key"));
  await rules.exec(`begin; ${functionSql} ${providerSql}`);
  for (const value of aliases) {
    const sqlValue = value == null ? "null" : `'${value.replace(/'/g, "''")}'`;
    const result = await rules.query<{ catalogue_language: string | null }>(`select pg_temp.catalogue_language(${sqlValue}) as catalogue_language`);
    assert(result.rows[0].catalogue_language === normaliseLanguage(value), `SQL and TypeScript disagree on ${JSON.stringify(value)}`);
  }
  const providers: Array<[string | null, string | null, string | null]> = [
    ["tcgdex", "tcgdex:en:card:normal", "English"],
    ["tcgdex", "tcgdex:ja:card:normal", "Japanese"],
    ["tcgdex", "tcgdex:zh-cn:card:normal", "Simplified Chinese"],
    ["tcgdex", "tcgdex:zh-tw:card:normal", "Traditional Chinese"],
    ["tcgdex", "tcgdex:zh:card:normal", null],
    [null, null, null]
  ];
  for (const [source, sourceId, expected] of providers) {
    const sourceSql = source == null ? "null" : `'${source}'`;
    const idSql = sourceId == null ? "null" : `'${sourceId}'`;
    const result = await rules.query<{ catalogue_provider_language: string | null }>(`select pg_temp.catalogue_provider_language(${sourceSql}, ${idSql}) as catalogue_provider_language`);
    assert(result.rows[0].catalogue_provider_language === providerLanguage(source, sourceId), `Provider rules disagree on ${sourceId}`);
    assert(result.rows[0].catalogue_provider_language === expected, `Unexpected provider result for ${sourceId}`);
  }
  await rules.close();

  const shop = await database();
  await seedShop(shop);
  const before = await shop.query<{ price_pence: number; stock: number; image_url: string; slug: string }>(`
    select products.price_pence, products.stock, products.image_url, catalogue_cards.slug
    from public.products
    join public.catalogue_cards on catalogue_cards.id = products.catalogue_id
    where products.id = '20000000-0000-4000-8000-000000000002'
  `);
  await shop.exec(migration);
  const cards = await shop.query<{ slug: string; language: string | null; identity_key: string; source_id: string | null }>("select slug, language, identity_key, source_id from public.catalogue_cards order by slug");
  const english = cards.rows.find((row) => row.slug === "pikachu-en");
  const japanese = cards.rows.find((row) => row.slug === "pikachu-ja");
  const manual = cards.rows.find((row) => row.slug === "typed-card");
  assert(english?.language === "English" && english.identity_key === nextKey("Pikachu", "English"), "The English provider card kept its own identity.");
  assert(japanese?.language === "Japanese" && japanese.identity_key === nextKey("Pikachu", "Japanese"), "The Japanese provider card kept its own identity.");
  assert(english?.identity_key !== japanese?.identity_key, "English and Japanese cards with the same number stay apart.");
  assert(manual?.language == null, "A manually entered card was not labelled English.");
  assert(cards.rows.every((row) => ["pikachu-en", "pikachu-ja", "typed-card"].includes(row.slug)), "Existing slugs stayed in place.");
  const listing = await shop.query<{ catalogue_id: string | null; price_pence: number; stock: number; image_url: string }>("select catalogue_id, price_pence, stock, image_url from public.products where id = '20000000-0000-4000-8000-000000000002'");
  assert(listing.rows[0].catalogue_id == null, "The Japanese listing was removed from the English card.");
  assert(listing.rows[0].price_pence === before.rows[0].price_pence && listing.rows[0].stock === before.rows[0].stock && listing.rows[0].image_url === before.rows[0].image_url, "Price, stock, and the photograph stayed on the detached listing.");
  const englishListing = await shop.query<{ catalogue_id: string | null }>("select catalogue_id from public.products where id = '20000000-0000-4000-8000-000000000001'");
  assert(englishListing.rows[0].catalogue_id === "10000000-0000-4000-8000-000000000001", "EN stays on the English card.");
  const order = await shop.query<{ product_id: string; unit_price_pence: number }>("select product_id, unit_price_pence from public.order_items");
  assert(order.rows[0].product_id === "20000000-0000-4000-8000-000000000002" && order.rows[0].unit_price_pence === 900, "The historical order still points at the same listing.");
  const reviews = await shop.query<{ reason: string }>("select reason from public.catalogue_reviews order by reason");
  assert(reviews.rows.filter((row) => row.reason.includes("listing was kept")).length === 1, "The clash has one review.");
  assert(reviews.rows.some((row) => row.reason === "A seller asked about postage."), "The unrelated review stayed.");
  const savedKey = await shop.query<{ identity_key_before: string }>("select identity_key_before from public.catalogue_cards where slug = 'pikachu-en'");
  await shop.exec(migration);
  const second = await shop.query<{ identity_key_before: string }>("select identity_key_before from public.catalogue_cards where slug = 'pikachu-en'");
  const secondReviews = await shop.query<{ count: string }>("select count(*)::text as count from public.catalogue_reviews where reason like 'The listing language%'");
  assert(second.rows[0].identity_key_before === savedKey.rows[0].identity_key_before, "A second run kept the original identity key.");
  assert(secondReviews.rows[0].count === "1", "A second run did not duplicate the review.");

  await shop.exec(`
    insert into public.catalogue_cards
      (id, game, name, set_name, set_code, card_number, finish, edition, product_type, slug, identity_key, created_at)
    values
      ('10000000-0000-4000-8000-000000000099', 'Pokémon', 'New card', 'Base', 'base1', '99', '', '', 'single', 'new-card', 'new-card-key', transaction_timestamp() + interval '1 second');
    insert into public.products (id, name, game, price_pence, stock, image_url, active)
    values ('20000000-0000-4000-8000-000000000099', 'New listing', 'Pokémon', 125, 4, 'https://photos.example/new.jpg', true);
  `);
  let rollbackRefused = false;
  try {
    await shop.exec(rollback);
  } catch (error) {
    rollbackRefused = error instanceof Error && error.message.includes("no longer safe");
    await shop.exec("rollback");
  }
  assert(rollbackRefused, "Rollback stops after a new catalogue card exists.");
  const stillThere = await shop.query<{ rows: string }>("select count(*)::text as rows from public.products where id = '20000000-0000-4000-8000-000000000099'");
  const languageColumn = await shop.query<{ rows: string }>("select count(*)::text as rows from information_schema.columns where table_name = 'catalogue_cards' and column_name = 'language'");
  assert(stillThere.rows[0].rows === "1" && languageColumn.rows[0].rows === "1", "A refused rollback did not delete the new listing or the migration.");
  await shop.close();

  const clash = await database();
  await clash.exec(`
    insert into public.catalogue_cards
      (id, game, name, set_name, set_code, card_number, finish, edition, product_type, slug, identity_key)
    values
      ('10000000-0000-4000-8000-000000000011', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', '', '', 'single', 'one', 'identity-one'),
      ('10000000-0000-4000-8000-000000000012', 'Pokémon', 'pikachu', 'Base', 'base1', '58', '', '', 'single', 'two', 'identity-two');
  `);
  let duplicateRefused = false;
  try {
    await clash.exec(migration);
  } catch (error) {
    duplicateRefused = error instanceof Error && error.message.includes("duplicate identities");
    await clash.exec("rollback");
  }
  assert(duplicateRefused, "Duplicate identities abort the migration.");
  const rolledBack = await clash.query<{ rows: string }>("select count(*)::text as rows from information_schema.columns where table_name = 'catalogue_cards' and column_name = 'language'");
  assert(rolledBack.rows[0].rows === "0", "A failed migration left no language column.");
  await clash.close();

  const swap = await database();
  const englishKey = nextKey("Pikachu", "English");
  await swap.exec(`
    insert into public.catalogue_cards
      (id, game, name, set_name, set_code, card_number, finish, edition, product_type, slug, identity_key, source, source_id)
    values
      ('10000000-0000-4000-8000-000000000021', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', '', '', 'single', 'swap-en', 'old-swap-en', 'tcgdex', 'tcgdex:en:base1-58:normal'),
      ('10000000-0000-4000-8000-000000000022', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', 'Holofoil', '', 'single', 'swap-ja', '${englishKey}', 'tcgdex', 'tcgdex:ja:base1-58:holo');
  `);
  await swap.exec(migration);
  const swapped = await swap.query<{ slug: string; identity_key: string }>("select slug, identity_key from public.catalogue_cards order by slug");
  assert(swapped.rows.find((row) => row.slug === "swap-en")?.identity_key === englishKey, "The English card reached its key while the other card still held it.");
  const japaneseHolo = [fold(card.game), fold("Pikachu"), fold(card.set_name), fold(card.set_code), fold(card.card_number), fold("Holofoil"), "", card.product_type, fold("Japanese")].join("|");
  assert(swapped.rows.find((row) => row.slug === "swap-ja")?.identity_key === japaneseHolo, "The Japanese holo card moved off the temporary key.");
  await swap.close();

  const clean = await database();
  await seedShop(clean);
  await clean.exec(migration);
  await clean.exec(`delete from public.catalogue_cards where created_at > (select min(language_migrated_at) from public.catalogue_cards)`);
  await clean.exec(rollback);
  const restored = await clean.query<{ catalogue_id: string | null; price_pence: number }>("select catalogue_id, price_pence from public.products where id = '20000000-0000-4000-8000-000000000002'");
  const gone = await clean.query<{ rows: string }>("select count(*)::text as rows from information_schema.columns where table_name = 'catalogue_cards' and column_name = 'language'");
  const orderAfter = await clean.query<{ rows: string }>("select count(*)::text as rows from public.order_items");
  const unrelated = await clean.query<{ rows: string }>("select count(*)::text as rows from public.catalogue_reviews where reason = 'A seller asked about postage.'");
  const listings = await clean.query<{ rows: string }>("select count(*)::text as rows from public.products");
  assert(restored.rows[0].catalogue_id === "10000000-0000-4000-8000-000000000001" && restored.rows[0].price_pence === 900, "Rollback restored the link and kept the price.");
  assert(gone.rows[0].rows === "0", "Rollback removed the language column only after the safety check passed.");
  assert(orderAfter.rows[0].rows === "1" && unrelated.rows[0].rows === "1" && listings.rows[0].rows === "4", "Rollback kept orders, the unrelated review, and every listing.");
  const guardGone = await clean.query<{ rows: string }>("select count(*)::text as rows from pg_proc where proname = 'catalogue_identity_guard'");
  assert(guardGone.rows[0].rows === "0", "Rollback removed the identity guard.");
  await clean.close();

  const scripts = await database();
  await scripts.exec(`
    insert into public.catalogue_cards
      (id, game, name, set_name, set_code, card_number, finish, edition, product_type, slug, identity_key, source, source_id)
    values
      ('10000000-0000-4000-8000-000000000031', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', '', '', 'single', 'ko', 'old-ko', 'tcgdex', 'tcgdex:ko:base1-58:normal'),
      ('10000000-0000-4000-8000-000000000032', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', '', '', 'single', 'zh-cn', 'old-zh-cn', 'tcgdex', 'tcgdex:zh-cn:base1-58:normal'),
      ('10000000-0000-4000-8000-000000000033', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', '', '', 'single', 'zh-tw', 'old-zh-tw', 'tcgdex', 'tcgdex:zh-tw:base1-58:normal'),
      ('10000000-0000-4000-8000-000000000034', 'Pokémon', 'Pikachu', 'Base', 'base1', '58', '', '', 'single', 'zh', 'old-zh', 'tcgdex', 'tcgdex:zh:base1-58:normal');
    insert into public.products (id, name, game, price_pence, stock, image_url, active, language, catalogue_id)
    values
      ('20000000-0000-4000-8000-000000000031', 'Pikachu', 'Pokémon', 400, 2, 'https://photos.example/ko.jpg', true, 'Korean', '10000000-0000-4000-8000-000000000031'),
      ('20000000-0000-4000-8000-000000000032', 'Pikachu', 'Pokémon', 410, 2, 'https://photos.example/chinese.jpg', true, 'Chinese', '10000000-0000-4000-8000-000000000031');
  `);
  await scripts.exec(migration);
  const scriptCards = await scripts.query<{ slug: string; language: string | null; identity_key: string }>("select slug, language, identity_key from public.catalogue_cards order by slug");
  const korean = scriptCards.rows.find((row) => row.slug === "ko");
  const simplified = scriptCards.rows.find((row) => row.slug === "zh-cn");
  const traditional = scriptCards.rows.find((row) => row.slug === "zh-tw");
  const unspecified = scriptCards.rows.find((row) => row.slug === "zh");
  assert(korean?.language === "Korean" && simplified?.language === "Simplified Chinese" && traditional?.language === "Traditional Chinese", "Korean and both Chinese scripts stay distinct.");
  assert(unspecified?.language == null, "A zh provider id stays unknown.");
  assert(new Set([korean?.identity_key, simplified?.identity_key, traditional?.identity_key, unspecified?.identity_key]).size === 4, "Those four cards do not share an identity.");
  const chineseListing = await scripts.query<{ catalogue_id: string | null; price_pence: number }>("select catalogue_id, price_pence from public.products where id = '20000000-0000-4000-8000-000000000032'");
  assert(chineseListing.rows[0].catalogue_id === "10000000-0000-4000-8000-000000000031" && chineseListing.rows[0].price_pence === 410, "Unspecified Chinese stays on the card and keeps its price.");
  await scripts.exec(`
    create role service_role bypassrls;
    grant insert, update on public.catalogue_cards to service_role;
    grant execute on function public.catalogue_fold(text) to service_role;
    grant execute on function public.catalogue_language(text) to service_role;
    grant execute on function public.catalogue_identity_key(text, text, text, text, text, text, text, text, text) to service_role;
    grant execute on function public.catalogue_identity_guard() to service_role;
  `);
  let staleRejected = false;
  try {
    await scripts.exec("set role service_role; insert into public.catalogue_cards (id, game, name, set_name, set_code, card_number, finish, edition, product_type, slug, identity_key) values ('10000000-0000-4000-8000-000000000035', 'Pokémon', 'Pikachu', 'Base', 'base1', '59', '', '', 'single', 'stale', 'old|key|without|language');");
  } catch (error) {
    staleRejected = error instanceof Error && error.message.includes("paused until they include the catalogue language");
    await scripts.exec("rollback");
  }
  assert(staleRejected, "A service-role write with an old identity key is rejected.");
  const freshKey = [fold(card.game), fold("Raichu"), fold(card.set_name), fold(card.set_code), fold("26"), "", "", card.product_type, fold("Korean")].join("|");
  await scripts.exec(`set role service_role; insert into public.catalogue_cards (id, game, name, set_name, set_code, card_number, finish, edition, product_type, slug, identity_key, language) values ('10000000-0000-4000-8000-000000000036', 'Pokémon', 'Raichu', 'Base', 'base1', '26', '', '', 'single', 'fresh-ko', '${freshKey}', 'Korean'); reset role;`);
  const fresh = await scripts.query<{ rows: string }>("select count(*)::text as rows from public.catalogue_cards where slug = 'fresh-ko'");
  assert(fresh.rows[0].rows === "1", "A service-role write with the language identity is accepted.");
  await scripts.close();

  console.log("catalogue language database checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
