"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The bar above the tab bar with the page's main button (e.g. Finalize).
 * It keeps an equal-height gap at the end of the page, so nothing on the page
 * can end up hidden behind it, even when it grows (e.g. an "Are you sure?" question).
 */
export function BottomAction({ children, bare = false }: {
  children: React.ReactNode;
  /** A floating bar with no fade behind it. The page leaves room itself, with `--bottom-action` (this bar's height). */
  bare?: boolean;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(96);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!bare) return;
    document.documentElement.style.setProperty("--bottom-action", `${height}px`);
    return () => { document.documentElement.style.removeProperty("--bottom-action"); };
  }, [bare, height]);
  return (
    <>
      {!bare && <div aria-hidden style={{ height }} />}
      <div ref={bar} data-bottom-bar className={`fixed inset-x-0 bottom-[calc(5rem+max(0.75rem,env(safe-area-inset-bottom)))] z-20 px-4 pb-2 sm:px-6 ${bare ? "pointer-events-none" : "bg-gradient-to-b from-chalk/0 via-chalk/90 to-chalk pt-5"}`}>
        {/* Same width as the page's cards and the tab bar (owner, 16 Dec 2026). */}
        <div className={`mx-auto w-full max-w-[30rem] sm:max-w-[29rem] ${bare ? "pointer-events-auto" : ""}`}>{children}</div>
      </div>
    </>
  );
}
