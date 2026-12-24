import { gbp } from "@/lib/catalog";
import type { MarketGroup } from "@/lib/market-query";
import { cardPath, listingPath, pageCount } from "@/lib/seo";

export function groupHref(group: MarketGroup) {
  return group.slug ? cardPath(group.slug) : listingPath(group.product.id);
}

export function InventoryList({ groups, page, total, path }: { groups: MarketGroup[]; page: number; total: number; path: string }) {
  const pages = pageCount(total);
  return (
    <>
      <p>{total} {total === 1 ? "listing" : "listings"}</p>
      {groups.length === 0 ? <p>No listings are shown in this category.</p> : (
        <div className="mk-dir">
          <div className="mk-dir-head" aria-hidden="true">
            <span>Card</span>
            <span>Set</span>
            <span>Sellers</span>
            <span>From</span>
          </div>
          {groups.map((group) => (
            <article key={group.key} className="mk-dir-row">
              <div className="mk-identity">
                {group.product.image_url ? <img className="mk-face" src={group.product.image_url} alt={`${group.product.name}${group.product.set_name ? `, ${group.product.set_name}` : ""}`} loading="lazy" /> : null}
                <div>
                  <strong><a href={groupHref(group)}>{group.product.name}</a></strong>
                  <small className="mk-dir-meta">
                    {group.product.card_number ? <span>{group.product.card_number}</span> : null}
                    {group.product.condition ? <span className="mk-keep">{group.product.condition}</span> : null}
                    {group.product.language ? <span className="mk-keep">{group.product.language}</span> : null}
                  </small>
                </div>
              </div>
              <div className="mk-set">
                <span>{group.product.set_name || "Set not listed"}</span>
              </div>
              <div className="mk-keep">{group.sellers} seller{group.sellers === 1 ? "" : "s"}</div>
              <div className="mk-price">{gbp(group.low)}</div>
            </article>
          ))}
        </div>
      )}
      {pages > 1 && (
        <nav className="mk-pages" aria-label="Pages">
          {page > 1 ? <a href={page === 2 ? path : `${path}?page=${page - 1}`}>Previous</a> : null}
          <span aria-current="page">Page {page} of {pages}</span>
          {page < pages ? <a href={`${path}?page=${page + 1}`}>Next</a> : null}
        </nav>
      )}
    </>
  );
}
