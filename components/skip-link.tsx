"use client";

import { useEffect, useRef, useState } from "react";

export function SkipLink() {
  const ref = useRef<HTMLAnchorElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (node && document.activeElement === node) setFocused(true);
  }, []);

  return (
    <a
      ref={ref}
      className={focused ? "mk-skip is-focused" : "mk-skip"}
      href="#content"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={(event) => {
        const target = document.getElementById("content");
        if (!target) return;
        event.preventDefault();
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus();
        target.scrollIntoView();
      }}
    >
      Skip to content
    </a>
  );
}
