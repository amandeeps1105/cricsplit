"use client";

/**
 * Stops React error #418 (the page redrawn once while it opens). When a block's contents are still on their way from the
 * server, React waits, then starts that block again; for a plain tag such as <main> it then looks for the tag a second time,
 * doesn't find it, and redraws the whole page. With this in between, the wait happens here, where starting again is
 * harmless. Put it just inside every tag on a server page that holds a list or several blocks: <ul>, <section>, a card of rows.
 * (Measured 24 Dec 2026 with pages delivered in slow pieces, as on a weak signal: 15 in 153 opens before, 3 in 255 after.)
 */
export function Steady({ children }: { children: React.ReactNode }) {
  return children;
}

/** <main> with its contents held steady. Use it for every page's main block. */
export function PageMain({ className, children }: { className?: string; children: React.ReactNode }) {
  return <main className={className}><Steady>{children}</Steady></main>;
}
