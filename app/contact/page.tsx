import type { Metadata } from "next";
import { CompanyDetails } from "@/components/company-details";
import { ShopFrame } from "@/components/shop-frame";

export const metadata: Metadata = {
  title: "Contact | GrandmasterTCG",
  description: "The company that operates GrandmasterTCG, and its registered office.",
  alternates: { canonical: "/contact" }
};

export default function ContactPage() {
  return (
    <ShopFrame>
    <div className="terms">
      <h1>Contact</h1>
      <CompanyDetails />
      <p>Guides for buying, selling, orders, postage, refunds and accounts are in the <a href="/support">support centre</a>.</p>
      <p>Customer support is <a href="mailto:support@grandmastertcg.co.uk">support@grandmastertcg.co.uk</a>. Order, refund, and cancellation mail stays at <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>. Account confirmation and password reset come from <a href="mailto:accounts@grandmastertcg.co.uk">accounts@grandmastertcg.co.uk</a>. The <a href="/terms">terms</a> and the <a href="/privacy">privacy notice</a> say which address to use.</p>
    </div>
    </ShopFrame>
  );
}
