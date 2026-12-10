"use client";

import { useEffect } from "react";

/** /help#paid-back opens that answer and brings it into view (the answers start closed). */
export function OpenFromLink() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    if (el instanceof HTMLDetailsElement) {
      el.open = true;
      el.scrollIntoView({ block: "start" });
    }
  }, []);
  return null;
}
