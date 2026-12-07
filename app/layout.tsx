import type { Metadata, Viewport } from "next";
import { DM_Sans, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo";
import { siteOrigin } from "@/lib/indexing";

const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "700", "800"], variable: "--font-dm", display: "swap" });
const display = Space_Grotesk({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-display", display: "swap" });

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
  return <html lang="en-GB" className={`${dmSans.variable} ${display.variable}`}><body>{children}</body></html>;
}
