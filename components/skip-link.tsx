"use client";

import { useState } from "react";

export function SkipLink() {
  const [focused, setFocused] = useState(false);
  return (
    <a
      className={focused ? "mk-skip is-focused" : "mk-skip"}
      href="#content"
      suppressHydrationWarning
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
