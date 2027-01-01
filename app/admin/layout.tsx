import type { Metadata } from "next";
import { AdminGate } from "@/components/admin-gate";
import { BottomNav, ThemeToggle } from "@/components/site-chrome";
import { SkipLink } from "@/components/skip-link";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shop-shell">
      <SkipLink />
      <div className="page-tools"><ThemeToggle /></div>
      <div id="content" tabIndex={-1}>
        <AdminGate>{children}</AdminGate>
      </div>
      <BottomNav />
    </div>
  );
}
