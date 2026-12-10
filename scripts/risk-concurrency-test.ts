import { spawn } from "child_process";

const psql = `${process.env.LOCALAPPDATA}\\gm-postgres\\pgsql\\bin\\psql.exe`;
const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const database = "gmriskiso";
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

function reserve(sellerId: string, cards: number, tail: number, outstanding: number, limit: number, platform: number, budget: number) {
  const parts = JSON.stringify([{ seller: sellerId, cards, tail, outstanding, limit }]).replace(/'/g, "''");
  return `select public.risk_reserve('${parts}'::jsonb, ${platform}, ${budget})`;
}

async function main() {
  await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`);
  await run("postgres", `drop database if exists ${database}`);
  await run("postgres", `create database ${database}`);
  try {
    await run(database, `
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
        if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
      end $$;
    `);
    await run(database, `${root}/supabase/loss-prevention.sql`, true);
    await run(database, `${root}/supabase/risk-controls.sql`, true);
    assert(await run(database, "select risk_controls_enabled::text from public.shop_settings where id = 1") === "false", "The risk control starts off.");
    assert(await run(database, reserve(seller, 5000, 7290, 0, 5000, 0, 20000)) === "off", "A reservation does nothing while the control is off.");
    assert(await run(database, "select count(*) from public.risk_reservations") === "0", "An off control does not keep a reservation.");

    await run(database, "update public.shop_settings set risk_controls_enabled = true where id = 1");
    const [first, second] = await Promise.all([
      run(database, reserve(seller, 5000, 15000, 0, 50000, 0, 20000)),
      run(database, reserve(other, 5000, 15000, 0, 50000, 0, 20000))
    ]);
    const kept = [first, second].filter((value) => value === "ok").length;
    const refused = [first, second].filter((value) => value === "budget").length;
    assert(kept === 1 && refused === 1, `Simultaneous orders returned ${first} and ${second}.`);
    assert(await run(database, "select coalesce(sum(tail_pence), 0) from public.risk_reservations") === "15000", "Only one of the two orders uses the budget.");

    const winner = first === "ok" ? seller : other;
    assert(await run(database, reserve(winner, 2000, 2000, 4000, 5000, 0, 200000)) === "seller", "A second order cannot pass the seller’s open-card limit.");
    const sellerCards = Number(await run(database, `select coalesce(sum(card_pence), 0) from public.risk_reservations where seller_id = '${winner}'`));
    assert(sellerCards === 5000, "The refused order did not add another reservation.");

    await run(database, `select public.apply_seller_debt('${winner}'::uuid, 'reversal_failed:parcel-1:2600', 'reversal_failed', 2600, null, null, 'test')`);
    await run(database, `${root}/supabase/risk-controls-rollback.sql`, true);
    assert(await run(database, "select risk_controls_enabled::text from public.shop_settings where id = 1") === "false", "Rollback turns the risk control off.");
    assert(await run(database, `select owed_pence from public.seller_recovery where user_id = '${winner}'`) === "2600", "Rollback does not delete seller debt.");
    assert(await run(database, "select to_regclass('public.seller_debt_events')::text") === "seller_debt_events", "Rollback does not drop the debt history.");
    assert(await run(database, "select has_function_privilege('anon', 'public.risk_reserve(jsonb, integer, integer)', 'execute')") === "f", "Buyers cannot call the reservation function.");
    assert(await run(database, "select has_function_privilege('service_role', 'public.risk_reserve(jsonb, integer, integer)', 'execute')") === "t", "The shop service can call the reservation function.");
    console.log("risk concurrency checks passed");
  } finally {
    await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`).catch(() => "");
    await run("postgres", `drop database if exists ${database}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
