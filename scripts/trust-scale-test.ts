import { spawn } from "child_process";

const psql = `${process.env.LOCALAPPDATA}\\gm-postgres\\pgsql\\bin\\psql.exe`;
const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const database = "gmphase12scale";
const buyer = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const seller = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const conversation = "66666666-6666-4666-8666-666666666666";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function run(dbName: string, sql: string, file = false) {
  const args = ["-h", "127.0.0.1", "-p", "5433", "-U", "postgres", "-d", dbName, "-v", "ON_ERROR_STOP=1", "-t", "-A"];
  args.push(file ? "-f" : "-c", sql);
  return new Promise<string>((resolve, reject) => {
    const child = spawn(psql, args, { env: { ...process.env, PGSSLMODE: "disable", PGPASSWORD: "" } });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => { out += String(chunk); });
    child.stderr.on("data", (chunk) => { err += String(chunk); });
    child.on("close", (code) => {
      if (code === 0) resolve(`${out}\n${err}`);
      else reject(new Error(err || out || `psql exited ${code}`));
    });
  });
}

async function main() {
  await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid();`);
  await run("postgres", `drop database if exists ${database};`);
  await run("postgres", `create database ${database};`);
  try {
    await run(database, `${root}/supabase/trust.sql`, true);
    await run(database, `insert into public.conversations (id, buyer_id, seller_id, subject, buyer_name, seller_name) values ('${conversation}', '${buyer}', '${seller}', 'Scale', 'Buyer', 'Seller');`);
    const firstStarted = Date.now();
    await run(database, `insert into public.messages (conversation_id, sender_id, body) select '${conversation}', '${buyer}', 'Hello from the isolated scale test' from generate_series(1, 100000);`);
    const firstInsertMs = Date.now() - firstStarted;
    const firstRead = await run(database, `do $$ declare started timestamptz := clock_timestamp(); total bigint; begin select count(*) into total from public.messages where conversation_id = '${conversation}' and sender_id <> '${seller}'; raise notice 'rows % ms %', total, round(extract(epoch from clock_timestamp() - started) * 1000); end $$;`);
    assert(firstRead.includes("rows 100000"), "The 100,000 message count read the isolated rows.");
    const hundred = await run(database, `select pg_total_relation_size('public.messages') || ' ' || pg_indexes_size('public.messages');`);
    const [hundredTotal, hundredIndexes] = hundred.trim().split(/\s+/).map(Number);
    const secondStarted = Date.now();
    await run(database, `insert into public.messages (conversation_id, sender_id, body) select '${conversation}', '${seller}', 'Another isolated scale message' from generate_series(1, 900000);`);
    const secondInsertMs = Date.now() - secondStarted;
    const secondRead = await run(database, `do $$ declare started timestamptz := clock_timestamp(); total bigint; begin select count(*) into total from public.messages where conversation_id = '${conversation}' and sender_id = '${seller}'; raise notice 'rows % ms %', total, round(extract(epoch from clock_timestamp() - started) * 1000); end $$;`);
    assert(secondRead.includes("rows 900000"), "The million-message table can still count one sender.");
    await run(database, `insert into public.trust_notifications (owner_id, kind, title, body, ref_id) select '${buyer}', 'message', 'New message', 'A scale notification', '${conversation}' from generate_series(1, 10000);`);
    const sizes = await run(database, `select pg_total_relation_size('public.messages') || ' ' || pg_relation_size('public.messages') || ' ' || pg_indexes_size('public.messages') || ' ' || pg_total_relation_size('public.trust_notifications') || ' ' || pg_indexes_size('public.trust_notifications') || ' ' || (select count(*) from public.messages);`);
    const [total, heap, indexes, notes, noteIndexes, count] = sizes.trim().split(/\s+/).map(Number);
    assert(count === 1000000, "The isolated database holds 1,000,000 messages.");
    assert(total > heap && indexes > 0 && notes > 0, "The measured size includes the message indexes and the notification table.");
    console.log(JSON.stringify({
      messagesAt100kTotalBytes: hundredTotal,
      messagesAt100kIndexBytes: hundredIndexes,
      messages: 1000000,
      notifications: 10000,
      messageTotalBytes: total,
      messageHeapBytes: heap,
      messageIndexBytes: indexes,
      notificationTotalBytes: notes,
      notificationIndexBytes: noteIndexes,
      insert100kMs: firstInsertMs,
      insertNext900kMs: secondInsertMs,
      count100k: firstRead.match(/rows 100000 ms (\d+)/)?.[1],
      count900k: secondRead.match(/rows 900000 ms (\d+)/)?.[1]
    }));
    console.log("Trust scale checks passed.");
  } finally {
    await run("postgres", `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid();`);
    await run("postgres", `drop database if exists ${database};`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
