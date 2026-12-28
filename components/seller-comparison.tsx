import { gbp } from "@/lib/catalog";
import { editionLabel, type PrintingOffer } from "@/lib/printing-offers";
import { sellerKindLabel } from "@/lib/seller-classification";

function reputation(offer: PrintingOffer) {
  const parcels = offer.completed_parcels ?? 0;
  return parcels ? `${parcels} completed parcel${parcels === 1 ? "" : "s"}` : "New seller";
}

export function SellerComparison({
  offers,
  reason,
  comparable
}: {
  offers: PrintingOffer[];
  reason: string;
  comparable: boolean;
}) {
  return (
    <section className="mk-steps mk-compare" aria-labelledby="seller-compare-heading">
      <h2 id="seller-compare-heading">Other sellers of this printing</h2>
      <p>{reason}</p>
      {!comparable || offers.length === 0 ? null : (
        <div className="mk-compare-wrap">
          <table className="mk-compare-table">
            <thead>
              <tr>
                <th>Seller</th>
                <th>Classification</th>
                <th>Condition</th>
                <th>Quantity</th>
                <th>Language</th>
                <th>Edition</th>
                <th>Finish</th>
                <th>Reputation</th>
                <th>Asking price</th>
                <th>Delivery</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {offers.map((offer) => (
                <tr key={offer.id}>
                  <td>{offer.seller_name || "GrandmasterTCG"}</td>
                  <td>{sellerKindLabel(offer.seller_kind ?? (offer.seller_business ? "business" : offer.seller_name ? "private" : "business"), offer.seller_name)}</td>
                  <td>{offer.condition || "Not listed"}</td>
                  <td>{offer.stock}</td>
                  <td>{offer.language || "Not recorded"}</td>
                  <td>{editionLabel(offer.edition)}</td>
                  <td>{offer.finish || "Not recorded"}</td>
                  <td>{reputation(offer)}</td>
                  <td>{gbp(offer.price_pence)}</td>
                  <td>{offer.postageLabel} {gbp(offer.postagePence)}</td>
                  <td><a href={`/listing/${offer.id}`}>View listing</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
