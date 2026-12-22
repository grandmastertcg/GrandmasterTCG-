"use client";

import { useState } from "react";

type PreviewRow = {
  line: number;
  listing_id: string | null;
  previous: { name?: string; pricePence?: number; stock?: number; condition?: string; paused?: boolean } | null;
  proposed: { pricePence?: number; stock?: number; condition?: string; paused?: boolean } | null;
  status: string;
  message: string;
};

type HistoryJob = {
  id: string;
  kind: string;
  status: string;
  filename: string;
  result: { updated?: number; skipped?: number; failed?: number; restored?: number; blocked?: number } | null;
  created_at: string;
};

function pounds(pence?: number) {
  if (pence == null) return "";
  return `£${(pence / 100).toFixed(2)}`;
}

export default function InventoryManage({ token, tab }: { token: string; tab: "export" | "update" | "edit" | "history" }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [jobId, setJobId] = useState("");
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [history, setHistory] = useState<HistoryJob[]>([]);
  const [confirmKey] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState("price");
  const [priceMode, setPriceMode] = useState("percent");
  const [direction, setDirection] = useState("increase");
  const [percent, setPercent] = useState("10");
  const [amount, setAmount] = useState("0.50");
  const [fixed, setFixed] = useState("0.99");
  const [stockMode, setStockMode] = useState("increase");
  const [quantity, setQuantity] = useState("1");
  const [ids, setIds] = useState("");
  const pages = Math.max(1, Math.ceil(total / 40));

  async function call(path: string, init?: RequestInit) {
    const response = await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...init?.headers }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "The inventory update could not be completed.");
    return body;
  }

  async function download(path: string, filename: string, init?: RequestInit) {
    const response = await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
    if (!response.ok) {
      setMessage("The file could not be downloaded.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function loadJob(nextPage = page) {
    const body = await call(`/api/account/inventory/update?job=${jobId}&page=${nextPage}`);
    setRows(body.rows ?? []);
    setTotal(body.total ?? 0);
    setPage(body.page ?? nextPage);
  }

  async function upload(file: File) {
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      const body = await call("/api/account/inventory/update", { method: "POST", body: form });
      setJobId(body.jobId);
      setCounts(body.counts ?? {});
      const preview = await call(`/api/account/inventory/update?job=${body.jobId}&page=1`);
      setRows(preview.rows ?? []);
      setTotal(preview.total ?? 0);
      setPage(1);
      setMessage(`${body.rowCount} listings were read. Check the previous and proposed values before saving.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The spreadsheet could not be read.");
    } finally {
      setBusy(false);
    }
  }

  if (tab === "export") {
    return (
      <section className="account-panel">
        <h2>Export inventory</h2>
        <p>Download your existing inventory as a CSV for record keeping or bulk editing. Prices are in pounds and pence. Each row includes the listing ID, card details, condition, finish, language, quantity, asking price and listing status.</p>
        {message && <p className="bulk-status" role="status">{message}</p>}
        <div className="bulk-actions">
          <button type="button" disabled={busy} onClick={() => download("/api/account/inventory/export", "inventory.csv")}>Download entire inventory</button>
          <a className="bulk-quiet" href="/account/inventory">Export selected or filtered listings from Inventory</a>
        </div>
      </section>
    );
  }

  if (tab === "history") {
    return (
      <section className="account-panel">
        <h2>Update history</h2>
        <p>Review previous inventory updates, download an error report, or undo a saved update when later sales and reservations still allow it.</p>
        {message && <p className="bulk-status" role="status">{message}</p>}
        <button type="button" className="bulk-quiet" onClick={() => call("/api/account/inventory/history").then((body) => setHistory(body.jobs ?? [])).catch((error) => setMessage(error instanceof Error ? error.message : "History could not be loaded."))}>Show previous updates</button>
        {history.map((job) => (
          <article className="bulk-draft" key={job.id}>
            <strong>{job.filename || job.kind}</strong>
            <p>{new Date(job.created_at).toLocaleString("en-GB")} · {job.status} · updated {job.result?.updated ?? 0} · skipped {job.result?.skipped ?? 0} · failed {job.result?.failed ?? 0}</p>
            <div className="bulk-actions">
              <button type="button" className="bulk-quiet" onClick={() => download(`/api/account/inventory/history/errors?job=${job.id}`, "grandmastertcg-inventory-errors.csv")}>Download the error report</button>
              {job.status === "applied" && <button type="button" disabled={busy} onClick={async () => {
                setBusy(true);
                try {
                  const body = await call("/api/account/inventory/update/undo", { method: "POST", body: JSON.stringify({ jobId: job.id }) });
                  setMessage(`Restored ${body.restored}. Left unchanged ${body.blocked}.`);
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : "The update could not be undone.");
                } finally {
                  setBusy(false);
                }
              }}>Undo this update</button>}
            </div>
          </article>
        ))}
      </section>
    );
  }

  if (tab === "edit") {
    return (
      <section className="account-panel">
        <h2>Bulk edit</h2>
        <p>Change prices, quantities, or pause and reactivate listings. Preview the previous and proposed values before you confirm. Reserved copies stay reserved.</p>
        {message && <p className="bulk-status" role="status">{message}</p>}
        <div className="inventory-filters">
          <label>Listing IDs<textarea value={ids} onChange={(event) => setIds(event.target.value)} placeholder="One listing ID on each line, or leave blank to use matching inventory from the Inventory page." /></label>
          <label>Action<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="price">Price</option><option value="stock">Stock</option><option value="pause">Pause</option><option value="resume">Resume</option></select></label>
          {kind === "price" && (
            <>
              <label>Change<select value={priceMode} onChange={(event) => setPriceMode(event.target.value)}><option value="percent">Percentage</option><option value="amount">Fixed amount</option><option value="set">Set one price</option></select></label>
              {priceMode !== "set" && <label>Direction<select value={direction} onChange={(event) => setDirection(event.target.value)}><option value="increase">Increase</option><option value="decrease">Decrease</option></select></label>}
              {priceMode === "percent" && <label>Percent<input value={percent} onChange={(event) => setPercent(event.target.value)} inputMode="decimal" /></label>}
              {priceMode === "amount" && <label>Amount (£)<input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" /></label>}
              {priceMode === "set" && <label>Price (£)<input value={fixed} onChange={(event) => setFixed(event.target.value)} inputMode="decimal" /></label>}
            </>
          )}
          {kind === "stock" && (
            <>
              <label>Change<select value={stockMode} onChange={(event) => setStockMode(event.target.value)}><option value="set">Set quantity</option><option value="increase">Increase</option><option value="decrease">Decrease</option></select></label>
              <label>Quantity<input value={quantity} onChange={(event) => setQuantity(event.target.value)} inputMode="numeric" /></label>
            </>
          )}
        </div>
        <div className="bulk-actions">
          <button type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const listingIds = ids.split(/[\s,]+/).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
              const price = priceMode === "percent"
                ? { mode: "percent", direction, basisPoints: Math.round(Number(percent) * 100), minimumPence: 1 }
                : priceMode === "amount"
                  ? { mode: "amount", direction, amountPence: Math.round(Number(amount) * 100), minimumPence: 1 }
                  : { mode: "set", setPence: Math.round(Number(fixed) * 100), minimumPence: 1 };
              const body = await call("/api/account/inventory/bulk", { method: "POST", body: JSON.stringify({ action: "preview", kind, ids: listingIds, allMatching: listingIds.length === 0, filter: {}, price, stock: { mode: stockMode, quantity: Number(quantity) } }) });
              setRows((body.results ?? []).map((row: { id: string; name: string; pricePence?: number; nextPricePence?: number; stock?: number; nextStock?: number; error?: string; ok: boolean }, index: number) => ({
                line: index + 1,
                listing_id: row.id,
                previous: { name: row.name, pricePence: row.pricePence, stock: row.stock },
                proposed: { pricePence: row.nextPricePence ?? row.pricePence, stock: row.nextStock ?? row.stock },
                status: row.ok ? "ready" : "invalid",
                message: row.error ?? ""
              })));
              setMessage(`${(body.results ?? []).length} listings in this preview.`);
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "The preview could not be prepared.");
            } finally {
              setBusy(false);
            }
          }}>Preview</button>
          <button type="button" disabled={busy || !rows.length} onClick={async () => {
            setBusy(true);
            try {
              const listingIds = ids.split(/[\s,]+/).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
              const price = priceMode === "percent"
                ? { mode: "percent", direction, basisPoints: Math.round(Number(percent) * 100), minimumPence: 1 }
                : priceMode === "amount"
                  ? { mode: "amount", direction, amountPence: Math.round(Number(amount) * 100), minimumPence: 1 }
                  : { mode: "set", setPence: Math.round(Number(fixed) * 100), minimumPence: 1 };
              const body = await call("/api/account/inventory/bulk", { method: "POST", body: JSON.stringify({ action: "apply", kind, ids: listingIds, allMatching: listingIds.length === 0, filter: {}, price, stock: { mode: stockMode, quantity: Number(quantity) } }) });
              setMessage(`${body.updated} updated. ${body.failed} failed.`);
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "The change could not be saved.");
            } finally {
              setBusy(false);
            }
          }}>Confirm</button>
        </div>
        {rows.map((row) => (
          <p key={row.line}>{row.previous?.name ?? row.listing_id}: {pounds(row.previous?.pricePence)} to {pounds(row.proposed?.pricePence)} · stock {row.previous?.stock ?? ""} to {row.proposed?.stock ?? ""} {row.message}</p>
        ))}
        <p><a href="/account/inventory">Open Inventory to select listings on the page</a></p>
      </section>
    );
  }

  return (
    <section className="account-panel">
      <h2>Update inventory</h2>
      <p>Upload an edited CSV to update existing prices, quantities, conditions and listing statuses without creating duplicate listings. Listings are matched by listing ID. Existing photographs and catalogue links stay unless you change them. Prices can be set, or changed by a percentage or a fixed amount such as +10% or -£0.50, and are rounded to the nearest penny.</p>
      {message && <p className="bulk-status" role="status">{message}</p>}
      {!jobId && <div className="bulk-drop">
        <p>Drop an edited inventory CSV here, or choose one.</p>
        <label className="bulk-file">Choose a CSV file<input type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }} /></label>
      </div>}
      {jobId && <>
        <p>Ready {counts.ready ?? 0}. Unchanged {counts.unchanged ?? 0}. Conflicts {counts.conflict ?? 0}. Invalid {counts.invalid ?? 0}. {total} listings in this preview.</p>
        <div className="collection-scroll">
          <table>
            <thead><tr><th>Leave out</th><th>Line</th><th>Previous</th><th>Proposed</th><th>Result</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.line} className={row.status === "invalid" || row.status === "conflict" ? "bulk-warn" : ""}>
              <td><input type="checkbox" aria-label={`Leave out line ${row.line}`} checked={picked.includes(row.line)} onChange={(event) => setPicked(event.target.checked ? [...picked, row.line] : picked.filter((line) => line !== row.line))} /></td>
              <td>{row.line}</td>
              <td>{row.previous?.name ?? "Unknown"} · {pounds(row.previous?.pricePence)} · stock {row.previous?.stock ?? ""} · {row.previous?.condition ?? ""} · {row.previous?.paused ? "Paused" : "Active"}</td>
              <td>{row.proposed ? `${pounds(row.proposed.pricePence)} · stock ${row.proposed.stock ?? ""} · ${row.proposed.condition ?? ""} · ${row.proposed.paused ? "Paused" : "Active"}` : "No change saved"}</td>
              <td>{row.status}. {row.message}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="bulk-actions">
          <button type="button" className="bulk-quiet" disabled={page <= 1} onClick={() => void loadJob(page - 1)}>Previous rows</button>
          <button type="button" className="bulk-quiet" disabled={page >= pages} onClick={() => void loadJob(page + 1)}>Next rows</button>
          <button type="button" className="bulk-quiet" disabled={busy || !picked.length} onClick={async () => {
            setBusy(true);
            try {
              await call("/api/account/inventory/update/exclude", { method: "POST", body: JSON.stringify({ jobId, lines: picked }) });
              await loadJob(page);
              setPicked([]);
              setMessage("The selected rows will be left out.");
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "The rows could not be left out.");
            } finally {
              setBusy(false);
            }
          }}>Leave selected rows out</button>
          <button type="button" className="bulk-quiet" onClick={() => download(`/api/account/inventory/history/errors?job=${jobId}`, "grandmastertcg-inventory-errors.csv")}>Download the error report</button>
          <button type="button" disabled={busy} onClick={async () => {
            if (busy) return;
            setBusy(true);
            try {
              const body = await call("/api/account/inventory/update/confirm", { method: "POST", body: JSON.stringify({ jobId, confirmKey }) });
              setMessage(`Updated ${body.updated}. Skipped ${body.skipped}. Failed ${body.failed}.`);
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "The update could not be saved.");
            } finally {
              setBusy(false);
            }
          }}>Confirm and save</button>
          <button type="button" className="bulk-quiet" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              await call("/api/account/inventory/update/cancel", { method: "POST", body: JSON.stringify({ jobId }) });
              setJobId("");
              setRows([]);
              setMessage("The preview was cancelled. Your listings were not changed.");
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "The preview could not be cancelled.");
            } finally {
              setBusy(false);
            }
          }}>Cancel this preview</button>
        </div>
      </>}
    </section>
  );
}
