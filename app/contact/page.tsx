import type { Metadata } from "next";
import { CompanyDetails } from "@/components/company-details";

export const metadata: Metadata = {
  title: "Contact | GrandmasterTCG",
  description: "The company that operates GrandmasterTCG, and its registered office.",
  alternates: { canonical: "/contact" }
};

export default function ContactPage() {
  return (
    <main className="terms">
      <a href="/">GrandmasterTCG</a>
      <h1>Contact</h1>
      <CompanyDetails />
      <p>There is no separate customer-support email on this page. Messages about an order, a refund, a cancellation, or your information stay with the addresses already named in the <a href="/terms">terms</a> and the <a href="/privacy">privacy notice</a>.</p>
    </main>
  );
}
