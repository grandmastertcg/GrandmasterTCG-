import type { Metadata } from "next";
import { ThemeToggle } from "@/components/site-chrome";
import { SkipLink } from "@/components/skip-link";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SkipLink />
      <div className="page-tools"><ThemeToggle /></div>
      <div id="content" tabIndex={-1}>{children}</div>
    </>
  );
}
