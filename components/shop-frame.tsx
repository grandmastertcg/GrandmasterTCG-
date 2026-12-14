import { SiteChrome } from "@/components/site-chrome";

export function ShopFrame({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome>
      <main className="mk-shell mk-main">{children}</main>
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
