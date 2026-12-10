import { spawn } from "child_process";

const psql = `${process.env.LOCALAPPDATA}\\gm-postgres\\pgsql\\bin\\psql.exe`;
const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const database = "gmlossiso";
const port = process.env.GM_PG_PORT || "5432";
const seller = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function run(dbName: string, sql: string, file = false) {
  const args = ["-h", "127.0.0.1", "-p", port, "-U", "postgres", "-d", dbName, "-v", "ON_ERROR_STOP=1", "-t", "-A"];
  args.push(file ? "-f" : "-c", sql);
  return new Promise<string>((resolve, reject) => {
    const child = spawn(psql, args, { env: { ...process.env, PGSSLMODE: "disable", PGPASSWORD: "" } });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => { out += String(chunk); });
    child.stderr.on("data", (chunk) => { err += String(chunk); });
    child.on("close", (code) => {
      if (code !== 0) reject(new Error(err.trim() || out.trim() || `psql exited ${code}`));
      else resolve(out.trim());
    });
  });
}

function debt(userId: string, key: string, kind: string, amount: number) {
  return `select public.apply_seller_debt('${userId}'::uuid, '${key}', '${kind}', ${amount}, null, null, 'test')`;
}

async function main() {
  await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`);
  await run("postgres", `drop database if exists ${database}`);
  await run("postgres", `create database ${database}`);
  await run(database, `
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
    end $$;
  `);
  await run(database, `${root}/supabase/loss-prevention.sql`, true);

  const sameKey = "reversal_failed:parcel-1:2600";
  const [first, second] = await Promise.all([
    run(database, debt(seller, sameKey, "reversal_failed", 2600)),
    run(database, debt(seller, sameKey, "reversal_failed", 2600))
  ]);
  assert([first, second].filter((value) => value === "2600").length === 2, "A repeated reversal returns the same balance.");
  assert(await run(database, `select owed_pence from public.seller_recovery where user_id = '${seller}'`) === "2600", "The same reversal is not added twice.");
  assert(await run(database, `select count(*) from public.seller_debt_events where event_key = '${sameKey}'`) === "1", "One history row is kept for a repeated reversal.");

  await Promise.all([
    run(database, debt(seller, "reversal_failed:parcel-2:500", "reversal_failed", 500)),
    run(database, debt(seller, "payout_deduction:parcel-3:400", "payout_deduction", -400))
  ]);
  const balance = Number(await run(database, `select owed_pence from public.seller_recovery where user_id = '${seller}'`));
  assert(balance === 2700, `Simultaneous reversal and deduction left ${balance}, not 2700.`);

  await run(database, debt(other, "reversal_failed:parcel-9:1000", "reversal_failed", 1000));
  await run(database, debt(other, "payout_deduction:parcel-9:1000", "payout_deduction", -1000));
  assert(await run(database, `select owed_pence from public.seller_recovery where user_id = '${other}'`) === "0", "A repaid seller balance can be zero.");
  const history = Number(await run(database, `select count(*) from public.seller_debt_events where user_id = '${other}'`));
  assert(history === 2, "Settled debt stays in the history.");

  await run(database, `${root}/supabase/loss-prevention-rollback.sql`, true);
  assert(await run(database, "select minimum_order_enabled::text from public.shop_settings where id = 1") === "false", "Rollback turns the minimum off.");
  assert(await run(database, `select count(*) from public.seller_debt_events where user_id = '${other}'`) === "2", "Rollback does not delete settled debt history.");
  assert(await run(database, `select owed_pence from public.seller_recovery where user_id = '${seller}'`) === "2700", "Rollback does not delete an outstanding seller balance.");
  const historyTable = await run(database, "select to_regclass('public.seller_debt_events')::text");
  assert(historyTable.includes("seller_debt_events"), "Rollback does not drop the debt history table.");

  await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`);
  await run("postgres", `drop database if exists ${database}`);
  console.log("seller debt concurrency checks passed");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
