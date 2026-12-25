"use client";

import { useState, type ReactNode } from "react";

/**
 * A long list shown 10 at a time (owner, 11 Dec 2026: Payments → History): "Show 10 more" adds the
 * next 10 until all are shown. `first`: how many show before that (owner, 25 Dec 2026: 3, as History shares its page).
 */
export function ShowMore({ items, step = 10, first = step, className }: { items: ReactNode[]; step?: number; first?: number; className?: string }) {
  const [shown, setShown] = useState(first);
  const left = items.length - shown;
  return (
    <>
      <ul className={className}>{items.slice(0, shown)}</ul>
      {left > 0 && (
        <button type="button" onClick={() => setShown((n) => n + step)} data-testid="show-more"
          className="mt-2 w-full rounded-2xl bg-wash py-3 text-sm font-semibold text-ink transition active:scale-[0.99]">
          Show {Math.min(step, left)} more</button>
      )}
    </>
  );
}

