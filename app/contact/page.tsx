import type { Metadata } from "next";
import { CompanyDetails } from "@/components/company-details";
import { ThemeToggle } from "@/components/site-chrome";

export const metadata: Metadata = {
  title: "Contact | GrandmasterTCG",
  description: "The company that operates GrandmasterTCG, and its registered office.",
  alternates: { canonical: "/contact" }
};

export default function ContactPage() {
  return (
    <main className="terms">
      <div className="page-tools"><ThemeToggle /></div>
      <a href="/">GrandmasterTCG</a>
      <h1>Contact</h1>
      <CompanyDetails />
      <p>Customer support is <a href="mailto:support@grandmastertcg.co.uk">support@grandmastertcg.co.uk</a>. Order, refund, and cancellation mail stays at <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>. Account confirmation and password reset come from <a href="mailto:accounts@grandmastertcg.co.uk">accounts@grandmastertcg.co.uk</a>. The <a href="/terms">terms</a> and the <a href="/privacy">privacy notice</a> say which address to use.</p>
    </main>
  );
}
