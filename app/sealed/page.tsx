import type { Metadata } from "next";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { SALE_GAMES } from "@/lib/catalog";
import { SEALED_KINDS, SEALED_TRADING_CLOSED_MESSAGE, SEALED_TRADING_OPEN } from "@/lib/sealed";
import { searchSealedProducts } from "@/lib/sealed-store";
import { SealedMarket } from "@/app/sealed/sealed-market";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sealed trading card products | GrandmasterTCG",
  description: "Browse the sealed booster pack, box, deck, tin and case catalogue on GrandmasterTCG. Sealed products are not for sale while sealed trading stays closed. Each product is separate from individual card printings.",
  alternates: { canonical: "/sealed" },
  robots: { index: true, follow: true }
};

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export default async function SealedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters = {
    q: one(params.q),
    game: one(params.game),
    kind: one(params.kind),
    language: one(params.language),
    sort: one(params.sort) || "name"
  };
  const loaded = await searchSealedProducts(filters).catch(() => ({ ready: false, products: [] }));
  return (
    <ShopFrame>
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Sealed products" }]} />
      <h1>Sealed products</h1>
      <p>Booster packs, booster boxes, Elite Trainer Boxes, bundles, collection boxes, tins, blisters, decks, displays and sealed cases. A sealed product stays separate from an individual card printing. The catalogue starts empty and grows only when a seller proposes a product and the shop approves it.</p>
      {!SEALED_TRADING_OPEN ? <p className="mk-banner" role="status">{SEALED_TRADING_CLOSED_MESSAGE}</p> : null}
      {loaded.ready ? null : <p>The sealed catalogue is not installed on this database yet. No products are shown.</p>}
      <SealedMarket filters={filters} products={loaded.products} games={[...SALE_GAMES]} kinds={[...SEALED_KINDS]} />
    </ShopFrame>
  );
}
