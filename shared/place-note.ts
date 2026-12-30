/**
 * Where a small note (an ⓘ tip, a ⋮ menu) goes on the screen (owner, 30 Dec 2026): under what was tapped when it fits there,
 * else above it, else wherever the whole note shows. Only a note taller than the screen itself is cut to `maxHeight` and scrolls.
 * Used by the website (components/Tip.tsx) and the app (components/Popover.tsx).
 */
export function placeNote({ anchorTop, anchorBottom, height, top, bottom, gap = 4 }: {
  anchorTop: number; anchorBottom: number; height: number;
  /** The part of the screen a note may use: from `top` down to `bottom`. */
  top: number; bottom: number; gap?: number;
}): { top: number; maxHeight: number } {
  const maxHeight = Math.max(0, bottom - top);
  const h = Math.min(height, maxHeight);
  if (anchorBottom + gap + h <= bottom) return { top: anchorBottom + gap, maxHeight };
  if (anchorTop - gap - h >= top) return { top: anchorTop - gap - h, maxHeight };
  return { top: Math.max(top, bottom - h), maxHeight };
}
