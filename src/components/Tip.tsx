"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { placeNote } from "@shared/place-note";
import { PaidIcon } from "./icons";
import { TIPS, type TipContent, type TipKey } from "@/lib/tips";

/** A small ⓘ that opens a two-line answer right where the word appears. Tap again, tap elsewhere or press Esc to close. */
export function Tip({ id, content, label, current, inPill = false, sign = false }: {
  id?: TipKey;
  /** Its own words, when they aren't in the shared list (which the phone app shows too). */
  content?: TipContent;
  label: string;
  /** The tick on a ticket instead of the ⓘ: says `label` when tapped, or under a mouse. */
  sign?: boolean;
  /** In a list of terms: the one that applies here. */
  current?: string;
  /** Small, in the pill's own colour; the tap area reaches past the pill. */
  inPill?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useId();
  const mouse = useRef(false);
  const ref = useRef<HTMLSpanElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  // Where the note sits on screen. It is drawn in its own top layer (a portal on <body>),
  // so cards or buttons further down the page can never cover it; kept on screen sideways
  // (a note poking past the edge would let the whole page scroll sideways).
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      if (!note.current || !ref.current) return;
      const margin = 16;
      const r = ref.current.getBoundingClientRect();
      const width = note.current.offsetWidth;
      const room = document.documentElement.clientWidth;
      let left = r.left;
      if (left + width > room - margin) left = room - margin - width;
      if (left < margin) left = margin;
      // Under the ⓘ, else above it, else wherever all of it shows (owner, 30 Dec 2026).
      setPos({ ...placeNote({ anchorTop: r.top, anchorBottom: r.bottom, height: note.current.scrollHeight + 2, top: 12, bottom: window.innerHeight - 12 }), left });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !note.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex align-middle">
      <button type="button" aria-expanded={open} aria-controls={box} aria-label={sign ? label : `What is ${label}?`} onClick={() => setOpen((o) => !o || (sign && mouse.current))}
        onPointerEnter={sign ? (e) => { mouse.current = e.pointerType === "mouse"; if (mouse.current) setOpen(true); } : undefined}
        onPointerLeave={sign ? (e) => { if (e.pointerType === "mouse") { mouse.current = false; setOpen(false); } } : undefined}
        className={sign ? "relative ml-1 grid h-5 w-5 place-items-center rounded-full text-pitch after:absolute after:-inset-3 focus-visible:outline-2 focus-visible:outline-outfield" : inPill
          ? "relative -mr-1 grid h-[1.125rem] w-[1.125rem] place-items-center rounded-full after:absolute after:-inset-3 focus-visible:outline-2 focus-visible:outline-outfield"
          : "ml-1 grid h-6 w-6 place-items-center rounded-full text-muted transition hover:bg-wash hover:text-ink focus-visible:outline-2 focus-visible:outline-outfield"}>
        {sign ? <PaidIcon size={18} /> : <svg width={inPill ? 15 : 16} height={inPill ? 15 : 16} viewBox="0 0 16 16" aria-hidden>
          <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 7.2v3.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="4.9" r="0.95" fill="currentColor" />
        </svg>}
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <span ref={note} id={box} role="note" style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, maxHeight: pos?.maxHeight, visibility: pos ? "visible" : "hidden" }}
          className={`fixed z-[100] block overflow-y-auto overscroll-contain ${sign ? "pointer-events-none w-max max-w-[calc(100vw-2rem)] !px-3 !py-2 !font-semibold" : "w-[min(18rem,calc(100vw-2rem))]"} rounded-2xl border border-line bg-card p-3 text-left font-sans text-sm font-normal normal-case leading-snug tracking-normal text-ink shadow-[0_12px_30px_-12px_rgb(16_24_40/0.45)]`}>
          <TipBody content={sign ? label : content ?? TIPS[id!]} current={current} />
        </span>,
        document.body,
      )}
    </span>
  );
}

/** A paragraph, or one "**Term:** meaning" per line with the closing note set apart. */
function TipBody({ content, current }: { content: TipContent; current?: string }) {
  if (typeof content === "string") return <>{content}</>;
  return (
    <>
      {content.terms.map((t, i) => (
        <span key={t.term} className={`block ${i ? "mt-1.5" : ""} ${t.term === current ? "-mx-1.5 rounded-xl bg-turf px-1.5 py-1" : ""}`}>
          <strong className="font-semibold">{t.term}:</strong> {t.text}{t.term === current && <strong className="font-semibold text-pitch"> This match</strong>}
        </span>
      ))}
      {content.note && <span className="mt-2.5 block border-t border-line pt-2 text-muted">{content.note}</span>}
    </>
  );
}
