import type { Metadata } from "next";
import { ShopFrame } from "@/components/shop-frame";
import { COMMERCIAL_TRADING_CLOSED_MESSAGE, COMMERCIAL_TRADING_OPEN } from "@/lib/trading";
import { SEALED_TRADING_CLOSED_MESSAGE, SEALED_TRADING_OPEN } from "@/lib/sealed";

export const metadata: Metadata = {
  title: "Support centre | GrandmasterTCG",
  description: "Buying, selling, orders, postage, refunds and account help for GrandmasterTCG. Commercial trading and sealed sales stay closed until a separate approval.",
  alternates: { canonical: "/support" },
  robots: { index: true, follow: true }
};

export default function SupportPage() {
  return (
    <ShopFrame>
      <article className="terms support-page">
        <h1>Support centre</h1>
        <p>This page gathers the help that already exists on GrandmasterTCG. It does not replace the <a href="/terms">terms</a> or the <a href="/privacy">privacy notice</a>. A solicitor still needs to confirm the legal pages.</p>
        {!COMMERCIAL_TRADING_OPEN ? <p className="mk-banner" role="status">{COMMERCIAL_TRADING_CLOSED_MESSAGE}</p> : null}
        {!SEALED_TRADING_OPEN ? <p className="mk-banner" role="status">{SEALED_TRADING_CLOSED_MESSAGE}</p> : null}

        <h2>Contact</h2>
        <p>Customer support is <a href="mailto:support@grandmastertcg.co.uk">support@grandmastertcg.co.uk</a>. Order, refund and cancellation mail stays at <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>. Account confirmation and password reset come from <a href="mailto:accounts@grandmastertcg.co.uk">accounts@grandmastertcg.co.uk</a>. Company details are on the <a href="/contact">contact</a> page.</p>

        <h2>Buying</h2>
        <p>Search the <a href="/">market</a> by game, set, condition, language and price. Open a listing to read the seller, stock, postage and photographs. While commercial trading is closed, listings can be compared and cannot be bought.</p>
        <p>A wishlist entry is saved in your collection. It is not added to the basket. Saved searches stay on this device.</p>

        <h2>Selling</h2>
        <p>Sign in to <a href="/account">your account</a> to list a card, manage inventory, or upload a spreadsheet. Read the <a href="/fees">fees</a> before you list. The shop keeps 3.5% of the card prices, up to £150, and does not add that fee on top. Postage is separate.</p>
        <p>A private seller and a business seller are labelled on the listing. A business seller shows the legal name, postal address and contact email.</p>

        <h2>Orders and postage</h2>
        <p>When buying is open, each seller is one parcel. Postage is charged once for that seller. The seller has 5 days to add a tracking number. If they do not, the buyer is refunded. Tracked parcels are confirmed from the order page.</p>
        <p>Order questions go to <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>.</p>

        <h2>Refunds, cancellations and disputes</h2>
        <p>A business sale can be cancelled for 14 days after the parcel arrives. A private sale does not have that cancellation right. The card still has to match the listing. A missing delivery scan does not pay the seller.</p>
        <p>Refund and cancellation requests go to <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>. The terms describe the current process. This page does not add a new returns address.</p>

        <h2>Sealed products</h2>
        <p>The <a href="/sealed">sealed catalogue</a> can be browsed. Sealed selling and buying stay closed until a separate approval. Catalogue pages are not an offer to sell.</p>

        <h2>Messages, offers and reviews</h2>
        <p>Signed-in members can message a seller from a listing, send an offer when offers are open, and leave a verified review after a paid parcel arrives. Reviews are on the <a href="/account/reviews">reviews</a> page. Choose the completed order before you save the review.</p>

        <h2>Account and sign-in</h2>
        <p>Create an account on <a href="/signup">sign up</a>, or <a href="/login">sign in</a>. Password reset mail comes from accounts@. Authenticator setup is on the <a href="/account/security">account security</a> page.</p>
      </article>
    </ShopFrame>
  );
}
