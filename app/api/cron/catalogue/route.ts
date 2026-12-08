import { NextRequest, NextResponse } from "next/server";
import { SCRYFALL_CATALOGUE_USE_PERMITTED } from "@/lib/scryfall";
import { importScryfallBatch } from "@/lib/scryfall-import";
import { importTcgdexBatch } from "@/lib/tcgdex-import";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const bearer = Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
  if (!bearer) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const pokemon = await importTcgdexBatch();
  if (!SCRYFALL_CATALOGUE_USE_PERMITTED) return NextResponse.json(pokemon);
  const magic = pokemon.error && /already running|paused/.test(pokemon.error)
    ? { ready: true, done: false, imported: 0, saved: 0, setsDone: 0, setsTotal: 0, error: pokemon.error }
    : await importScryfallBatch();
  return NextResponse.json({ ...pokemon, magic, imported: pokemon.imported + magic.imported });
}
