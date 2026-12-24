"use client";

import { useRef, useState } from "react";
import { displayCardName, shownCardNumber } from "@/lib/card-display";
import { cardLanguage, conditionLabel, gbp } from "@/lib/catalog";
import type { FeaturedCard } from "@/lib/featured-cards";
import { featuredControls } from "@/lib/featured-cards";
import { featuredPhotoSources } from "@/lib/featured-photo";
import { listingPath } from "@/lib/seo";

export function FeaturedCards({ cards }: { cards: FeaturedCard[] }) {
  const [index, setIndex] = useState(0);
  const start = useRef({ x: 0, y: 0, moved: false });
  const count = cards.length;
  if (count < 1) return null;
  const current = Math.min(index, count - 1);
  const card = cards[current];
  const several = featuredControls(count);
  const name = displayCardName(card);
  const number = shownCardNumber(card);
  const condition = conditionLabel(card.condition);
  const language = cardLanguage(card.game, card.language);
  const facts = [card.set_name?.trim(), number].filter(Boolean).join(" · ");
  const sale = [condition, language].filter(Boolean).join(" · ");

  function go(delta: number) {
    setIndex((value) => {
      const safe = Math.min(value, count - 1);
      return (safe + delta + count) % count;
    });
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (!several || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    go(event.key === "ArrowRight" ? 1 : -1);
  }

  function onPointerDown(event: React.PointerEvent<HTMLAnchorElement>) {
    if (!several || (event.pointerType === "mouse" && event.button !== 0)) return;
    start.current = { x: event.clientX, y: event.clientY, moved: false };
  }

  function onPointerUp(event: React.PointerEvent<HTMLAnchorElement>) {
    if (!several) return;
    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
    start.current.moved = true;
    go(dx < 0 ? 1 : -1);
  }

  function onPhotoClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!start.current.moved) return;
    event.preventDefault();
    start.current.moved = false;
  }

  return (
    <aside
      className="mk-feature"
      aria-roledescription="carousel"
      aria-label="Featured cards"
      tabIndex={several ? 0 : undefined}
      onKeyDown={onKeyDown}
    >
      <div className="mk-feature-body">
        <div className="mk-feature-frame">
          {several && (
            <button type="button" className="mk-feature-arrow is-prev" aria-label="Previous featured card" onClick={() => go(-1)}>
              <span aria-hidden="true">‹</span>
            </button>
          )}
          <a className="mk-feature-photo" href={listingPath(card.id)} aria-label={`View ${name}`} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onClick={onPhotoClick}>
            {cards.map((item, itemIndex) => {
              if (itemIndex !== 0 && itemIndex !== current) return null;
              const sources = featuredPhotoSources(item.image_url);
              return (
                <picture key={item.id}>
                  {sources.srcSet ? <source type="image/avif" srcSet={sources.srcSet} sizes={sources.sizes} /> : null}
                  <img
                    className={itemIndex === current ? "is-on" : ""}
                    src={sources.src}
                    alt={itemIndex === current ? `${displayCardName(item)}, photographed by the seller` : ""}
                    width={260}
                    height={363}
                    fetchPriority={itemIndex === 0 ? "high" : "low"}
                    loading={itemIndex === 0 ? "eager" : "lazy"}
                    decoding="async"
                    draggable={false}
                    aria-hidden={itemIndex === current ? undefined : true}
                    onError={(event) => {
                      const image = event.currentTarget;
                      if (image.dataset.original === "1") return;
                      image.dataset.original = "1";
                      image.parentElement?.querySelector("source")?.remove();
                      image.src = item.image_url;
                    }}
                  />
                </picture>
              );
            })}
          </a>
          {several && (
            <button type="button" className="mk-feature-arrow is-next" aria-label="Next featured card" onClick={() => go(1)}>
              <span aria-hidden="true">›</span>
            </button>
          )}
        </div>
        <div className="mk-feature-copy">
          <p className="mk-kicker">Featured</p>
          <h2>{name}</h2>
          {facts ? <p>{facts}</p> : null}
          {sale ? <p>{sale}</p> : null}
          <p className="mk-feature-price">{gbp(card.price_pence)}</p>
          <a className="mk-cta mk-cta-gold" href={listingPath(card.id)}>View card</a>
        </div>
      </div>
      {several && (
        <div className="mk-feature-dots" role="group" aria-label="Featured card pages">
          {cards.map((item, itemIndex) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Show featured card ${itemIndex + 1} of ${count}, ${displayCardName(item)}`}
              aria-current={itemIndex === current ? "true" : undefined}
              onClick={() => setIndex(itemIndex)}
            />
          ))}
        </div>
      )}
      <p className="sr" aria-live="polite">{several ? `Featured card ${current + 1} of ${count}` : ""}</p>
    </aside>
  );
}
