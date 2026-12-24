import { spawnSync } from "child_process";
import { readFileSync } from "fs";

const psql = "C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe";
const dbName = "gmclassifyiso";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function sql(database: string, statement: string) {
  const result = spawnSync(psql, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", database, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", statement], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8", PGSSLMODE: "disable" },
    encoding: "utf8"
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "The isolated database command failed.");
  return (result.stdout || "").trim();
}

function sqlFile(database: string, file: string) {
  const result = spawnSync(psql, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", database, "-v", "ON_ERROR_STOP=1", "-f", file], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8", PGSSLMODE: "disable" },
    encoding: "utf8"
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "The isolated migration failed.");
}

function dropDb() {
  sql("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${dbName}' and pid <> pg_backend_pid();`);
  sql("postgres", `drop database if exists ${dbName};`);
}

async function main() {
  dropDb();
  sql("postgres", `create database ${dbName}`);
  sql(dbName, `
    create extension if not exists pgcrypto;
    create table public.orders (
      id uuid primary key default gen_random_uuid(),
      stripe_session_id text unique not null,
      total_pence integer not null,
      status text not null default 'paid'
    );
    create table public.order_items (
      id uuid primary key default gen_random_uuid(),
      order_id uuid not null references public.orders(id) on delete cascade,
      product_name text not null,
      quantity integer not null,
      unit_price_pence integer not null,
      commission_pence integer
    );
    insert into public.orders (stripe_session_id, total_pence, status) values ('cs_historical_iso', 250, 'paid');
    insert into public.order_items (order_id, product_name, quantity, unit_price_pence, commission_pence)
      select id, 'Historical card', 1, 250, 9 from public.orders where stripe_session_id = 'cs_historical_iso';
  `);
  const historical = sql(dbName, "select product_name || ':' || commission_pence::text || ':' || unit_price_pence::text from public.order_items");
  sqlFile(dbName, "supabase/order-seller-classification.sql");
  assert(sql(dbName, "select count(*) from information_schema.columns where table_name = 'order_items' and column_name in ('seller_kind','seller_business')") === "2", "The isolated migration did not add the classification columns.");
  sql(dbName, `
    insert into public.orders (stripe_session_id, total_pence, status) values ('cs_deployed_iso', 200, 'pending');
    insert into public.order_items (order_id, product_name, quantity, unit_price_pence, commission_pence)
      select id, 'Deployed application card', 1, 200, 7 from public.orders where stripe_session_id = 'cs_deployed_iso';
  `);
  assert(sql(dbName, "select seller_kind is null and seller_business is null from public.order_items where product_name = 'Deployed application card'") === "t", "The currently deployed application insert was not compatible with the migration.");
  sql(dbName, `
    insert into public.orders (stripe_session_id, total_pence, status) values ('cs_new_iso', 200, 'pending');
    insert into public.order_items (order_id, product_name, quantity, unit_price_pence, commission_pence, seller_kind, seller_business)
      select id, 'New application card', 1, 200, 7, 'private', false from public.orders where stripe_session_id = 'cs_new_iso';
    update public.order_items set seller_kind = 'business', seller_business = true where product_name = 'New application card' and false;
  `);
  assert(sql(dbName, "select seller_kind from public.order_items where product_name = 'New application card'") === "private", "A new order did not keep its saved classification.");
  assert(sql(dbName, "select product_name || ':' || commission_pence::text || ':' || unit_price_pence::text from public.order_items where product_name = 'Historical card'") === historical, "The historical isolated order changed during migration.");
  sqlFile(dbName, "supabase/order-seller-classification-rollback.sql");
  assert(sql(dbName, "select count(*) from information_schema.columns where table_name = 'order_items' and column_name in ('seller_kind','seller_business')") === "0", "The isolated rollback did not remove the classification columns.");
  assert(sql(dbName, "select product_name || ':' || commission_pence::text || ':' || unit_price_pence::text from public.order_items where product_name = 'Historical card'") === historical, "The historical isolated order changed during rollback.");
  sql(dbName, `
    insert into public.orders (stripe_session_id, total_pence, status) values ('cs_after_rollback', 200, 'pending');
    insert into public.order_items (order_id, product_name, quantity, unit_price_pence, commission_pence)
      select id, 'Rollback application card', 1, 200, 7 from public.orders where stripe_session_id = 'cs_after_rollback';
  `);
  assert(sql(dbName, "select count(*) from public.order_items") === "4", "The isolated rollback blocked a later order insert.");
  dropDb();
  void readFileSync;
  console.log("order-classification-migration-check passed");
}

main().catch((error) => {
  try { dropDb(); } catch { /* isolated database already removed */ }
  console.error(error instanceof Error ? error.message : "The isolated migration check failed.");
  process.exit(1);
});
