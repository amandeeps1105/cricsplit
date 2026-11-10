"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The bar above the tab bar with the page's main button (e.g. Finalize).
 * It keeps an equal-height gap at the end of the page, so nothing on the page
 * can end up hidden behind it, even when it grows (e.g. an "Are you sure?" question).
 */
export function BottomAction({ children }: { children: React.ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(96);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <>
      <div aria-hidden style={{ height }} />
      <div ref={bar} className="fixed inset-x-0 bottom-[calc(4.3rem+env(safe-area-inset-bottom))] z-20 border-t border-line/70 bg-chalk/90 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto w-full max-w-lg">{children}</div>
      </div>
    </>
  );
}
