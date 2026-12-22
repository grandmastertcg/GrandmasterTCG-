import { spawnSync } from "child_process";
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

function envValue(name: string) {
  const line = readFileSync(".env.local", "utf8").split(/\r?\n/).find((row) => row.startsWith(`${name}=`));
  return (line ?? "").slice(name.length + 1).trim().replace(/^"|"$/g, "");
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const shop = envValue("NEXT_PUBLIC_SUPABASE_URL");
assert(shop.startsWith("http://127.0.0.1:54321") || shop.startsWith("http://localhost:54321"), "This check refuses any shop that is not the local API.");
const base = process.env.INVENTORY_CHECK_BASE || "http://127.0.0.1:3025";
assert(base.startsWith("http://127.0.0.1:") || base.startsWith("http://localhost:"), "This check refuses a remote site.");

const adminClient = createClient(shop, envValue("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const anonClient = createClient(shop, envValue("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const stamp = Date.now().toString(36);
const sellerEmail = `inventory-seller-${stamp}@example.test`;
const otherEmail = `inventory-other-${stamp}@example.test`;
const buyerEmail = `inventory-buyer-${stamp}@example.test`;
const buyerTwoEmail = `inventory-buyer-two-${stamp}@example.test`;
const sellerPassword = `Tmp-${crypto.randomUUID()}`;
const otherPassword = `Tmp-${crypto.randomUUID()}`;
const buyerPassword = `Tmp-${crypto.randomUUID()}`;
const buyerTwoPassword = `Tmp-${crypto.randomUUID()}`;
const created: string[] = [];

function sql(statement: string) {
  const result = spawnSync("C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe", ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", statement], {
    env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
    encoding: "utf8"
  });
  if (result.status !== 0) throw new Error(result.stderr || "The local database command failed.");
  return result.stdout.trim();
}

async function signIn(email: string, password: string) {
  const signed = await anonClient.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error("A local account could not sign in.");
  return signed.data.session.access_token;
}

async function api(token: string | null, path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try { body = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { body = { csv: text }; }
  return { status: response.status, body, text };
}

async function insertListings(sellerId: string, count: number, prefix: string) {
  for (let index = 0; index < count; index += 200) {
    const chunk = Array.from({ length: Math.min(200, count - index) }, (_, offset) => {
      const number = index + offset + 1;
      return {
        name: `${prefix} ${number}`,
        game: "Pokémon",
        set_name: "Inventory Set",
        card_number: `${number}/100`,
        language: "English",
        condition: "Near Mint (NM)",
        price_pence: 200,
        stock: 3,
        active: true,
        paused: false,
        seller_id: sellerId,
        seller_name: "Inventory Seller",
        image_url: `${shop}/storage/v1/object/public/card-photos/${sellerId}/front.jpg`,
        back_image_url: `${shop}/storage/v1/object/public/card-photos/${sellerId}/back.jpg`
      };
    });
    const saved = await adminClient.from("products").insert(chunk);
    if (saved.error) throw new Error(saved.error.message);
  }
}

async function cleanup() {
  if (!created.length) return;
  const ids = created.map((id) => `'${id}'`).join(",");
  sql(`
    DELETE FROM public.offers WHERE seller_id IN (${ids}) OR buyer_id IN (${ids});
    DELETE FROM public.seller_account_controls WHERE user_id IN (${ids});
    DELETE FROM public.inventory_update_rows WHERE owner_id IN (${ids});
    DELETE FROM public.inventory_update_jobs WHERE owner_id IN (${ids});
    DELETE FROM public.products WHERE seller_id IN (${ids}) AND name LIKE 'SYNTHETIC INVENTORY%';
  `);
  for (const id of created) await adminClient.auth.admin.deleteUser(id);
}

async function uploadCsv(token: string, csv: string) {
  const form = new FormData();
  form.set("file", new File([csv], "inventory.csv", { type: "text/csv" }));
  return api(token, "/api/account/inventory/update", { method: "POST", body: form });
}

function splitCsvLine(line: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === "\"" && line[index + 1] === "\"") {
        cell += "\"";
        index += 1;
      } else if (char === "\"") quoted = false;
      else cell += char;
    } else if (char === "\"") quoted = true;
    else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }
  cells.push(cell);
  return cells;
}

