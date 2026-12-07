import type { MetadataRoute } from "next";
import { publicSitemap, siteOrigin } from "@/lib/indexing";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let cards: string[] = [];
  try {
    const db = supabaseAdmin();
    const withRetired = await db.from("catalogue_cards").select("slug").is("retired_at", null).limit(50000);
    const loaded = withRetired.error && /retired_at/.test(withRetired.error.message)
      ? await db.from("catalogue_cards").select("slug").limit(50000)
      : withRetired;
    if (!loaded.error) {
      cards = (loaded.data ?? []).flatMap((row) => (typeof row.slug === "string" && row.slug ? [`/card/${row.slug}`] : []));
    }
  } catch {
    cards = [];
  }
  return publicSitemap(siteOrigin(), cards);
}
