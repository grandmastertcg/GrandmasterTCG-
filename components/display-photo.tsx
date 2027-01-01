"use client";

import { useEffect, useRef } from "react";
import { featuredPhotoSources } from "@/lib/featured-photo";

function recoverPhoto(image: HTMLImageElement, original: string, onMissing?: () => void) {
  if (image.dataset.original === "1") {
    onMissing?.();
    return;
  }
  if (image.dataset.retry === "1" && image.dataset.waiting === "1") return;
  const picture = image.parentElement;
  const source = picture?.querySelector("source");
  if (image.dataset.retry !== "1" && source?.getAttribute("srcset")) {
    image.dataset.waiting = "1";
    image.dataset.retry = "1";
    const srcset = source.getAttribute("srcset") || "";
    const sizes = source.getAttribute("sizes") || "";
    window.setTimeout(() => {
      image.dataset.waiting = "0";
      if (!image.isConnected || !picture?.isConnected) return;
      picture.querySelector("source")?.remove();
      const next = document.createElement("source");
      next.type = "image/avif";
      next.srcset = srcset;
      if (sizes) next.sizes = sizes;
      picture.insertBefore(next, image);
      const fallback = image.getAttribute("src") || original;
      image.removeAttribute("src");
      image.src = fallback;
    }, 2000);
    return;
  }
  image.dataset.original = "1";
  source?.remove();
  image.src = original;
}

export function DisplayPhoto({
  src,
  alt,
  className,
  width,
  height,
  sizes,
  loading,
  fetchPriority,
  decoding,
  draggable,
  ariaHidden,
  onMissing
}: {
  src: string;
  alt: string;
  className?: string;
  width: number;
  height: number;
  sizes?: string;
  loading?: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
  decoding?: "async" | "sync" | "auto";
  draggable?: boolean;
  ariaHidden?: boolean;
  onMissing?: () => void;
}) {
  const imageRef = useRef<HTMLImageElement>(null);
  const sources = featuredPhotoSources(src);

  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;
    if (image.complete && image.naturalWidth === 0 && image.currentSrc) {
      recoverPhoto(image, src, onMissing);
    }
  }, [src, onMissing]);

  return (
    <picture>
      {sources.srcSet ? <source type="image/avif" srcSet={sources.srcSet} sizes={sizes || sources.sizes} /> : null}
      <img
        ref={imageRef}
        className={className}
        src={sources.src}
        alt={alt}
        width={width}
        height={height}
        fetchPriority={fetchPriority}
        loading={loading}
        decoding={decoding}
        draggable={draggable}
        aria-hidden={ariaHidden}
        onError={(event) => recoverPhoto(event.currentTarget, src, onMissing)}
      />
    </picture>
  );
}
