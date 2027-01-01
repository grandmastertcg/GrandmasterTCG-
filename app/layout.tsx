import type { Metadata, Viewport } from "next";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/dm-sans/latin-800.css";
import "@fontsource/space-grotesk/latin-700.css";
import "./globals.css";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo";
import { siteOrigin } from "@/lib/indexing";

const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  applicationName: "GrandmasterTCG",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
  openGraph: { siteName: "GrandmasterTCG", locale: "en_GB", type: "website", images: [{ url: "/icon.svg", alt: "GrandmasterTCG" }] },
  twitter: { card: "summary", title: HOME_TITLE, description: HOME_DESCRIPTION },
  ...(googleVerification ? { verification: { google: googleVerification } } : {})
};

export const viewport: Viewport = {
  themeColor: "#0B0D10",
  colorScheme: "normal",
  viewportFit: "cover"
};

const themeBoot = `(function(){try{var light=localStorage.getItem("gmtcg-theme")==="light";if(light)document.documentElement.dataset.theme="light";var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",light?"#f4f0e6":"#0B0D10");}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
        {children}
      </body>
    </html>
  );
}
