import type { Metadata } from "next";
import { PostageRates } from "@/components/postage-rates";

export const metadata: Metadata = {
  title: "Terms and conditions | GrandmasterTCG"
};

export default function TermsPage() {
  return (
    <main className="terms">
      <a href="/">GrandmasterTCG</a>
      <h1>Terms and conditions</h1>
      <p>These terms cover buying and selling on grandmastertcg.co.uk. GrandmasterTCG runs the marketplace. Questions about an order, a listing, a refund, or your information go to <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>. Creating an account, listing a card, or paying for a card means you accept these terms and the <a href="/privacy">privacy notice</a>. Last updated 1 December 2026.</p>

      <h2>Who runs the shop</h2>
      <p>GrandmasterTCG is the trading name of the marketplace at grandmastertcg.co.uk. Orders, refunds and questions go to <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>. Cards sold under the name GrandmasterTCG are sold by the shop. Cards sold under a member’s display name are sold by that member. The owner’s legal name, postal address, and any company number or VAT number are shown in this section when the owner has supplied them.</p>

      <h2>The shop</h2>
      <p>GrandmasterTCG is a UK marketplace for trading cards. Members list their own cards, and some cards are sold by the shop itself. Each listing is one seller’s offer. If someone else lists the same card, both listings stay on the market with their own price, condition, photos and seller. The buyer chooses one listing. Game names and card names are trademarks of their owners.</p>

      <h2>Accounts</h2>
      <p>You need an account to buy or to list a card. You must be 18 or over to list a card. The display name on the account is the seller name buyers see. It is between 2 and 40 characters. The password is at least 8 characters. If the shop asks you to confirm your email, do that before you sign in. You can reset the password from the sign-in page. Keep your sign-in details to yourself.</p>
      <p>The shop can ask a seller for their name and address, and can pause new listings until that is given. Stripe may also ask a seller to confirm their identity before a payout. Selling, or arranging to sell, the same card away from the site to avoid the shop’s fee is not allowed.</p>
      <p>The shop can remove a listing, pause payouts, or suspend an account where a listing is misleading, a card is prohibited, a seller owes the shop money, or these terms are broken. The shop emails the reason, unless saying so would get in the way of a fraud check. You can ask the shop to look at that decision again by replying to the email.</p>

      <h2>Prices and payment</h2>
      <p>Prices are in pounds. The price on the listing is the card price. The shop chooses the postage, and the seller does not pick a size. Cards from the same seller are posted together and the buyer pays one postage charge for that seller. A Large Letter can be no more than 25mm thick. Up to 7 raw cards, each in a toploader, stay a Large Letter. An 8th raw card moves the parcel to a Small Parcel. Up to 2 graded cards stay a Large Letter. A 3rd graded card moves the parcel to a Small Parcel. Raw and graded cards in the same parcel are counted together, so 5 raw cards and 1 graded card are a Small Parcel. Separate raw cards are counted as toploaders. A bundle is several cards sold as one listing and posted as one sleeved stack, so a bundle of commons can stay a Large Letter. The buyer still pays one postage charge for that seller. If that seller’s cards are over £75, that parcel is sent Royal Mail Special Delivery Guaranteed by 1pm instead of tracked postage. A Large Letter under 100g is charged at the 100g price. A Small Parcel, or a parcel over 100g, is charged at the 500g price. That service aims to arrive the next working day by 1pm and includes cover up to £750. Cards over £750 add £3 for cover up to £1,000. Cards over £1,000 add £10 for cover up to £2,500. The postage the buyer paid is paid to that seller with the sale, minus their share of the card processing fee. Buying the label online matches the price the buyer paid. Paying at a Post Office for tracked postage costs more, and the seller pays that difference.</p>
      <p>The buyer pays the postage. The seller is not charged it. The postage the buyer pays is added to that seller’s payout, so the seller can buy the label. Buying from more than one seller means the buyer pays a separate postage charge for each seller. Two sellers means the buyer pays two postage charges. The £75 rule is worked out on each seller’s own cards. If one seller’s cards are over £75, the buyer pays Special Delivery for that parcel. The buyer pays tracked postage for another seller unless that seller’s own cards are also over £75.</p>
      <PostageRates />
      <p>GrandmasterTCG keeps 3.5% of the cards in a basket, once, and never more than £150 on that basket. The card prices are added together first, then the 3.5% is worked out. Two copies are part of that one total. Postage is not included. The buyer is not charged the 3.5% on top of the price. If the basket has cards from more than one seller, that one fee is split by each seller’s share of the card prices.</p>
      <p>The seller also pays the card processing fee Stripe charges on the payment. That fee is Stripe’s real charge for the buyer’s card, not a fixed rate set by the shop. If the basket includes cards from more than one seller, the card fee is split by each seller’s share of the order, including that seller’s postage. A seller’s payout is the card prices, minus that seller’s share of the 3.5% on the basket, plus the one postage charge for their parcel, minus that seller’s share of the card fee. The amount for one card, before the card fee, is shown when the seller sets the price, as if that card were the only one in the basket. The card fee is shown on the sale after the buyer has paid.</p>
      <p>Stripe takes the payment and asks for a billing address and a UK delivery address. The shop only posts to the United Kingdom. If you leave checkout before you pay, the shop does not take the money. Sample cards shown before live stock loads cannot be bought. If a card is no longer in stock in the quantity you chose, checkout stops. If two buyers pay for the last copy, the later parcel is refunded to the card that paid and the seller is not paid for it.</p>

      <h2>One payment, separate parcels</h2>
      <p>Cards from different sellers in the same basket are paid for together, then split into one parcel per seller. The buyer pays postage separately for each seller. Each parcel has its own tracking number, its own delivery, and its own payout. A problem with one parcel does not by itself change the others.</p>

      <h2>Selling a card</h2>
      <p>You are not paid when the buyer checks out. The money stays with the shop’s Stripe account until an hour after the buyer presses “I received this”, or until 2 days after the courier shows the parcel was delivered, or until the shop approves the payout after checking a parcel that has no delivery scan. The buyer can undo that confirmation during the hour. A tracking number on its own does not start the payout. If the courier still has not shown the parcel delivered 7 days after you added tracking, the shop emails the buyer once. You must connect a Stripe payout account from your account page before a payout can be sent. If you never connect Stripe, the payout waits until the account is ready. Stripe emails the buyer a receipt. The sale shows on your account as soon as the payment is confirmed, and the shop emails you the cards and the delivery address. If the tracking number is still missing after 3 days, the shop emails you again. You have until 5 days after payment to add it. After that the buyer is refunded and you are not paid.</p>
      <p>A dispute or a refund request made before you are paid stops the payout. The shop reads the message. If the shop agrees, Stripe refunds the buyer for that parcel and you are not paid. If the shop decides the card was as listed, the request is closed and the normal payout rule applies.</p>
      <p>If the buyer is refunded, or the card payment is charged back, after you have been paid, you must repay the shop the amount of that parcel that was paid to you, where the law allows. That includes the card prices and postage paid to you for that parcel. The shop can also recover a chargeback cost Stripe charges the shop for that payment. The shop can take the amount from a later payout, hold payouts while it is unpaid, and suspend selling until it is paid. The shop can do this while it looks into fraud.</p>
      <p>You can change the price of a listing from your account while it is still unsold. On a raw card you can also change the condition and how many copies are for sale. The photos stay as they were. You can close a listing from your account while it is still unsold. A card that has already been paid for must still be posted. GrandmasterTCG can remove a listing that is misleading, not available, or breaks these terms.</p>

      <h2>Seller payments and delivery confirmation</h2>
      <p>Seller payments may be released following confirmation of delivery and expiry of the applicable marketplace dispute period.</p>
      <p>Where delivery cannot be confirmed, or where a dispute has been raised, GrandmasterTCG may delay the release of payment for a reasonable period while investigating the transaction, subject to applicable law and payment provider requirements.</p>
      <p>A buyer’s failure to respond to a communication does not automatically constitute confirmation of delivery.</p>
      <p>The release of payment to a seller does not affect any statutory rights available to the buyer.</p>

      <h2>What the listing must say</h2>
      <p>You can list any game on the sell form. Pokémon can be English, Japanese, Chinese, Korean, French or German. Magic: The Gathering, Yu-Gi-Oh!, One Piece, Lorcana, Digimon, Dragon Ball Super, Weiss Schwarz, Union Arena, Cardfight!! Vanguard, Battle Spirits Saga, Shadowverse, Hololive and Palworld can be English or Japanese. The name, set, number, rarity, condition and price must describe the card you are sending. A raw card uses Near Mint (NM), Lightly Played (LP), Moderately Played (MP), Heavily Played (HP) or Damaged (DMG). A Pokémon card, raw or graded, can also be Off Centre (OC) or a Misprint/Error card. A graded card uses PSA, BGS, CGC, ACE, SGC, TAG or Other, plus the grade, and the certificate number from the slab if it has one. A graded card is one slab, so the quantity is one. Do not mark a raw card as graded. Stock on a raw card is from 1 to 99. The price must be more than zero.</p>
      <p>A raw condition means the following. Near Mint (NM) looks unplayed and may have only a tiny flaw. Lightly Played (LP) has light wear. Moderately Played (MP) has clear wear. Heavily Played (HP) has heavy wear. Damaged (DMG) has serious damage, such as a crease, a tear, or writing. The photos should show the wear you are describing.</p>
      <p>Every listing needs a photo of the front and a photo of the back. The photos must be of the card in the listing, as a JPG, PNG or WebP under 4 MB each. By uploading them you allow the shop to show them on the listing and on the buyer’s order for as long as that listing or order needs them. You may list only cards you are allowed to sell.</p>

      <h2>Cards you must not list</h2>
      <p>Do not list a counterfeit or fake card, a card that has been altered or restored unless the listing says so in full, a fake grading certificate or a fake slab, a stolen card, a proxy, or photos that are not of the card for sale. The shop can remove the listing, suspend the account, look into suspected fraud, and hold a related payout where that is justified.</p>

      <h2>Posting the card</h2>
      <p>After the buyer pays, your account shows the UK address for that parcel, and the cards in it. Post only those cards. The buyer does not see that address on the tracking page. Add a tracking number within 5 days of the payment. You cannot mark a parcel posted without a tracking number. If those 5 days pass with no tracking number, the buyer is refunded for that parcel and you are not paid. Adding a tracking number before the refund is sent still lets the normal payout rule apply. The couriers on the form are Royal Mail, Parcelforce, Evri, DPD, UPS, DHL, FedEx and Other. The number has to be the one for that parcel.</p>
      <p>Once the number is saved, you and the buyer can both open that parcel and follow where it is. Scans appear after the courier posts them, so a new number can stay blank for a while. You can also open the courier’s own tracker from that page.</p>

      <h2>Private sellers and business sellers</h2>
      <p>Every member listing says whether the seller is a private seller or a business. A private seller is selling their own card and is not selling in the course of a business. A business seller is selling as a business. The shop’s own cards are business sales. A seller chooses this when they list the card, and they can change it while the listing is still for sale. Choosing “private” does not make a seller private if they are in fact selling as a business. What the seller actually does decides that. The shop can treat a seller as a business, and can ask them to correct the listing, where their selling shows they are trading. A business seller puts their legal name, postal address and contact email on the listing. A buyer can read those before they pay. A display name on its own is not enough.</p>

      <h2>Cancelling a business sale</h2>
      <p>When you buy from a business seller, or from GrandmasterTCG, you can cancel for any reason within 14 days after the day the parcel arrives. Email <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a>. You can also use the refund button on your account while the seller has not yet been paid. You then have 14 days after telling the shop to send the card back. Taking the card out of its sleeve to check it is not, by itself, a reason to refuse the return. You pay the return postage, unless the card was not as listed. The price of that parcel is refunded to the card that paid, including the postage, the shop’s fee and that parcel’s share of the card fee, within 14 days of the shop receiving the card back, or within 14 days of you showing you have sent it back, whichever is sooner. A model cancellation form is at the bottom of these terms. You do not have to use that form.</p>
      <p>A card from a business seller, or from GrandmasterTCG, that is faulty, not as listed, or not as described can also be rejected within 30 days after delivery. Other legal remedies can still apply after those 30 days. A private sale does not include the 14-day right to cancel for any reason. The card still has to match the listing. Email the shop if it does not.</p>

      <h2>Inspection and condition of returned goods</h2>
      <p>Consumers purchasing from business sellers are entitled to reasonably inspect goods to establish their nature, characteristics and condition.</p>
      <p>Where handling exceeds what is reasonably necessary and results in a reduction in the value of the goods, the business seller may make a proportionate deduction from the refund where permitted by law.</p>
      <p>This does not restrict a consumer’s statutory rights in relation to faulty, counterfeit, damaged or misdescribed goods.</p>

      <h2>Buying a card</h2>
      <p>When the seller adds tracking, the shop emails you the number and it appears on your account. Press “I received this” only when that parcel has arrived and matches the listing. You can undo that for an hour. The seller is paid after the hour. If you do nothing after a delivery scan, the seller is paid 2 days after the courier shows the parcel was delivered. The shop emails you when that delivery scan appears. If the courier still has not shown a delivery 7 days after the tracking number was added, the shop emails you once. Confirm the parcel if it has, or open a dispute if it has not.</p>
      <p>Open a dispute or request a refund from your account if the parcel is missing, damaged, or not the card you bought, and do it before the seller is paid. Say what went wrong. The message has to be long enough to explain the problem. That holds the payout while the shop looks at it, and the shop is emailed about the request. You cannot press “I received this” while a dispute or refund request is open. If the shop refunds the parcel, the money for that seller’s cards goes back to the card that paid, including the postage, the shop’s fee and that parcel’s share of the card fee. If the shop closes the request, the normal payout rule applies.</p>
      <p>The marketplace deadlines for holding a payout are separate from a buyer’s statutory rights. If the seller has already been paid, email <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a> to use a legal right to cancel, reject a faulty or misdescribed card, or ask for another remedy the law gives. The account button that holds a payout is only available before the seller is paid. The email address works after that.</p>

      <h2>The shop’s own cards</h2>
      <p>Some cards are sold by GrandmasterTCG rather than another member. Those sales still need tracking. The payment stays with the shop, because there is no separate seller to pay. A dispute or refund request on a shop parcel is handled in the same way. On a card the shop itself sells, the shop remains responsible to the buyer until the buyer receives the card. A late, missing, or damaged shop parcel is dealt with by the shop, including any claim with the courier.</p>

      <h2>Lost or damaged parcels from a member</h2>
      <p>A member is the seller of their own card. That seller is responsible for the listing, the photos, the condition, the card they post, and sending it to the address on the order. The shop is not the seller of a member’s card. If a member’s parcel is late, missing, or damaged, email the shop or open a dispute before the seller is paid. The shop can hold the payout and refund the buyer where the terms or the law call for it. The seller deals with their courier about compensation for a parcel they posted, and must help the shop with that claim. After the seller has been paid, email the shop. The shop can still look at a legal right and can recover the refund from the seller as these terms describe.</p>

      <h2>What is outside the shop’s control</h2>
      <p>The shop is not responsible for something it does not control. That includes Royal Mail or another courier changing a price, a service, or a delivery time. It includes the website, email, or Stripe being unavailable for a reason outside the shop. It includes the value of a card going up or down after a sale. It includes a game name or a card name, which belongs to its owner. For a member’s sale, a courier delay or a missing scan is first the seller’s parcel, as the section above describes. It is not an excuse for a card the shop itself sold.</p>
      <p>The shop is also not responsible for a loss that follows on from one of those things, such as a missed event or a card being worth less later. Where the law allows a limit, the shop’s own responsibility for a member’s sale is limited to the amount that buyer paid the shop for that parcel.</p>
      <p>This does not remove a refund the terms already give. A parcel with no tracking in 5 days, a card that sold out, or a refund the shop agrees after a dispute still goes back to the buyer. It does not remove a buyer’s rights against a business seller, or against GrandmasterTCG on a card the shop itself sold, including a right to cancel, a right to reject faulty or misdescribed goods, or another remedy the law gives. It does not remove liability for death or personal injury caused by negligence, or for fraud. A term cannot take away a right that the law does not allow the shop to take away.</p>

      <h2>Tax</h2>
      <p>Sellers are responsible for their own tax. The shop may have to collect seller details and report qualifying sales to HMRC under the rules for digital platforms. If the shop asks for that information, the seller must provide it. The shop does not give tax advice.</p>

      <h2>Changes to these terms</h2>
      <p>The notice is published on this page. A seller can close an unsold listing from their account before the change applies. Listing or buying after the date the change applies means you accept the terms as updated.</p>

      <h2>Changes to fees and terms</h2>
      <p>GrandmasterTCG will ordinarily provide at least 30 days’ advance written notice of material changes to seller fees or contractual terms, or longer where required by law.</p>
      <p>Sellers may withdraw their listings or terminate their agreement before the changes take effect, subject to outstanding contractual obligations.</p>
      <p>Changes to fees will not apply retrospectively to completed transactions.</p>
      <p>Shorter notice periods may apply where expressly permitted by applicable law.</p>

      <h2>Complaints</h2>
      <p>Email <a href="mailto:orders@grandmastertcg.co.uk">orders@grandmastertcg.co.uk</a> with the order, what went wrong, and what you want the shop to do. The shop will read it and reply. If you disagree with the decision, reply and ask for it to be looked at again. That process does not replace a right the law gives you against a business seller or against the shop.</p>

      <h2>Cancellation form</h2>
      <p>You can cancel a purchase from a business seller, or from GrandmasterTCG, by email. You may use this form, but you do not have to.</p>
      <p>To GrandmasterTCG, orders@grandmastertcg.co.uk. I give notice that I cancel my contract for the supply of the following goods: [the cards and the order reference]. Ordered on [date]. Received on [date]. Name, address, and email. Date.</p>

      <h2>What the shop keeps</h2>
      <p>The shop keeps your display name, email, listings, photos, orders, tracking numbers, and the UK delivery name and address Stripe collects. That address is shown to the seller of the parcel so they can post it, and to the shop when the shop is the seller. The seller’s sale email includes that address so they can post the card. Stripe handles the card payment and emails the buyer a receipt. The shop does not show your card number on the account page.</p>

      <p>These terms are governed by the laws of England and Wales.</p>
    </main>
  );
}
