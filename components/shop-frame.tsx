export function ShopFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="market">
      <header className="mk-top">
        <div className="mk-shell mk-nav">
          <a className="mk-logo" href="/"><span>G</span>Grandmaster<b>TCG</b></a>
          <a className="mk-account" href="/">Market</a>
          <a className="mk-basket-btn" href="/?basket=open">Basket</a>
        </div>
      </header>
      <main className="mk-shell mk-main">{children}</main>
    </div>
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
