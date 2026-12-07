"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../../lib/supabase-browser";
import { SALE_GAMES, conditionsFor, languagesFor } from "@/lib/catalog";

export default function AddProductPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [game, setGame] = useState("Pokémon");
  const [language, setLanguage] = useState("English");
  const [cardSet, setSetName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [rarity, setRarity] = useState("");
  const [condition, setCondition] = useState("Near Mint (NM)");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("1");
  const [imageUrl, setImageUrl] = useState("");
  const [backImageUrl, setBackImageUrl] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [batchGame, setBatchGame] = useState("Pokémon");
  const [batchLanguage, setBatchLanguage] = useState("English");
  const [batchSku, setBatchSku] = useState("");
  const [batchSkuMode, setBatchSkuMode] = useState("each");
const [accessStatus, setAccessStatus] = useState<
    "checking" | "allowed" | "denied"
  >("checking");

  useEffect(() => {
    let active = true;

    async function checkAdmin() {
      try {
        const { data, error } =
          await supabase.auth.getSession();

        if (error || !data.session) {
          router.replace("/login");
          return;
        }

        const response = await fetch("/api/admin/check", {
          headers: {
            Authorization: `Bearer ${data.session.access_token}`,
          },
          cache: "no-store",
        });

        if (!active) return;

        const result = await response.json();
        if (!response.ok || result.admin !== true) {
          router.replace("/login");
          return;
        }

        setAccessStatus("allowed");
      } catch {
        if (active) router.replace("/login");
      }
    }

    checkAdmin();

    return () => {
      active = false;
    };
  }, [router]);
  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const { data, error } = await supabase.auth.getSession();

      if (error || !data.session) {
        setMessage("Please sign in as an administrator.");
        return;
      }

      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          name,
          game,
          language,
          set_name: cardSet,
          card_number: cardNumber,
          rarity,
          condition,
          price,
          stock: Number(stock),
          image_url: imageUrl,
          back_image_url: backImageUrl,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save product.");
      }

      setMessage("Product added successfully!");
      setName("");
      setSetName("");
      setCardNumber("");
      setRarity("");
      setPrice("");
      setStock("1");
      setImageUrl("");
      setBackImageUrl("");
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  if (accessStatus === "checking") {
    return <main className="desk"><p>Checking login...</p></main>;
  }

  if (accessStatus !== "allowed") return null;

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Add a card</h1>
          <p>Add a new card to GrandmasterTCG.</p>
        </div>
        <div className="desk-actions">
          <a href="/admin">Transactions</a>
          <a href="/admin/products">Shop cards</a>
        </div>
      </header>

      <form className="desk-form" onSubmit={saveProduct}>
        <label>
          Card name
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Charizard" required />
        </label>
        <label>
          Trading card game
          <select value={game} onChange={(event) => {
            const next = event.target.value;
            const options = languagesFor(next);
            setGame(next);
            if (!options.includes(language)) setLanguage(options[0] ?? "English");
            if (!conditionsFor(next).includes(condition)) setCondition("Near Mint (NM)");
          }}>
            {SALE_GAMES.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        {languagesFor(game).length > 1 && (
          <label>
            Language
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              {languagesFor(game).map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        )}
        <label>
          Set name
          <input value={cardSet} onChange={(event) => setSetName(event.target.value)} placeholder="e.g. Base Set" required />
        </label>
        <label>
          Card number
          <input value={cardNumber} onChange={(event) => setCardNumber(event.target.value)} placeholder="e.g. 4/102" />
        </label>
        <label>
          Rarity
          <input value={rarity} onChange={(event) => setRarity(event.target.value)} placeholder="e.g. Holo Rare" />
        </label>
        <label>
          Condition
          <select value={condition} onChange={(event) => setCondition(event.target.value)}>
            {conditionsFor(game).map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Price (£)
          <input type="number" min="0.01" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="4.99" required />
        </label>
        <label>
          Stock
          <input type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} required />
        </label>
        <label>
          Front photo URL
          <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://example.com/front.jpg" required />
        </label>
        <label>
          Back photo URL
          <input type="url" value={backImageUrl} onChange={(event) => setBackImageUrl(event.target.value)} placeholder="https://example.com/back.jpg" required />
        </label>
        <button type="submit" disabled={saving}>{saving ? "Saving..." : "Add this card"}</button>
        {message && <p role="status">{message}</p>}
      </form>

      <form className="desk-form" onSubmit={async (event) => {
        event.preventDefault();
        const input = event.currentTarget.elements.namedItem("batch");
        const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
        if (!file) {
          setMessage("Choose the CSV file.");
          return;
        }
        setSaving(true);
        setMessage("");
        try {
          const { data, error } = await supabase.auth.getSession();
          if (error || !data.session) {
            setMessage("Please sign in as an administrator.");
            return;
          }
          const body = new FormData();
          body.set("file", file);
          body.set("game", batchGame);
          body.set("language", batchLanguage);
          body.set("sku", batchSku);
          body.set("sku_mode", batchSkuMode);
          const response = await fetch("/api/admin/products/batch", {
            method: "POST",
            headers: { Authorization: `Bearer ${data.session.access_token}` },
            body
          });
          const result = await response.json();
          const skipped = Array.isArray(result.skipped) ? result.skipped as { row: number; message: string }[] : [];
          const notes = skipped.slice(0, 6).map((item) => `Row ${item.row}: ${item.message}`).join(" ");
          if (!response.ok) throw new Error(notes ? `${result.error} ${notes}` : result.error || "The batch could not be listed.");
          setMessage(notes ? `Listed ${result.saved} shop cards. ${notes}` : `Listed ${result.saved} shop cards.`);
          if (input instanceof HTMLInputElement) input.value = "";
          setBatchSku("");
        } catch (uploadError) {
          setMessage(uploadError instanceof Error ? uploadError.message : "The batch could not be listed.");
        } finally {
          setSaving(false);
        }
      }}>
        <h2>Upload a batch</h2>
        <p>These cards are sold by GrandmasterTCG. On Card Uploader, export a Basic, eBay, TCGplayer, Shopify or Whatnot CSV. Prices are read as pounds, and each row needs a front photo link. The cards in the file can add up to more than £2,500. A single card over £2,500 is left out and the rest are listed. Choose No SKU to list the cards without one. Or type a SKU and give each card its own, with -2 and -3 when more than one row needs it, or use that same SKU on every card.</p>
        <label>
          CSV file
          <input name="batch" type="file" accept=".csv,text/csv" required />
        </label>
        <label>
          SKU for this batch
          <select value={batchSkuMode} onChange={(event) => setBatchSkuMode(event.target.value)}>
            <option value="none">No SKU</option>
            <option value="each">Give each card its own SKU</option>
            <option value="same">Use this SKU on every card</option>
          </select>
        </label>
        {batchSkuMode !== "none" && (
          <label>
            SKU
            <input value={batchSku} onChange={(event) => setBatchSku(event.target.value)} maxLength={40} placeholder="Optional" required={batchSkuMode === "same"} />
          </label>
        )}
        <label>
          Game when the file does not say
          <select value={batchGame} onChange={(event) => {
            const next = event.target.value;
            const options = languagesFor(next);
            setBatchGame(next);
            if (!options.includes(batchLanguage)) setBatchLanguage(options[0] ?? "English");
          }}>
            {SALE_GAMES.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        {languagesFor(batchGame).length > 1 && (
          <label>
            Language when the file does not say
            <select value={batchLanguage} onChange={(event) => setBatchLanguage(event.target.value)}>
              {languagesFor(batchGame).map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        )}
        <button type="submit" disabled={saving}>{saving ? "Saving..." : "List this batch"}</button>
      </form>
    </main>
  );
}
