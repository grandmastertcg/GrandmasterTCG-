import { loadSitemapModelOrStatic, renderSitemapPart, sitemapResponse } from "@/lib/sitemap-document";

export const revalidate = 3600;

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const id = Number((await context.params).id.replace(/\.xml$/, ""));
  if (!Number.isInteger(id) || id < 0) return sitemapResponse("Sitemap unavailable", 404);
  try {
    const { model } = await loadSitemapModelOrStatic();
    const body = renderSitemapPart(model, id);
    if (!body) return sitemapResponse("Sitemap unavailable", 404);
    return sitemapResponse(body);
  } catch (error) {
    console.error("SITEMAP ERROR", error instanceof Error ? error.message : "unknown");
    return sitemapResponse("Sitemap unavailable", 500);
  }
}
