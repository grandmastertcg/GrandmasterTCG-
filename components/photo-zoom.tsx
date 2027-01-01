"use client";

import { useEffect, useState } from "react";
import { DisplayPhoto } from "@/components/display-photo";

export function PhotoZoom({ src, alt, caption, large = true, priority = false }: { src: string; alt: string; caption: string; large?: boolean; priority?: boolean }) {
  const [open, setOpen] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    const close = document.querySelector<HTMLButtonElement>(".mk-zoom-close");
    close?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <figure className="mk-zoom-figure">
      <button type="button" className="mk-zoom-open" onClick={() => setOpen(true)} aria-label={`Enlarge the ${caption.toLowerCase()} photograph`}>
        {missing ? <span className={large ? "mk-face is-large mk-photo-missing" : "mk-face mk-photo-missing"}>Photograph unavailable</span> : (
          <DisplayPhoto
            src={src}
            alt={alt}
            className={large ? "mk-face is-large" : "mk-face"}
            width={large ? 252 : 72}
            height={large ? 352 : 100}
            sizes={large ? "252px" : "72px"}
            fetchPriority={priority ? "high" : "auto"}
            loading={priority ? "eager" : "lazy"}
            decoding={priority ? "sync" : "async"}
            onMissing={() => setMissing(true)}
          />
        )}
      </button>
      <figcaption>{caption}</figcaption>
      {open ? (
        <div className="mk-zoom" role="dialog" aria-modal="true" aria-label={`${caption} photograph`}>
          <button type="button" className="mk-zoom-close" onClick={() => setOpen(false)}>Close</button>
          {missing ? <p className="mk-photo-missing is-zoom">This photograph could not be loaded.</p> : <img src={src} alt={alt} onError={() => setMissing(true)} />}
        </div>
      ) : null}
    </figure>
  );
}
