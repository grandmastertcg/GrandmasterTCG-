import type { Metadata } from "next";
import { AdminGate } from "@/components/admin-gate";
import { ThemeToggle } from "@/components/site-chrome";

export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="page-tools"><ThemeToggle /></div>
      <AdminGate>{children}</AdminGate>
    </>
  );
}
