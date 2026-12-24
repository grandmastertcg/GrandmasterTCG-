export function siteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return (configured || "https://grandmastertcg.co.uk").replace(/\/$/, "");
}

export const PRIVATE_PATHS = ["/account", "/admin", "/login", "/signup", "/reset-password"] as const;

export const PUBLIC_PATHS = ["/", "/terms", "/privacy", "/contact", "/support", "/fees", "/sealed"] as const;

export function robotsPolicy(origin: string) {
  const site = origin.replace(/\/$/, "");
  // Google has to crawl a URL to see its noindex tag. Disallowing login,
  // account, or admin pages would hide that tag, so those pages are not
  // blocked here. Account and admin data stay behind sign-in. Styles,
  // scripts, card pages, listing pages, and game pages stay crawlable.
  return {
    rules: {
      userAgent: "*",
      allow: "/"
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
