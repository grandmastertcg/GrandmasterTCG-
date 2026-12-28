import { SiteChrome } from "@/components/site-chrome";

export function ShopFrame({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome>
      <main className="mk-shell mk-main">{children}</main>
      <footer className="mk-foot">
        <div className="mk-shell">
          <div>
            <strong>GrandmasterTCG</strong>
            <span>UK trading-card marketplace. Game names and card names are trademarks of their owners.</span>
          </div>
          <nav aria-label="Shop">
            <a href="/">Market</a>
            <a href="/games">Games</a>
            <a href="/sealed">Sealed products</a>
            <a href="/account">Sell</a>
            <a href="/support">Support centre</a>
            <a href="mailto:support@grandmastertcg.co.uk">support@grandmastertcg.co.uk</a>
          </nav>
          <nav aria-label="Legal">
            <a href="/terms">Terms and conditions</a>
            <a href="/privacy">Privacy notice</a>
            <a href="/contact">Contact</a>
            <a href="/fees">Fees</a>
          </nav>
        </div>
      </footer>
    </SiteChrome>
  );
}

export function Breadcrumbs({ items }: { items: { name: string; href?: string }[] }) {
  return (
    <nav className="mk-crumbs" aria-label="Breadcrumb">
      <ol>
        {items.map((item) => (
          <li key={item.name}>{item.href ? <a href={item.href}>{item.name}</a> : <span aria-current="page">{item.name}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}
