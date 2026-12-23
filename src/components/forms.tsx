"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { ui } from "./ui";

/** Submit button that shows progress while its form is saving. */
export function SubmitButton({
  children,
  pending: pendingLabel,
  className = ui.button,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pending?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || rest.disabled} {...rest}>
      {pending ? (pendingLabel ?? "Saving…") : children}
    </button>
  );
}

/**
 * A button that asks "Are you sure?" before submitting, for actions that are hard to undo (remove a player, hand
 * over captaincy, finalize). Inline by default; with `sheet` it asks in a card in the middle of a dimmed, still page
 * (owner, 10 Dec 2026), for the page's main button in the bottom bar.
 */
export function ConfirmSubmit({
  label,
  confirmLabel,
  question,
  className = ui.buttonSmall,
  confirmClassName = ui.buttonDanger,
  sheet,
  slide = false,
}: {
  label: string;
  confirmLabel: string;
  question: string;
  className?: string;
  confirmClassName?: string;
  /** Ask in a bottom card with this title (e.g. "Finalize this match?"). */
  sheet?: { title: string; pending?: string };
  /** The button is slid with a finger, and then asks (with `sheet`). A click or the keyboard asks straight away. */
  slide?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const opener = slide ? <SlideSubmit onSlide={() => setAsking(true)}>{label}</SlideSubmit> : (
    <button type="button" className={className} onClick={() => setAsking(true)}>
      {label}
    </button>
  );
  if (sheet) {
    return (
      <>
        {opener}
        <span ref={anchor} hidden />
        {asking && <ConfirmSheet title={sheet.title} question={question} confirmLabel={confirmLabel} pending={sheet.pending}
          form={() => anchor.current?.closest("form") ?? null} onClose={() => setAsking(false)} />}
      </>
    );
  }
  if (!asking) return opener;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted">{question}</span>
      <SubmitButton className={confirmClassName} pending="Working…">
        {confirmLabel}
      </SubmitButton>
      <button type="button" className={ui.buttonSmall} onClick={() => setAsking(false)}>
        Cancel
      </button>
    </span>
  );
}

/**
 * The confirm card in the middle of the screen, on top of everything (a portal on <body>, above the tab bar); the
 * page behind can't scroll while it's open. Its button submits the form it belongs to. Tap outside, Cancel or Esc closes it; it also closes once the save finishes, so an error shown under
 * the button isn't covered.
 */
function ConfirmSheet({ title, question, confirmLabel, pending: pendingLabel, form, onClose }: {
  title: string; question: string; confirmLabel: string; pending?: string; form: () => HTMLFormElement | null; onClose: () => void;
}) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  const go = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (was.current && !pending) onClose();
    was.current = pending;
  }, [pending, onClose]);
  // The page behind stays still while the card is open (owner, 10 Dec 2026).
  useEffect(() => {
    const els = [document.documentElement, document.body];
    const before = els.map((el) => [el.style.overflow, el.style.overscrollBehavior] as const);
    for (const el of els) { el.style.overflow = "hidden"; el.style.overscrollBehavior = "none"; }
    return () => els.forEach((el, i) => { el.style.overflow = before[i][0]; el.style.overscrollBehavior = before[i][1]; });
  }, []);
  useEffect(() => {
    go.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !was.current) onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center overscroll-none bg-black/45 p-5 backdrop-blur-[2px]"
      onClick={() => { if (!pending) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-[28px] border border-line bg-card p-6 text-left shadow-[0_20px_50px_-12px_rgb(16_24_40/0.45)]">
        <h2 id={titleId} className="font-display text-xl font-semibold text-ink">{title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{question}</p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" className={ui.buttonGhost} onClick={onClose} disabled={pending}>Cancel</button>
          <button ref={go} type="button" className={ui.button} disabled={pending} onClick={() => form()?.requestSubmit()}>
            {pending ? (pendingLabel ?? "Working…") : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * A submit button you slide with a finger, so it can't go off by accident (in a pocket, or a stray tap).
 * It is a real submit button: a mouse click or the keyboard submits straight away (and screen readers
 * hear an ordinary button). Only a finger has to slide the knob to the end.
 */
export function SlideSubmit({ children, pending: pendingLabel, disabled, onSlide }: {
  children: React.ReactNode; pending?: string; disabled?: boolean;
  /** Do this instead of submitting (e.g. ask "Finalize this match?"); the knob then slides back. */
  onSlide?: () => void;
}) {
  const { pending } = useFormStatus();
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState<{ from: number; max: number } | null>(null);
  const touch = useRef(false);
  const slid = useRef(false);
  const off = pending || disabled;

  return (
    <button type={onSlide ? "button" : "submit"} disabled={off}
      onPointerDown={(e) => {
        touch.current = e.pointerType !== "mouse";
        slid.current = false;
        if (!touch.current || off) return;
        const track = e.currentTarget.getBoundingClientRect();
        setDrag({ from: e.clientX - x, max: track.width - (onSlide ? 86 : 60) });
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        setX(Math.max(0, Math.min(drag.max, e.clientX - drag.from)));
      }}
      onPointerUp={(e) => {
        if (!drag) return;
        const done = x >= drag.max * 0.85;
        setDrag(null);
        if (done && onSlide) {
          setX(0);
          slid.current = true;
          onSlide();
        } else if (done) {
          setX(drag.max);
          slid.current = true;
          e.currentTarget.form?.requestSubmit(e.currentTarget);
        } else {
          setX(0);
        }
      }}
      onPointerCancel={() => { setDrag(null); setX(0); }}
      onClick={(e) => {
        // A finger tap without sliding does nothing (the slide submits); mouse and keyboard submit as usual.
        if (touch.current && !slid.current) e.preventDefault();
        else if (onSlide && !touch.current) onSlide();
        touch.current = false;
      }}
      className={`relative flex h-16 w-full touch-none select-none items-center justify-center overflow-hidden rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${
        onSlide ? "border border-line bg-card text-ink" : "bg-cta text-cta-ink shadow-[0_16px_30px_-18px_rgb(11_15_20/0.7)]"}`}>
      <span aria-hidden className={`absolute grid place-items-center rounded-full ${
        onSlide ? "left-[5px] top-[5px] h-[calc(100%-10px)] w-[4.75rem] bg-cta text-cta-ink" : "left-1.5 top-1.5 h-[3.25rem] w-[3.25rem] bg-cta-ink text-cta"}`}
        style={{ transform: `translateX(${x}px)`, transition: drag ? "none" : "transform 260ms cubic-bezier(.2,.8,.2,1)" }}>
        {pending ? (
          <span className="h-5 w-5 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />
        ) : (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        )}
      </span>
      <span className={`slide-sheen font-semibold normal-case ${onSlide ? "pl-16 text-[17px]" : "pl-12 text-[15.5px]"}`}>{pending ? (pendingLabel ?? "Saving…") : children}</span>
    </button>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className={ui.error} role="alert">
      {message}
    </p>
  );
}
