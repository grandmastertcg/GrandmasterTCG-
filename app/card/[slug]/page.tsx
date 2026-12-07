import type { Metadata } from "next";
import { supabaseAdmin } from "@/lib/supabase";
import { CardScreen } from "./card-screen";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const card = await supabaseAdmin().from("catalogue_cards").select("name,set_name,game").eq("slug", slug).maybeSingle();
    if (card.data) {
      return { title: `${card.data.name} · ${card.data.set_name} | GrandmasterTCG`, description: `Compare ${card.data.game} listings for ${card.data.name} from ${card.data.set_name}.` };
    }
  } catch {
    // The page still explains when the catalogue cannot be loaded.
  }
  return { title: "Card | GrandmasterTCG" };
}

export default async function CardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CardScreen slug={slug} />;
}
