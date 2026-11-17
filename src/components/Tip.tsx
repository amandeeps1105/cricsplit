"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { TIPS, type TipContent, type TipKey } from "@/lib/tips";

/** A small ⓘ that opens a two-line answer right where the word appears. Tap again, tap elsewhere or press Esc to close. */
export function Tip({ id, label }: { id: TipKey; label: string }) {
  const [open, setOpen] = useState(false);
  const box = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  // How far to slide the note sideways so it stays on screen (a note poking past
  // the edge would let the whole page scroll sideways).
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (!open || !note.current || !ref.current) { setShift(0); return; }
    const margin = 16;
    const anchor = ref.current.getBoundingClientRect().left;
    const width = note.current.offsetWidth;
    const room = document.documentElement.clientWidth;
    let left = anchor;
    if (left + width > room - margin) left = room - margin - width;
    if (left < margin) left = margin;
    setShift(left - anchor);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex align-middle">
      <button type="button" aria-expanded={open} aria-controls={box} aria-label={`What is ${label}?`} onClick={() => setOpen((o) => !o)}
        className="ml-1 grid h-6 w-6 place-items-center rounded-full text-muted transition hover:bg-turf hover:text-pitch focus-visible:outline-2 focus-visible:outline-outfield">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 7.2v3.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="4.9" r="0.95" fill="currentColor" />
        </svg>
      </button>
      <span ref={note} id={box} role="note" hidden={!open} style={{ left: shift }}
        className="absolute top-7 z-40 w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-line bg-card p-3 text-left font-sans text-sm font-normal normal-case leading-snug tracking-normal text-ink shadow-[0_12px_30px_-12px_rgb(15_61_40/0.45)]">
        <TipBody content={TIPS[id]} />
      </span>
    </span>
  );
}

/** A paragraph, or one "**Term:** meaning" per line with the closing note set apart. */
function TipBody({ content }: { content: TipContent }) {
  if (typeof content === "string") return <>{content}</>;
  return (
    <>
      {content.terms.map((t, i) => (
        <span key={t.term} className={i ? "mt-1.5 block" : "block"}>
          <strong className="font-semibold">{t.term}:</strong> {t.text}
        </span>
      ))}
      {content.note && <span className="mt-2.5 block border-t border-line pt-2 text-muted">{content.note}</span>}
    </>
  );
}
