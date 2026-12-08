import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire("C:/Users/james/AppData/Local/Temp/gm-pglite/package.json");
const { PGlite } = require("@electric-sql/pglite") as { PGlite: new () => {
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<{ rows: T[] }>;
  close: () => Promise<void>;
} };

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const sql = readFileSync(`${root}/supabase/catalogue-more-languages.sql`, "utf8");

const database = new PGlite();
await database.exec(`
  create or replace function public.catalogue_fold(value text)
  returns text language sql immutable as $$
    select regexp_replace(lower(trim(coalesce(value, ''))), '\\s+', ' ', 'g');
  $$;
`);
await database.exec(sql);
const expected: Array<["catalogue" | "market", string, string | null]> = [
  ["catalogue", "Indonesian", "Indonesian"],
  ["catalogue", "Thai", "Thai"],
  ["catalogue", "Brazilian Portuguese", "Portuguese"],
  ["catalogue", "Chinese", null],
  ["catalogue", "zh", null],
  ["catalogue", "zh-cn", "Simplified Chinese"],
  ["catalogue", "zh-tw", "Traditional Chinese"],
  ["market", "id", "Indonesian"],
  ["market", "th", "Thai"],
  ["market", "portuguese (brazil)", "Portuguese"],
  ["market", "Chinese", null]
];
for (const [kind, value, label] of expected) {
  const result = await database.query<{ label: string | null }>(`select public.${kind}_language('${value.replace(/'/g, "''")}') as label`);
  assert(result.rows[0].label === label, `${kind} ${value} should be ${label ?? "unknown"}`);
}
await database.close();
console.log("catalogue-more-languages-db-test passed");
