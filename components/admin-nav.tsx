export function AdminNav({ current }: { current?: string }) {
  const links = [
    ["/admin/overview", "Overview"],
    ["/admin", "Transactions"],
    ["/admin/orders", "Orders"],
    ["/admin/cases", "Cases"],
    ["/admin/reports", "Reports"],
    ["/admin/profitability", "Profitability"],
    ["/admin/security", "Security"],
    ["/admin/support", "Support"],
    ["/admin/moderation", "Moderation"],
    ["/admin/catalogue", "Catalogue"],
    ["/admin/products", "Shop cards"]
  ] as const;
  return (
    <nav className="admin-nav" aria-label="Administrator">
      {links.map(([href, label]) => (
        <a key={href} href={href} aria-current={current === href ? "page" : undefined}>{label}</a>
      ))}
    </nav>
  );
}
