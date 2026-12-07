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
      {groups.length === 0 ? <p>No listings are for sale in this category.</p> : (
        <div className="mk-table" role="table">
          {groups.map((group) => (
            <article key={group.key} className="mk-row">
              <div className="mk-identity">
                {group.product.image_url ? <img className="mk-face" src={group.product.image_url} alt={`${group.product.name}${group.product.set_name ? `, ${group.product.set_name}` : ""}`} loading="lazy" /> : null}
                <div>
                  <strong><a href={groupHref(group)}>{group.product.name}</a></strong>
                  <small>{[group.product.card_number, group.product.condition, group.product.language].filter(Boolean).join(" · ")}</small>
                </div>
              </div>
              <div>{group.product.set_name || "Set not listed"}</div>
              <div>{group.sellers} seller{group.sellers === 1 ? "" : "s"}</div>
              <div>{gbp(group.low)}</div>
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
