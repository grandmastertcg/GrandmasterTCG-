import type { Metadata } from "next";
import { ThemeToggle } from "@/components/site-chrome";

export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="page-tools"><ThemeToggle /></div>
      {children}
    </>
  );
}
