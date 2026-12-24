"use client";

import { useEffect, useMemo, useState } from "react";
import { SALE_CONDITIONS } from "@/lib/catalog";
import { BULK_FIELDS, destinationLabel, type BulkDestination, type BulkMapping } from "@/lib/bulk-upload";
import InventoryManage from "./inventory-manage";

type JobRow = {
  line: number;
  status: string;
  message: string;
  decision: string;
  card: { name?: string; setName?: string; cardNumber?: string; language?: string; finish?: string; condition?: string; quantity?: number; askingPence?: number | null } | null;
};

type Draft = {
  id: string;
  name: string;
  set_name: string;
  card_number: string;
  language: string;
  finish: string;
  condition: string;
  quantity: number;
  asking_pence: number | null;
};

const STEPS = ["Upload CSV", "Match columns", "Match cards", "Review", "Confirm"] as const;
const TABS = ["import", "export", "update", "edit", "history"] as const;
type BulkTab = typeof TABS[number];

function tabFromSearch(search: string): BulkTab {
  const value = new URLSearchParams(search).get("tab");
  return TABS.includes(value as BulkTab) ? value as BulkTab : "import";
}

export default function BulkCentre({ token }: { token: string }) {
  const [step, setStep] = useState(1);
  const [destination, setDestination] = useState<BulkDestination>("collection");
  const [jobId, setJobId] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<BulkMapping>({});
  const [rowCount, setRowCount] = useState(0);
  const [rows, setRows] = useState<JobRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [drag, setDrag] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [edit, setEdit] = useState({ quantity: "", condition: "", askingPrice: "", purchasePrice: "", decision: "" });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selling, setSelling] = useState("");
  const [confirmKey] = useState(() => crypto.randomUUID());
  const [tab, setTab] = useState<BulkTab>("import");
  const pages = Math.max(1, Math.ceil(total / 40));

  useEffect(() => {
    setTab(tabFromSearch(window.location.search));
    function onPop() { setTab(tabFromSearch(window.location.search)); }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!token) return;
    fetch("/api/account/commission", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then(async (response) => {
      const body = await response.json();
      if (response.ok && (body.sellerKind === "private" || body.sellerKind === "business")) {
        setSelling((current) => current || body.sellerKind);
      }
    }).catch(() => undefined);
  }, [token]);

  function openTab(next: BulkTab) {
    setTab(next);
    const url = next === "import" ? "/account/bulk" : `/account/bulk?tab=${next}`;
    window.history.replaceState(null, "", url);
  }

  const mappedCount = useMemo(() => BULK_FIELDS.filter((field) => mapping[field.id] != null).length, [mapping]);

  async function call(path: string, init?: RequestInit) {
    const response = await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...init?.headers }, cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "The bulk upload could not be completed.");
    return body;
  }

  async function loadJob(nextPage = page) {
    const body = await call(`/api/account/bulk?job=${jobId}&page=${nextPage}`);
    setRows(body.rows ?? []);
    setCounts(body.counts ?? {});
    setTotal(body.total ?? 0);
    setPage(body.page ?? nextPage);
  }

  async function loadDrafts() {
    const body = await call("/api/account/bulk/drafts");
    setDrafts(body.drafts ?? []);
  }

  async function upload(file: File) {
    setBusy(true);
    setProgress(15);
    setMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("destination", destination);
      const body = await call("/api/account/bulk", { method: "POST", body: form });
      setJobId(body.jobId);
      setHeaders(body.headers ?? []);
      setMapping(body.mapping ?? {});
      setRowCount(body.rowCount ?? 0);
      setStep(2);
      setProgress(100);
      setMessage(`${body.rowCount} cards read. Check the column matches before continuing.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The CSV could not be read.");
      setProgress(0);
    } finally {
      setBusy(false);
    }
  }

  async function saveMapping() {
    setBusy(true);
    setProgress(35);
    setMessage("");
    try {
      await call("/api/account/bulk/map", { method: "POST", body: JSON.stringify({ jobId, mapping }) });
      setStep(3);
      setProgress(100);
      setMessage("Columns matched. Next, match the cards against the catalogue.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The columns could not be matched.");
    } finally {
      setBusy(false);
    }
  }

  async function matchCards() {
    setBusy(true);
    setProgress(45);
    setMessage("");
    try {
      const matched = await call("/api/account/bulk/match", { method: "POST", body: JSON.stringify({ jobId }) });
      setCounts(matched.counts ?? {});
      setStep(4);
      setProgress(100);
      await loadJob(1);
      setMessage("Catalogue matching finished. Review unmatched cards, warnings and invalid rows before importing.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The cards could not be matched.");
    } finally {
      setBusy(false);
    }
  }

  async function applyEdit() {
    setBusy(true);
    try {
      await call("/api/account/bulk/edit", { method: "POST", body: JSON.stringify({ jobId, lines: picked, ...edit }) });
      await loadJob(page);
      setMessage("The selected rows were updated. Nothing has been imported yet.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The selected rows could not be edited.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelImport() {
    if (!jobId || busy) return;
    setBusy(true);
    try {
      await call("/api/account/bulk/cancel", { method: "POST", body: JSON.stringify({ jobId }) });
      setJobId("");
      setHeaders([]);
      setMapping({});
      setRows([]);
      setCounts({});
      setPicked([]);
      setStep(1);
      setProgress(0);
      setMessage("The import was cancelled. Your collection, inventory and listing drafts were not changed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The import could not be cancelled.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (busy) return;
    setBusy(true);
    setProgress(70);
    setMessage("");
    try {
      const body = await call("/api/account/bulk/confirm", { method: "POST", body: JSON.stringify({ jobId, confirmKey }) });
      setStep(5);
      setProgress(100);
      setMessage(`Imported ${body.added} ${body.added === 1 ? "card" : "cards"}, merged ${body.merged}, updated ${body.updated}, saved ${body.drafts} listing ${body.drafts === 1 ? "draft" : "drafts"}, left out ${body.skipped}. Listing drafts are not for sale until you confirm them.`);
      await loadDrafts();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The import could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  async function download(path: string, filename: string) {
    const response = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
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

  return (
    <main className="account bulk-page">
      <header className="account-top">
        <div>
          <a href="/account">Account</a>
          <h1>Bulk Upload Centre</h1>
          <p>Import new cards from a CSV to create inventory or listing drafts. Nothing is automatically published. Update existing inventory from an edited CSV without creating duplicate listings. Export inventory to download your current listings for record keeping or bulk editing.</p>
          <nav className="account-nav" aria-label="Bulk upload">
            <a href="/account/collection">Collection</a>
            <a href="/account/inventory">Inventory</a>
            <a href="/account">Seller account</a>
          </nav>
          <nav className="bulk-tabs" aria-label="Inventory management">
            <button type="button" className={tab === "import" ? "is-current" : "bulk-quiet"} onClick={() => openTab("import")}>Import new cards</button>
            <button type="button" className={tab === "export" ? "is-current" : "bulk-quiet"} onClick={() => openTab("export")}>Export inventory</button>
            <button type="button" className={tab === "update" ? "is-current" : "bulk-quiet"} onClick={() => openTab("update")}>Update inventory</button>
            <button type="button" className={tab === "edit" ? "is-current" : "bulk-quiet"} onClick={() => openTab("edit")}>Bulk edit</button>
            <button type="button" className={tab === "history" ? "is-current" : "bulk-quiet"} onClick={() => openTab("history")}>Update history</button>
          </nav>
        </div>
      </header>
      {tab !== "import" && <InventoryManage token={token} tab={tab} />}
      {tab === "import" && <>
      {message && <p className="bulk-status" role="status">{message}</p>}
      <ol className="bulk-steps">
        {STEPS.map((label, index) => <li key={label} className={step === index + 1 ? "is-current" : step > index + 1 ? "is-done" : ""}>{index + 1}. {label}</li>)}
      </ol>
      <div className="bulk-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Import progress"><span style={{ width: `${progress}%` }} /></div>

      {step === 1 && <section className="account-panel">
        <h2>1. Upload CSV</h2>
        <p>Upload a CSV to create new inventory or listing drafts. Nothing is automatically published. Choose where the cards should go. Inventory and listing imports stay as drafts until you confirm each listing.</p>
        <label>Import into
          <select value={destination} onChange={(event) => setDestination(event.target.value as BulkDestination)}>
            <option value="collection">Personal collection</option>
            <option value="inventory">Inventory</option>
            <option value="drafts">Listing drafts</option>
          </select>
        </label>
        <div
          className={`bulk-drop${drag ? " is-drag" : ""}`}
          onDragOver={(event) => { event.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDrag(false);
            const file = event.dataTransfer.files[0];
            if (file) void upload(file);
          }}
        >
          <p>Drop a CSV file here, or choose one.</p>
          <label className="bulk-file">Choose a CSV file<input type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }} /></label>
        </div>
        <p><button type="button" className="bulk-quiet" onClick={() => download("/api/account/bulk/template", "grandmastertcg-bulk-template.csv")}>Download the GrandmasterTCG CSV template</button></p>
      </section>}

      {step === 2 && <section className="account-panel">
        <h2>2. Match columns</h2>
        <p>{rowCount} cards were read. {mappedCount} columns were recognised. Change any match that is wrong. The shop does not guess a missing language, finish or printing.</p>
        <div className="bulk-map">
          {BULK_FIELDS.map((field) => <label key={field.id}>{field.label}{field.required ? " *" : ""}
            <select value={mapping[field.id] ?? ""} onChange={(event) => setMapping({ ...mapping, [field.id]: event.target.value === "" ? undefined : Number(event.target.value) })}>
              <option value="">Not in this file</option>
              {headers.map((header, index) => <option key={`${header}-${index}`} value={index}>{header}</option>)}
            </select>
          </label>)}
        </div>
        <div className="bulk-actions">
          <button type="button" disabled={busy} onClick={() => void saveMapping()}>Save column matches</button>
          <button type="button" className="bulk-quiet" disabled={busy} onClick={() => void cancelImport()}>Cancel this import</button>
        </div>
      </section>}

      {step === 3 && <section className="account-panel">
        <h2>3. Match cards against the catalogue</h2>
        <p>A card is matched only when one catalogue printing has the same game, name, set, collector number and language. If the finish is blank, it stays blank. If more than one printing matches, the card stays unmatched.</p>
        <div className="bulk-actions">
          <button type="button" disabled={busy} onClick={() => void matchCards()}>Match cards</button>
          <button type="button" className="bulk-quiet" disabled={busy} onClick={() => void cancelImport()}>Cancel this import</button>
        </div>
      </section>}

      {step >= 4 && step < 5 && <section className="account-panel">
        <h2>4. Review unmatched cards and errors</h2>
        <p>Matched {counts.matched ?? 0}. Warnings {counts.warning ?? 0}. Unmatched {counts.unmatched ?? 0}. Duplicates {counts.duplicate ?? 0}. Invalid {counts.invalid ?? 0}.</p>
        <div className="bulk-edit">
          <label>Quantity<input value={edit.quantity} onChange={(event) => setEdit({ ...edit, quantity: event.target.value })} inputMode="numeric" /></label>
          <label>Condition<select value={edit.condition} onChange={(event) => setEdit({ ...edit, condition: event.target.value })}><option value="">Leave unchanged</option>{SALE_CONDITIONS.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          <label>Purchase price<input value={edit.purchasePrice} onChange={(event) => setEdit({ ...edit, purchasePrice: event.target.value })} placeholder="£2.50" /></label>
          <label>Asking price<input value={edit.askingPrice} onChange={(event) => setEdit({ ...edit, askingPrice: event.target.value })} placeholder="£4.00" /></label>
          <label>Duplicate action<select value={edit.decision} onChange={(event) => setEdit({ ...edit, decision: event.target.value })}><option value="">Leave unchanged</option><option value="skip">Skip</option><option value="merge">Merge quantity</option><option value="update">Update existing</option><option value="add">Add as new</option></select></label>
          <button type="button" disabled={busy || !picked.length} onClick={() => void applyEdit()}>Apply to selected rows</button>
        </div>
        <div className="collection-scroll">
          <table>
            <thead><tr><th>Select</th><th>Line</th><th>Card</th><th>Result</th><th>Action</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.line}>
              <td><input type="checkbox" aria-label={`Select line ${row.line}`} checked={picked.includes(row.line)} onChange={(event) => setPicked(event.target.checked ? [...picked, row.line] : picked.filter((line) => line !== row.line))} /></td>
              <td>{row.line}</td>
              <td>{row.card?.name ?? "Invalid row"}{row.card?.setName ? ` · ${row.card.setName}` : ""}{row.card?.cardNumber ? ` · ${row.card.cardNumber}` : ""}{row.card?.language ? ` · ${row.card.language}` : ""}{row.card?.finish ? ` · ${row.card.finish}` : " · Finish not recorded"}</td>
              <td>{row.status}. {row.message}</td>
              <td>{row.decision}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="bulk-actions">
          <button type="button" className="bulk-quiet" disabled={page <= 1} onClick={() => void loadJob(page - 1)}>Previous rows</button>
          <button type="button" className="bulk-quiet" disabled={page >= pages} onClick={() => void loadJob(page + 1)}>Next rows</button>
          <button type="button" className="bulk-quiet" onClick={() => download(`/api/account/bulk/errors?job=${jobId}`, "grandmastertcg-bulk-errors.csv")}>Download the error report</button>
          <button type="button" disabled={busy} onClick={() => { setStep(5); setProgress(85); }}>Continue to confirm</button>
          <button type="button" className="bulk-quiet" disabled={busy} onClick={() => void cancelImport()}>Cancel this import</button>
        </div>
      </section>}

      {step === 5 && <section className="account-panel">
        <h2>5. Confirm and import</h2>
        <p>This saves the reviewed cards into your {destinationLabel(destination)}. Invalid rows are left out. New inventory and listing rows stay drafts. Nothing is listed for sale until you confirm a draft.</p>
        <div className="bulk-actions">
          <button type="button" disabled={busy || Boolean(counts && message.startsWith("Imported"))} onClick={() => void confirmImport()}>Confirm and import</button>
          {!message.startsWith("Imported") && <button type="button" className="bulk-quiet" disabled={busy} onClick={() => void cancelImport()}>Cancel this import</button>}
        </div>
      </section>}

      <section className="account-panel">
        <h2>Listing drafts</h2>
        <p>Drafts are not on the market. Confirm a draft only after it has a front photograph, a back photograph and an asking price.</p>
        <label>Selling as<select value={selling} onChange={(event) => setSelling(event.target.value)}><option value="">Choose</option><option value="private">Private seller</option><option value="business">Business</option></select></label>
        <button type="button" className="bulk-quiet" onClick={() => void loadDrafts().catch((error) => setMessage(error instanceof Error ? error.message : "Drafts could not be loaded."))}>Show listing drafts</button>
        {drafts.map((draft) => <article className="bulk-draft" key={draft.id}>
          <strong>{draft.name}</strong>
          <p>{draft.set_name} · {draft.card_number || "No number"} · {draft.language} · {draft.finish || "Finish not recorded"} · {draft.condition} · {draft.quantity}</p>
          <button type="button" disabled={busy || !selling} onClick={async () => {
            setBusy(true);
            try {
              await call("/api/account/bulk/drafts", { method: "POST", body: JSON.stringify({ id: draft.id, sellerBusiness: selling }) });
              setMessage("The draft was listed.");
              await loadDrafts();
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "The draft could not be listed.");
            } finally {
              setBusy(false);
            }
          }}>Confirm this listing</button>
        </article>)}
      </section>
      </>}
    </main>
  );
}
