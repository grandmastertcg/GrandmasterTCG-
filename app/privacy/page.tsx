import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy notice | GrandmasterTCG",
  description: "What GrandmasterTCG keeps about accounts, orders and listings, and how to ask about it.",
  alternates: { canonical: "/privacy" }
};

export default function PrivacyPage() {
  return (
    <main className="terms">
      <a href="/">GrandmasterTCG</a>
      <h1>Privacy notice</h1>
      <p>GrandmasterTCG runs the marketplace at grandmastertcg.co.uk. This notice says what the shop keeps, why, and how to ask about it. Last updated 2 December 2026. The <a href="/terms">terms and conditions</a> explain the buying and selling rules. Questions go to <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>.</p>

      <h2>What the shop keeps</h2>
      <p>When you create an account, the shop keeps your email, password through the sign-in service, and the display name buyers see. When you buy a card, Stripe collects the card payment, a billing address, and a UK delivery name and address. The shop keeps the order, the cards in it, the delivery name and address, and the emails it sends about that order. The shop does not keep your card number.</p>
      <p>When you sell a card, the shop keeps the listing, the front and back photos, the price, the condition, and any grader, grade and certificate number you enter. If you sell as a business, the shop also keeps the legal name, postal address and contact email you enter for that listing. Stripe keeps the payout account you connect. When a buyer pays, the shop shows that seller the delivery name and address so the card can be posted, and keeps the tracking number, courier scans, and payout record.</p>
      <p>The shop also keeps dispute and refund messages, and a record of whether a parcel was posted, delivered, refunded, or paid out.</p>

      <h2>Why</h2>
      <p>The shop uses this information to run your account, take payment, show the seller where to post, pay the seller, refund a parcel, and email you about the order. That use is needed for the contract with you. The shop also keeps records where the law requires them, including tax and accounting records, and where it has to report qualifying seller sales to HMRC. The shop uses order and account records to look into fraud, disputes and unpaid amounts owed to the shop. That is a legitimate interest in running a marketplace, and it is limited to what that job needs. Stripe processes the card payment and seller payouts. The shop emails from orders@grandmastertcg.co.uk.</p>

      <h2>Who else sees it</h2>
      <p>The seller of a parcel sees the buyer’s delivery name and address, and the cards to post. The buyer sees the seller’s display name, whether they are a private seller or a business, the listing, and the tracking number. On a business listing, the buyer also sees that seller’s legal name, postal address and contact email before paying. Shop admin can see orders, disputes, and refunds. The shop does not sell this information. If the shop must report a seller to HMRC, it uses the seller details that report requires.</p>
      <p>Stripe takes the card payment and pays sellers. Supabase stores the accounts, listings, photos and orders. Resend sends the order emails. Vercel hosts the website. Those companies process the information for the shop. Some of them store it outside the United Kingdom. Where they do, the shop relies on the safeguards those providers put in place for UK data, such as a UK transfer agreement.</p>

      <h2>How long it is kept</h2>
      <p>Account, order, payout, and listing records are kept while the shop needs them to complete the sale, handle a dispute, and keep its accounting records. Order and payout records are kept for at least six years where tax law requires that. Photos stay with the listing until the listing is removed. A record that is still needed for an open order, a refund, a chargeback, or those accounts is not deleted early.</p>

      <h2>Cookies and the sign-in session</h2>
      <p>The shop does not use advertising or analytics cookies. Signing in stores a session in your browser so you can stay signed in. Stripe’s checkout is on Stripe’s own pages and uses Stripe’s cookies for the payment. You can clear the session by signing out.</p>

      <h2>Your choices</h2>
      <p>You can ask what the shop holds about you, ask for a correction, ask for a copy of the information the law lets you take with you, ask the shop to limit or stop a use, or ask for deletion where the shop does not still need the record for an open order, a refund, or its accounts. Write to <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>. You can also complain to the Information Commissioner’s Office at ico.org.uk.</p>
    </main>
  );
}
