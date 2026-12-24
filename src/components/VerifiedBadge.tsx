"use client";

import { useId, useRef, useState } from "react";
import { useDismiss } from "./useDismiss";

/** The seal itself: a green badge with a white tick (owner's pick of four, 24 Dec 2026). */
export function Seal({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-hidden>
      <path fill="var(--seal)" stroke="var(--seal)" strokeWidth="1.4" strokeLinejoin="round"
        d="M12 1.8l2.5 1.9 3.1-.3 1.2 2.9 2.9 1.2-.3 3.1L23.2 12l-1.8 2.4.3 3.1-2.9 1.2-1.2 2.9-3.1-.3L12 23.2l-2.5-1.9-3.1.3-1.2-2.9-2.9-1.2.3-3.1L.8 12l1.8-2.4-.3-3.1 2.9-1.2 1.2-2.9 3.1.3z" />
      <path fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" d="M7.6 12.4l3 3 5.8-6.2" />
    </svg>
  );
}

/**
 * Verified (owner, 2 Dec 2026): beside the name of a player who has logged in with his WhatsApp code, which proves the number
 * is his. Nothing for players who haven't. Tap it to see what it means. The note opens under the line it sits in (that line
 * must be `relative`), so it stays on narrow screens.
 */
export function VerifiedBadge() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const note = useId();
  useDismiss(open, () => setOpen(false), ref);
  return (
    <span ref={ref} className="inline-flex shrink-0 align-middle">
      <button type="button" aria-expanded={open} aria-controls={note} onClick={() => setOpen((o) => !o)}
        className="-mx-0.5 -my-0.5 grid h-6 w-6 place-items-center rounded-full transition hover:bg-wash focus-visible:outline-2 focus-visible:outline-outfield">
        <Seal />
        <span className="sr-only">Verified</span>
      </button>
      {open && (
        <span id={note} role="note"
          className="absolute left-0 top-full z-50 mt-1 block w-max max-w-[min(15rem,100%)] rounded-xl border border-line bg-card px-3 py-2 text-xs font-normal text-ink shadow-[0_12px_30px_-12px_rgb(16_24_40/0.45)]">
          <strong className="font-semibold">Verified:</strong> has logged in with his WhatsApp number.
        </span>
      )}
    </span>
  );
}
