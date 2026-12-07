import type { Metadata, Viewport } from "next";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/dm-sans/latin-800.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/space-grotesk/latin-700.css";
import "./globals.css";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo";
import { siteOrigin } from "@/lib/indexing";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  applicationName: "GrandmasterTCG",
  openGraph: { siteName: "GrandmasterTCG", locale: "en_GB", type: "website" }
};

export const viewport: Viewport = {
  themeColor: "#102033",
  colorScheme: "light"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-GB"><body>{children}</body></html>;
}