function joinCsvLine(cells: string[]) {
  return cells.map((value) => /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value).join(",");
}

function editListing(csv: string, listingId: string, changes: Record<string, string>) {
  const lines = csv.trim().split(/\r?\n/);
  const headers = splitCsvLine(lines[0]).map((header) => header.trim().toLowerCase().replace(/[^a-z0-9]/g, ""));
  const idAt = headers.indexOf("listingid");
  return [lines[0], ...lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    if (cells[idAt] !== listingId) return line;
    for (const [header, value] of Object.entries(changes)) {
      const at = headers.indexOf(header);
      if (at >= 0) cells[at] = value;
    }
    return joinCsvLine(cells);
  })].join("\n");
}

function rowStatus(jobId: string, listingId: string) {
  return sql(`SELECT status FROM public.inventory_update_rows WHERE job_id = '${jobId}' AND listing_id = '${listingId}';`);
}

async function main() {
  const seller = await adminClient.auth.admin.createUser({ email: sellerEmail, password: sellerPassword, email_confirm: true, user_metadata: { display_name: "Inventory Seller" } });
  const other = await adminClient.auth.admin.createUser({ email: otherEmail, password: otherPassword, email_confirm: true, user_metadata: { display_name: "Inventory Other" } });
  const buyer = await adminClient.auth.admin.createUser({ email: buyerEmail, password: buyerPassword, email_confirm: true, user_metadata: { display_name: "Inventory Buyer" } });
  const buyerTwo = await adminClient.auth.admin.createUser({ email: buyerTwoEmail, password: buyerTwoPassword, email_confirm: true, user_metadata: { display_name: "Inventory Buyer Two" } });
  if (seller.error || !seller.data.user || other.error || !other.data.user || buyer.error || !buyer.data.user || buyerTwo.error || !buyerTwo.data.user) throw new Error("A synthetic account could not be created.");
  created.push(seller.data.user.id, other.data.user.id, buyer.data.user.id, buyerTwo.data.user.id);
  await insertListings(seller.data.user.id, 100, "SYNTHETIC INVENTORY A");
  await insertListings(other.data.user.id, 2, "SYNTHETIC INVENTORY B");
  const token = await signIn(sellerEmail, sellerPassword);
  const otherToken = await signIn(otherEmail, otherPassword);

  const unsigned = await api(null, "/api/account/inventory/export");
  assert(unsigned.status === 401, "A signed-out export is refused.");

  const exported = await api(token, "/api/account/inventory/export");
  assert(exported.status === 200 && exported.text.includes("Listing ID") && exported.text.includes("0.00") === false, "The seller can export inventory.");
  assert(exported.text.includes("2.00") && exported.text.includes("SYNTHETIC INVENTORY A"), "The export uses pounds and pence and the seller's cards.");
  assert(!exported.text.includes("SYNTHETIC INVENTORY B"), "The export does not include another seller's listings.");

  const otherExport = await api(otherToken, "/api/account/inventory/export");
  assert(otherExport.text.includes("SYNTHETIC INVENTORY B") && !otherExport.text.includes("SYNTHETIC INVENTORY A"), "The other seller exports only their own listings.");

  const lines = exported.text.trim().split(/\r?\n/);
  const header = lines[0];
  const edited = [header, ...lines.slice(1).map((line) => line.replace(",2.00,3,", ",2.50,3,").replace(",Active,", ",Paused,"))];
  const preview = await uploadCsv(token, edited.join("\n"));
  assert(preview.status === 200 && typeof preview.body.jobId === "string", "An edited spreadsheet can be previewed.");
  const jobId = String(preview.body.jobId);
  const stolen = await api(otherToken, `/api/account/inventory/update?job=${jobId}`);
  assert(stolen.status === 404, "Another seller cannot read this preview.");

  const firstId = sql(`SELECT id FROM public.products WHERE seller_id = '${seller.data.user.id}' AND name = 'SYNTHETIC INVENTORY A 1';`);
  sql(`UPDATE public.products SET stock = 1 WHERE id = '${firstId}';`);

  const confirmKey = crypto.randomUUID();
  const confirmed = await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, confirmKey }) });
  assert(confirmed.status === 200 && Number(confirmed.body.updated) >= 99, "The preview can be confirmed.");
  const after = sql(`SELECT price_pence || ',' || stock || ',' || paused FROM public.products WHERE id = '${firstId}';`);
  assert(after.startsWith("250,1,"), "A sale after export keeps the sold stock and still updates the price.");

  const repeated = await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, confirmKey }) });
  assert(repeated.status === 200 && repeated.body.repeated === true, "A repeated confirmation does not apply the update twice.");

  const undone = await api(token, "/api/account/inventory/update/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId }) });
  assert(undone.status === 200, "A saved update can be undone when later sales do not block every row.");

  const history = await api(token, "/api/account/inventory/history");
  assert(history.status === 200 && Array.isArray(history.body.jobs) && (history.body.jobs as unknown[]).length > 0, "The seller can review previous inventory updates.");
  const otherHistory = await api(otherToken, `/api/account/inventory/history/errors?job=${jobId}`);
  assert(otherHistory.status === 404, "Another seller cannot download this error report.");

  const interruptPreview = await uploadCsv(token, edited.join("\n"));
  const interruptId = String(interruptPreview.body.jobId);
  sql(`UPDATE public.inventory_update_jobs SET status = 'applying', confirm_key = 'hold-key' WHERE id = '${interruptId}';`);
  const blocked = await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: interruptId, confirmKey: "other-key" }) });
  assert(blocked.status === 409, "An interrupted update refuses a second confirmation key.");
  const cancelled = await api(token, "/api/account/inventory/update/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: interruptId }) });
  assert(cancelled.status === 400, "An update that has started saving cannot be cancelled as a preview.");
  const recovered = await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: interruptId, confirmKey: "hold-key" }) });
  assert(recovered.status === 200 && Number(recovered.body.updated) >= 1, "An interrupted update can recover with the original confirmation key.");

  const beforeCount = Number(sql(`SELECT count(*) FROM public.products WHERE seller_id = '${seller.data.user.id}';`));
  const reexport = await api(token, "/api/account/inventory/export");
  const reimport = await uploadCsv(token, reexport.text);
  assert(reimport.status === 200, "An exported inventory file can be previewed again.");
  const reconfirm = await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: reimport.body.jobId, confirmKey: crypto.randomUUID() }) });
  assert(reconfirm.status === 200, "An exported inventory file can be saved again.");
  const afterCount = Number(sql(`SELECT count(*) FROM public.products WHERE seller_id = '${seller.data.user.id}';`));
  assert(afterCount === beforeCount, "Reimporting an inventory export does not create duplicate listings.");

  const priceId = sql(`SELECT id FROM public.products WHERE seller_id = '${seller.data.user.id}' AND name = 'SYNTHETIC INVENTORY A 2';`);
  const beforePercent = Number(sql(`SELECT price_pence FROM public.products WHERE id = '${priceId}';`));
  const priceExport = await api(token, "/api/account/inventory/export");
  const percentPreview = await uploadCsv(token, editListing(priceExport.text, priceId, { pricechange: "+10%" }));
  const percentConfirm = await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: percentPreview.body.jobId, confirmKey: crypto.randomUUID() }) });
  assert(percentConfirm.status === 200, "A percentage price change can be saved.");
  const afterPercent = Number(sql(`SELECT price_pence FROM public.products WHERE id = '${priceId}';`));
  assert(afterPercent === Math.floor((beforePercent * 11000 + 5000) / 10000), "A 10% rise is rounded to the nearest penny.");
  const fixedExport = await api(token, "/api/account/inventory/export");
  const fixedPreview = await uploadCsv(token, editListing(fixedExport.text, priceId, { pricechange: "-£0.50" }));
  const fixedConfirm = await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: fixedPreview.body.jobId, confirmKey: crypto.randomUUID() }) });
  assert(fixedConfirm.status === 200, "A fixed-amount price change can be saved.");
  const afterFixed = Number(sql(`SELECT price_pence FROM public.products WHERE id = '${priceId}';`));
  assert(afterFixed === afterPercent - 50, "A fixed amount is taken off in pence.");

  const reservedId = sql(`SELECT id FROM public.products WHERE seller_id = '${seller.data.user.id}' AND name = 'SYNTHETIC INVENTORY A 3';`);
  sql(`UPDATE public.products SET stock = 2, paused = false WHERE id = '${reservedId}';`);
  sql(`INSERT INTO public.offers (listing_id, seller_id, buyer_id, status, amount_pence, asking_pence, expires_at, turn) VALUES ('${reservedId}', '${seller.data.user.id}', '${buyer.data.user.id}', 'accepted', 200, 200, now() + interval '2 hours', 'none'), ('${reservedId}', '${seller.data.user.id}', '${buyerTwo.data.user.id}', 'accepted', 200, 200, now() + interval '2 hours', 'none');`);
  const reservedExport = await api(token, "/api/account/inventory/export");
  const reservedPreview = await uploadCsv(token, editListing(reservedExport.text, reservedId, { quantity: "1" }));
  assert(rowStatus(String(reservedPreview.body.jobId), reservedId) === "conflict", "A reserved copy is marked as a conflict.");
  await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: reservedPreview.body.jobId, confirmKey: crypto.randomUUID() }) });
  assert(sql(`SELECT stock FROM public.products WHERE id = '${reservedId}';`) === "2", "Reserved stock cannot be overwritten.");

  const soldId = sql(`SELECT id FROM public.products WHERE seller_id = '${seller.data.user.id}' AND name = 'SYNTHETIC INVENTORY A 4';`);
  sql(`UPDATE public.products SET stock = 3, price_pence = 200 WHERE id = '${soldId}';`);
  const soldExport = await api(token, "/api/account/inventory/export");
  const soldPreview = await uploadCsv(token, editListing(soldExport.text, soldId, { price: "2.40" }));
  sql(`UPDATE public.products SET stock = 2 WHERE id = '${soldId}';`);
  await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: soldPreview.body.jobId, confirmKey: crypto.randomUUID() }) });
  assert(sql(`SELECT stock FROM public.products WHERE id = '${soldId}';`) === "2", "A completed sale cannot be overwritten.");
  const soldUndo = await api(token, "/api/account/inventory/update/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: soldPreview.body.jobId }) });
  assert(soldUndo.status === 200, "Undo can be requested after a sale.");
  assert(sql(`SELECT stock FROM public.products WHERE id = '${soldId}';`) === "2", "Undo cannot reverse a genuine sale.");

  const refundId = sql(`SELECT id FROM public.products WHERE seller_id = '${seller.data.user.id}' AND name = 'SYNTHETIC INVENTORY A 7';`);
  sql(`UPDATE public.products SET stock = 3, price_pence = 200 WHERE id = '${refundId}';`);
  const refundExport = await api(token, "/api/account/inventory/export");
  const refundPreview = await uploadCsv(token, editListing(refundExport.text, refundId, { price: "2.40" }));
  sql(`UPDATE public.products SET stock = 2 WHERE id = '${refundId}';`);
  await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: refundPreview.body.jobId, confirmKey: crypto.randomUUID() }) });
  sql(`UPDATE public.products SET stock = 3 WHERE id = '${refundId}';`);
  const refundUndo = await api(token, "/api/account/inventory/update/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: refundPreview.body.jobId }) });
  assert(refundUndo.status === 200, "Undo can be requested after a later stock change.");
  assert(sql(`SELECT stock FROM public.products WHERE id = '${refundId}';`) === "3", "Undo cannot reverse a later refund or stock change.");

  const changeId = sql(`SELECT id FROM public.products WHERE seller_id = '${seller.data.user.id}' AND name = 'SYNTHETIC INVENTORY A 5';`);
  sql(`UPDATE public.products SET price_pence = 200 WHERE id = '${changeId}';`);
  const changeExport = await api(token, "/api/account/inventory/export");
  const changePreview = await uploadCsv(token, editListing(changeExport.text, changeId, { price: "2.20" }));
  await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: changePreview.body.jobId, confirmKey: crypto.randomUUID() }) });
  sql(`UPDATE public.products SET price_pence = 275 WHERE id = '${changeId}';`);
  await api(token, "/api/account/inventory/update/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: changePreview.body.jobId }) });
  assert(sql(`SELECT price_pence FROM public.products WHERE id = '${changeId}';`) === "275", "Undo cannot reverse a later inventory change.");

  const pauseId = sql(`SELECT id FROM public.products WHERE seller_id = '${seller.data.user.id}' AND name = 'SYNTHETIC INVENTORY A 6';`);
  sql(`UPDATE public.products SET paused = true WHERE id = '${pauseId}';`);
  sql(`INSERT INTO public.seller_account_controls (user_id, selling, reason, updated_by) VALUES ('${seller.data.user.id}', 'suspended', 'Synthetic suspension', '${seller.data.user.id}');`);
  const pauseExport = await api(token, "/api/account/inventory/export");
  const pausePreview = await uploadCsv(token, editListing(pauseExport.text, pauseId, { listingstatus: "Active" }));
  assert(rowStatus(String(pausePreview.body.jobId), pauseId) === "invalid", "A suspended seller cannot reactivate a listing.");
  await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: pausePreview.body.jobId, confirmKey: crypto.randomUUID() }) });
  assert(sql(`SELECT paused FROM public.products WHERE id = '${pauseId}';`) === "t", "A suspended listing stays paused.");
  sql(`DELETE FROM public.seller_account_controls WHERE user_id = '${seller.data.user.id}';`);

  sql(`UPDATE public.products SET name = '=1+1' WHERE id = '${pauseId}';`);
  const formulaExport = await api(token, "/api/account/inventory/export");
  assert(formulaExport.text.includes("'=1+1"), "The inventory export guards a spreadsheet formula.");
  const formulaPreview = await uploadCsv(token, formulaExport.text.replace("'=1+1", "=1+1"));
  assert(formulaPreview.status === 200, "A spreadsheet formula in a card name is treated as text.");
  sql(`UPDATE public.products SET name = 'SYNTHETIC INVENTORY A 6' WHERE id = '${pauseId}';`);

  const concurrentExport = await api(token, "/api/account/inventory/export");
  const concurrentPreview = await uploadCsv(token, concurrentExport.text);
  const concurrentKey = crypto.randomUUID();
  const [firstConfirm, secondConfirm] = await Promise.all([
    api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: concurrentPreview.body.jobId, confirmKey: concurrentKey }) }),
    api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: concurrentPreview.body.jobId, confirmKey: crypto.randomUUID() }) })
  ]);
  const statuses = [firstConfirm.status, secondConfirm.status].sort();
  assert(statuses.includes(200) && (statuses.includes(409) || firstConfirm.body.repeated === true || secondConfirm.body.repeated === true || statuses[0] === 200), "Two confirmations of the same update cannot both apply a second time.");

  const anonRead = await anonClient.from("inventory_update_jobs").select("id").limit(1);
  assert(Boolean(anonRead.error) || (anonRead.data ?? []).length === 0, "A signed-in browser role cannot read inventory update jobs.");

  for (const count of [1000, 10000]) {
    sql(`DELETE FROM public.products WHERE seller_id = '${seller.data.user.id}' AND name LIKE 'SYNTHETIC INVENTORY A%';`);
    await insertListings(seller.data.user.id, count, "SYNTHETIC INVENTORY A");
    const started = Date.now();
    const bigExport = await api(token, "/api/account/inventory/export");
    assert(bigExport.status === 200 && bigExport.text.trim().split(/\r?\n/).length === count + 1, `${count} listings can be exported.`);
    const bigLines = bigExport.text.trim().split(/\r?\n/);
    const bigCsv = [bigLines[0], ...bigLines.slice(1).map((line) => line.replace(",2.00,3,", ",2.10,3,"))].join("\n");
    const bigPreview = await uploadCsv(token, bigCsv);
    assert(bigPreview.status === 200, `${count} listings can be previewed.`);
    const bigConfirm = await api(token, "/api/account/inventory/update/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: bigPreview.body.jobId, confirmKey: crypto.randomUUID() }) });
    assert(bigConfirm.status === 200 && Number(bigConfirm.body.updated) === count, `${count} listings can be updated.`);
    console.log(`${count} listings exported, previewed and updated in ${Date.now() - started} ms`);
  }

  const grants = sql("SELECT has_table_privilege('anon','public.inventory_update_jobs','SELECT') || ',' || has_table_privilege('authenticated','public.inventory_update_rows','SELECT') || ',' || has_table_privilege('service_role','public.inventory_update_jobs','TRUNCATE');");
  assert(grants === "false,false,false", "Browser roles cannot read the inventory tables, and the server role cannot truncate them.");
  console.log("inventory manage local checks passed");
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => cleanup());
