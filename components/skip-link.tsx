"use client";

export function SkipLink() {
  return (
    <a
      className="mk-skip"
      href="#content"
      suppressHydrationWarning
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
