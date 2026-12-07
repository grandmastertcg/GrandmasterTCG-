import { loadSitemapModelOrStatic, renderSitemapIndex, renderSitemapPart, sitemapResponse } from "@/lib/sitemap-document";

export const revalidate = 3600;

export async function GET() {
  try {
    const { model } = await loadSitemapModelOrStatic();
    const body = model.parts.length > 1 ? renderSitemapIndex(model) : renderSitemapPart(model, 0);
    return sitemapResponse(body ?? "");
  } catch (error) {
    console.error("SITEMAP ERROR", error instanceof Error ? error.message : "unknown");
    return sitemapResponse("Sitemap unavailable", 500);
  }
}
