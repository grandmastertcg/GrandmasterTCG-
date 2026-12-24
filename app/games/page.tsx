import type { Metadata } from "next";
import { Breadcrumbs, ShopFrame } from "@/components/shop-frame";
import { loadDirectory } from "@/lib/public-market";
import { HOME_DESCRIPTION } from "@/lib/seo";
import { COMMERCIAL_TRADING_OPEN } from "@/lib/trading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const directory = await loadDirectory();
  return {
    title: COMMERCIAL_TRADING_OPEN ? "Trading card games for sale in the UK | GrandmasterTCG" : "Trading card games listed in the UK | GrandmasterTCG",
    description: HOME_DESCRIPTION,
    alternates: { canonical: "/games" },
    robots: { index: directory.games.length > 0, follow: true }
  };
}

const SUPPORTED = "Pokémon, Magic: The Gathering, Yu-Gi-Oh!, One Piece, Disney Lorcana, sports cards, graded cards and sealed products";

export default async function GamesPage() {
  const directory = await loadDirectory();
  return (
    <ShopFrame>
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Games" }]} />
      <h1>Trading card games</h1>
      <p>GrandmasterTCG is a UK marketplace for {SUPPORTED}. Categories appear here when a seller has a card in stock.</p>
      {directory.games.length === 0 ? <p>No games have cards in stock yet.</p> : (
        <ul>
          {directory.games.map((game) => (
            <li key={game.slug}><a href={game.href}>{game.name}</a> · {game.count} {game.count === 1 ? "listing" : "listings"}</li>
          ))}
        </ul>
      )}
      {directory.graded > 0 ? <p><a href="/browse/graded">Graded cards</a> · {directory.graded}</p> : null}
      <p><a href="/sealed">Sealed products</a></p>
      {directory.sealed > 0 ? <p><a href="/browse/sealed">Sealed listings in the card market</a> · {directory.sealed}</p> : null}
      {directory.sports > 0 ? <p><a href="/browse/sports">Sports cards</a> · {directory.sports}</p> : null}
    </ShopFrame>
  );
}
