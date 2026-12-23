"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShopFrame } from "@/components/shop-frame";
import { SALE_GAMES, marketLanguages } from "@/lib/catalog";
import { SEALED_KINDS } from "@/lib/sealed";
import { supabase } from "@/lib/supabase-browser";

type Proposal = { id: string; payload: Record<string, unknown>; created_at: string };
type Product = { id: string; slug: string; name: string; game: string; set_name: string; language: string; edition: string; product_kind: string; release_date: string | null; barcode: string | null; manufacturer: string; length_mm: number; width_mm: number; height_mm: number; weight_g: number };

export default function AdminSealedPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(true);
  const [pending, setPending] = useState<Proposal[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<{ line: number; status: string; message: string }[]>([]);
  const [duplicateId, setDuplicateId] = useState("");
  const [keeperId, setKeeperId] = useState("");

  async function load(access: string) {
    const response = await fetch("/api/admin/sealed", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const body = await response.json();
    if (response.status === 401) {
      router.replace("/login");
      return;
    }
    if (!response.ok) {
      setMessage(body.error || "Sealed proposals could not be loaded.");
      return;
    }
    setReady(body.ready !== false);
    setPending(body.pending ?? []);
    setProducts(body.products ?? []);
    if (body.ready === false) setMessage("The sealed catalogue is not installed on this database yet.");
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setToken(data.session.access_token);
      load(data.session.access_token).catch(() => setMessage("Sealed proposals could not be loaded."));
    }).catch(() => router.replace("/login"));
  }, [router]);

  async function act(payload: Record<string, unknown>) {
    setMessage("");
    const response = await fetch("/api/admin/sealed", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    });
    const body = await response.json();
    if (Array.isArray(body.rows)) setPreview(body.rows);
    const summary = typeof body.ready === "number" ? `${body.ready} ready, ${body.duplicates} duplicates, ${body.invalid} invalid.` : typeof body.added?.length === "number" ? `${body.added.length} added.` : "Saved.";
    setMessage(response.ok ? summary : body.error || "That change could not be saved.");
    if (response.ok && !Array.isArray(body.rows)) await load(token);
  }

  return (
    <ShopFrame>
      <h1>Sealed catalogue</h1>
      <p>Approve, reject, merge or correct sealed products. Card printings in the individual-card catalogue are not changed. <a href="/admin/catalogue">Card catalogue</a></p>
      {message ? <p role="status">{message}</p> : null}
      {ready ? null : <p>The sealed tables are not on this database yet.</p>}
      <form className="sealed-form" onSubmit={(event) => { event.preventDefault(); act({ action: "preview", csv }).then(() => undefined); }}>
        <h2>Import a checked catalogue file</h2>
        <p>Use facts and photographs you are allowed to store. The preview does not add anything. A photograph address is rejected.</p>
        <label>CSV<textarea value={csv} onChange={(event) => setCsv(event.target.value)} rows={8} /></label>
        <button type="submit">Preview</button>
        <button type="button" onClick={() => act({ action: "import", csv })}>Add the ready rows</button>
      </form>
      {preview.length ? <ul>{preview.map((row) => <li key={row.line}>Line {row.line}: {row.status}. {row.message}</li>)}</ul> : null}
      <h2>Waiting for approval</h2>
      {pending.length === 0 ? <p>No proposals are waiting.</p> : (
        <ul className="sealed-admin">
          {pending.map((item) => {
            const payload = item.payload ?? {};
            return (
              <li key={item.id}>
                <p><strong>{String(payload.name ?? "Proposal")}</strong> · {String(payload.game ?? "")} · {String(payload.setName ?? "")} · {String(payload.kind ?? "")}</p>
                <p>{String(payload.language ?? "")} · {String(payload.manufacturer ?? "")} · {String(payload.lengthMm ?? payload.length_mm ?? "")} × {String(payload.widthMm ?? payload.width_mm ?? "")} × {String(payload.heightMm ?? payload.height_mm ?? "")} mm · {String(payload.grams ?? payload.weight_g ?? "")} g</p>
                {typeof payload.imageUrl === "string" && payload.imageUrl ? <p><img src={payload.imageUrl} alt="" width={96} height={96} /></p> : null}
                <button type="button" onClick={() => act({ action: "approve", id: item.id })}>Approve</button>
                <button type="button" onClick={() => act({ action: "reject", id: item.id, note: "Not approved." })}>Reject</button>
              </li>
            );
          })}
        </ul>
      )}
      <h2>Merge duplicates</h2>
      <form className="sealed-form" onSubmit={(event) => { event.preventDefault(); act({ action: "merge", duplicateId, keeperId }).catch(() => undefined); }}>
        <label>Duplicate to retire
          <select value={duplicateId} onChange={(event) => setDuplicateId(event.target.value)} required>
            <option value="">Choose</option>
            {products.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.set_name}</option>)}
          </select>
        </label>
        <label>Product to keep
          <select value={keeperId} onChange={(event) => setKeeperId(event.target.value)} required>
            <option value="">Choose</option>
            {products.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.set_name}</option>)}
          </select>
        </label>
        <button type="submit">Merge</button>
      </form>
      <h2>Correct an entry</h2>
      {products.length === 0 ? <p>No approved sealed products.</p> : products.map((product) => <CorrectForm key={product.id} product={product} onSave={act} />)}
    </ShopFrame>
  );
}

