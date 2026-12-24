import { reputationSummary } from "@/lib/trust";
import { sellerKindLabel } from "@/lib/seller-classification";

export function SellerReputation({
  stars,
  completedSales,
  business,
  kind,
  memberSince,
  paidParcels,
  dispatchedParcels,
  reviews
}: {
  stars: number[];
  completedSales: number;
  business: boolean;
  kind?: "private" | "business" | "unresolved";
  memberSince: string | null;
  paidParcels: number;
  dispatchedParcels: number;
  reviews: { buyerName: string; stars: number; body: string; condition: string; packaging: string; delivery: string; communication: string; response: string; createdAt: string }[];
}) {
  const summary = reputationSummary({ stars, completedSales, business, memberSince, paidParcels, dispatchedParcels });
  const since = summary.memberSince ? new Date(summary.memberSince).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  return (
    <section className="mk-steps">
      <h2>{summary.newSeller ? "No reviews yet" : "Verified purchase reviews"}</h2>
      <p>{sellerKindLabel(kind ?? (summary.business ? "business" : "private"), "seller")}. This is the seller classification used on this shop. GrandmasterTCG has not verified this seller. A discounted business commission, if later published, needs a separate approval and does not change this classification. {since ? `Member since ${since}.` : ""} {summary.completedSales} paid card {summary.completedSales === 1 ? "sale is" : "sales are"} recorded and {summary.completedSales === 1 ? "has" : "have"} not been refunded. A paid parcel is one seller shipment for those sales. One parcel can contain more than one card.</p>
      {summary.newSeller ? <p>New seller. No rating is shown until a buyer reviews a completed order.</p> : (
        <p>Average {summary.average} from {summary.reviewCount} verified purchase {summary.reviewCount === 1 ? "review" : "reviews"}. {summary.positivePercent}% of those reviews are 4 or 5 stars.</p>
      )}
      {summary.dispatch ? <p>{summary.dispatch.dispatched} of {summary.dispatch.paid} paid parcels have a dispatch time recorded.</p> : <p>No paid parcels are recorded yet.</p>}
      <p>GrandmasterTCG does not authenticate cards and does not guarantee this seller. A verified review means the buyer paid for a completed order.</p>
      {reviews.map((review) => (
        <article className="offer-card" key={`${review.createdAt}-${review.buyerName}`}>
          <h3>Verified purchase · {review.stars} of 5</h3>
          <p>{review.buyerName} · {new Date(review.createdAt).toLocaleString("en-GB")}</p>
          {review.body ? <p>{review.body}</p> : null}
          {review.condition ? <p>Condition: {review.condition}</p> : null}
          {review.packaging ? <p>Packaging: {review.packaging}</p> : null}
          {review.delivery ? <p>Delivery: {review.delivery}</p> : null}
          {review.communication ? <p>Communication: {review.communication}</p> : null}
          {review.response ? <p>Seller response: {review.response}</p> : null}
        </article>
      ))}
    </section>
  );
}
