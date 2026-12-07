"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { conditionLabel } from "@/lib/catalog";
import { MAX_CARD_PENCE } from "@/lib/commission";
import { supabase } from "../../../lib/supabase-browser";

type Product = {
  id: string;
  name: string;
  game: string;
  set_name?: string | null;
  condition?: string | null;
  price_pence: number;
  stock: number;
  active?: boolean;
  seller_name?: string | null;
};

function ProductEditor({
  product,
  onSaved,
}: {
  product: Product;
  onSaved: (updated: Product) => void;
}) {
  const [price, setPrice] = useState(
    (product.price_pence / 100).toFixed(2)
  );
  const [stock, setStock] = useState(String(product.stock));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function saveChanges() {
    setSaving(true);
    setMessage("");

    try {
      const priceText = price.trim();
      const stockText = stock.trim();

      if (!/^\d{1,7}(\.\d{1,2})?$/.test(priceText)) {
        throw new Error("Enter a valid price in pounds.");
      }

      if (!/^\d+$/.test(stockText)) {
        throw new Error("Enter a valid stock quantity.");
      }

      const [pounds, pennies = ""] = priceText.split(".");
      const pricePence =
        Number(pounds) * 100 +
        Number(pennies.padEnd(2, "0"));
      const quantity = Number(stockText);

      if (pricePence < 1 || pricePence > MAX_CARD_PENCE) {
        throw new Error("A card cannot be more than £2,500.");
      }

      if (
        !Number.isSafeInteger(quantity) ||
        quantity < 0 ||
        quantity > 100000
      ) {
        throw new Error("Invalid stock quantity.");
      }

      const { data, error } =
        await supabase.auth.getSession();

      if (error || !data.session) {
        throw new Error("Please sign in again.");
      }

      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(product.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization:
              `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({
            price_pence: pricePence,
            stock: quantity,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to save changes."
        );
      }

      onSaved({
        ...product,
        ...result.product,
      });

      setPrice(
        (result.product.price_pence / 100).toFixed(2)
      );
      setStock(String(result.product.stock));
      setMessage("Changes saved successfully!");
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <article>
      <div>
        <strong>{product.name}</strong>
        <span>{product.game}</span>
        <span>Set: {product.set_name || "-"}</span>
        <span>Condition: {conditionLabel(product.condition) || "-"}</span>
        <span>{product.seller_name || "GrandmasterTCG"} · {product.active === false || product.stock < 1 ? "Not for sale" : `${product.stock} for sale`}</span>
        <div className="desk-card-fields">
          <label>
            Price (£)
            <input type="text" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
          <label>
            Stock
            <input type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} />
          </label>
        </div>
        <button type="button" onClick={saveChanges} disabled={saving}>
          {saving ? "Saving..." : "Save changes"}
        </button>
        {message && <span role="status">{message}</span>}
      </div>
    </article>
  );
}

export default function ManageProductsPage() {
  const router = useRouter();
  const [access, setAccess] = useState("checking");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProducts() {
      try {
        const { data, error } =
          await supabase.auth.getSession();

        if (error || !data.session) {
          router.replace("/login");
          return;
        }

        const check = await fetch("/api/admin/check", {
          headers: {
            Authorization:
              `Bearer ${data.session.access_token}`,
          },
          cache: "no-store",
        });

        if (!check.ok || (await check.json()).admin !== true) {
          router.replace("/login");
          return;
        }

        if (!active) return;
        setAccess("allowed");

        const response = await fetch("/api/admin/products", {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load products.");
        }

        const result = await response.json();

        const items = Array.isArray(result)
          ? result
          : result.products;

        if (!Array.isArray(items)) {
          throw new Error("Unexpected product data.");
        }

        if (active) setProducts(items);
      } catch {
        if (active) {
          setAccess("allowed");
          setMessage("Unable to load products.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProducts();

    return () => {
      active = false;
    };
  }, [router]);

  function updateProduct(updated: Product) {
    setProducts((current) =>
      current.map((product) =>
        product.id === updated.id ? updated : product
      )
    );
  }

  if (access === "checking") {
    return <main className="desk"><p>Checking login...</p></main>;
  }

  if (access !== "allowed") return null;

  return (
    <main className="desk">
      <header className="desk-head">
        <div>
          <p className="desk-kicker">GrandmasterTCG</p>
          <h1>Shop cards</h1>
          <p>Shop cards, including ones that are no longer for sale. Set the stock to 0 to take a card off the market.</p>
        </div>
        <div className="desk-actions">
          <a href="/admin">Transactions</a>
          <a href="/admin/products/new">Add a card</a>
        </div>
      </header>

      {loading && <p className="desk-empty">Loading products...</p>}
      {message && <p className="desk-error" role="alert">{message}</p>}
      {!loading && !message && products.length === 0 && <p className="desk-empty">No products found.</p>}

      <section className="desk-table">
        {products.map((product) => (
          <ProductEditor key={product.id} product={product} onSaved={updateProduct} />
        ))}
      </section>
    </main>
  );
}