function CorrectForm({ product, onSave }: { product: Product; onSave: (payload: Record<string, unknown>) => Promise<void> }) {
  const [form, setForm] = useState({
    name: product.name,
    game: product.game,
    setName: product.set_name,
    language: product.language,
    edition: product.edition,
    kind: product.product_kind,
    releaseDate: product.release_date ?? "",
    barcode: product.barcode ?? "",
    manufacturer: product.manufacturer,
    lengthMm: String(product.length_mm),
    widthMm: String(product.width_mm),
    heightMm: String(product.height_mm),
    grams: String(product.weight_g)
  });
  function save(event: FormEvent) {
    event.preventDefault();
    onSave({
      action: "correct",
      id: product.id,
      ...form,
      lengthMm: Number(form.lengthMm),
      widthMm: Number(form.widthMm),
      heightMm: Number(form.heightMm),
      grams: Number(form.grams)
    }).catch(() => undefined);
  }
  return (
    <form className="sealed-form" onSubmit={save}>
      <p><a href={`/sealed/${product.slug}`}>{product.name}</a></p>
      <label>Name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label>Game
        <select value={form.game} onChange={(event) => setForm({ ...form, game: event.target.value })}>
          {SALE_GAMES.map((game) => <option key={game} value={game}>{game}</option>)}
        </select>
      </label>
      <label>Set<input value={form.setName} onChange={(event) => setForm({ ...form, setName: event.target.value })} /></label>
      <label>Language
        <select value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value })}>
          {marketLanguages(form.game).map((language) => <option key={language} value={language}>{language}</option>)}
        </select>
      </label>
      <label>Edition<input value={form.edition} onChange={(event) => setForm({ ...form, edition: event.target.value })} /></label>
      <label>Type
        <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
          {SEALED_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
        </select>
      </label>
      <label>Release date<input type="date" value={form.releaseDate} onChange={(event) => setForm({ ...form, releaseDate: event.target.value })} /></label>
      <label>Barcode<input value={form.barcode} onChange={(event) => setForm({ ...form, barcode: event.target.value })} /></label>
      <label>Manufacturer<input value={form.manufacturer} onChange={(event) => setForm({ ...form, manufacturer: event.target.value })} /></label>
      <label>Length<input value={form.lengthMm} onChange={(event) => setForm({ ...form, lengthMm: event.target.value })} /></label>
      <label>Width<input value={form.widthMm} onChange={(event) => setForm({ ...form, widthMm: event.target.value })} /></label>
      <label>Height<input value={form.heightMm} onChange={(event) => setForm({ ...form, heightMm: event.target.value })} /></label>
      <label>Weight g<input value={form.grams} onChange={(event) => setForm({ ...form, grams: event.target.value })} /></label>
      <button type="submit">Save correction</button>
    </form>
  );
}
