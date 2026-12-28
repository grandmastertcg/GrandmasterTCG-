"use client";

import { useEffect, useState } from "react";
import { SkipLink } from "@/components/skip-link";

const BASKET_KEY = "gmtcg-basket";
const THEME_KEY = "gmtcg-theme";
const MARKET_KEY = "gmtcg-market";

function applyTheme(next: "dark" | "light") {
  document.documentElement.dataset.theme = next === "light" ? "light" : "";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "light" ? "#f4f0e6" : "#0B0D10");
}

export function useShopTheme() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    const saved = localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
    setTheme(saved);
    applyTheme(saved);
    function onStorage(event: StorageEvent) {
      if (event.key !== THEME_KEY) return;
      const next = event.newValue === "light" ? "light" : "dark";
      setTheme(next);
      applyTheme(next);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }
  return { theme, toggleTheme };
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useShopTheme();
  return (
    <button type="button" className="mk-text-btn is-shown" aria-pressed={theme === "light"} onClick={toggleTheme}>
      {theme === "light" ? "Dark" : "Light"}
    </button>
  );
}

function basketCount() {
  try {
    const saved = JSON.parse(localStorage.getItem(BASKET_KEY) || "{}") as Record<string, unknown>;
    return Object.values(saved).reduce<number>((sum, qty) => sum + (typeof qty === "number" && qty > 0 ? Math.floor(qty) : 0), 0);
  } catch {
    return 0;
  }
}

export function BottomNav() {
  return (
    <nav className="mk-dock" aria-label="Primary">
      <a href="/">Home</a>
      <a href="/#market">Market</a>
      <a href="/games">Games</a>
      <a href="/sealed">Sealed</a>
      <a href="/account">Sell</a>
      <a href="/account/collection">Collection</a>
      <a href="/account">Account</a>
    </nav>
  );
}

function ShopLinks() {
  return (
    <>
      <a href="/sealed">Sealed</a>
      <a href="/account">Sell</a>
      <a href="/account/collection">Collection</a>
      <details className="mk-more">
        <summary>More</summary>
        <div>
          <a href="/account/scan">Scan a card</a>
          <a href="/account/collection?tab=Wishlist">Wishlist</a>
          <a href="/account/messages">Messages</a>
          <a href="/account/offers">Offers</a>
          <a href="/support">Support centre</a>
        </div>
      </details>
    </>
  );
}

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(basketCount());
  }, []);
  return (
    <div className="market">
      <SkipLink />
      <header className="mk-top">
        <div className="mk-shell mk-nav">
          <a className="mk-logo" href="/"><span>G</span>Grandmaster<b>TCG</b></a>
          <nav className="mk-links" aria-label="Marketplace">
            <a href="/#market">Market</a>
            <a href="/games">Games</a>
            <ShopLinks />
          </nav>
          <div className="mk-nav-actions">
            <ThemeToggle />
            <a className="mk-account" href="/account">Account</a>
            <a className="mk-basket-btn" href="/?basket=open">Basket<strong>{count}</strong></a>
          </div>
        </div>
      </header>
      <div id="content" tabIndex={-1}>{children}</div>
      <BottomNav />
    </div>
  );
}

export function BackToMarket() {
  const [href, setHref] = useState("/");
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(MARKET_KEY) || "/";
      if (saved.startsWith("/") && !saved.startsWith("//")) setHref(saved);
    } catch {
      setHref("/");
    }
  }, []);
  return <a href={href}>Back to the market</a>;
}

export function rememberMarket(href: string) {
  try {
    if (href.startsWith("/") && !href.startsWith("//")) sessionStorage.setItem(MARKET_KEY, href);
  } catch {
    /* This browser is not keeping the market address. */
  }
}
