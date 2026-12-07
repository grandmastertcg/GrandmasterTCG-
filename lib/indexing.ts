export function siteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return (configured || "https://grandmastertcg.co.uk").replace(/\/$/, "");
}

export const PRIVATE_PATHS = ["/account", "/admin", "/login", "/signup", "/reset-password"] as const;

export const PUBLIC_PATHS = ["/", "/terms", "/privacy"] as const;

export function robotsPolicy(origin: string) {
  const site = origin.replace(/\/$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [...PRIVATE_PATHS]
    },
    sitemap: `${site}/sitemap.xml`
  };
}

export function publicSitemap(origin: string, cardPaths: string[]) {
  const site = origin.replace(/\/$/, "");
  const paths = [...PUBLIC_PATHS, ...cardPaths.filter((path) => path.startsWith("/card/"))];
  return [...new Set(paths)].map((path) => ({
    url: `${site}${path === "/" ? "" : path}`,
    changeFrequency: path.startsWith("/card/") ? "daily" as const : "weekly" as const
  }));
}
