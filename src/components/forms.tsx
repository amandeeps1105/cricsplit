"use client";

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { ui } from "./ui";

/** A turning ring in the button's own colour. */
export function Spinner({ size = 18 }: { size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" style={{ width: size, height: size }} />;
}

/** What a button shows while it works: the ring and a word (owner, 25 Dec 2026: every save shows at once that it was pressed). */
export function Pending({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex min-w-0 items-center justify-center gap-2"><Spinner /><span>{children}</span></span>;
}

/** Submit button that shows progress while its form is saving. With two in one form, only the one pressed turns. */
export function SubmitButton({
  children,
  pending: pendingLabel,
  className = ui.button,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pending?: string }) {
  const { pending, data } = useFormStatus();
  const pressed = data && rest.name ? data.get(rest.name) : null;
  const mine = pending && (pressed === null || pressed === rest.value);
  return (
    <button type="submit" className={className} {...rest} disabled={pending || rest.disabled}>
      {mine ? <Pending>{pendingLabel ?? "Saving…"}</Pending> : children}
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
  slide,
  icon,
}: {
  label: string;
  /** Before the words. */
  icon?: React.ReactNode;
  confirmLabel: string;
  question: string;
  className?: string;
  confirmClassName?: string;
  /** Ask in a bottom card with this title (e.g. "Finalize this match?"). */
  sheet?: { title: string; pending?: string };
  /** Slid with a finger, which submits: the slide is the confirmation (owner, 25 Dec 2026). A mouse click or the keyboard asks first,
      with `sheet`. `pending` is what the slider says while it saves. */
  slide?: { pending: string; saved: string };
}) {
  const [asking, setAsking] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const opener = slide ? <SlideSubmit pending={slide.pending} saved={slide.saved} onClickInstead={() => setAsking(true)}>{label}</SlideSubmit> : (
    <button type="button" className={className} onClick={() => setAsking(true)}>
      {icon}{label}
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
            {pending ? <Pending>{pendingLabel ?? "Working…"}</Pending> : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** From ActionForm: `answer` changes with every answer of the server; `saved` = saved, and the next page is on its way. */
export const SavedContext = createContext<{ saved: boolean; answer: unknown }>({ saved: false, answer: null });

export function Tick({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  );
}

/**
 * A submit button you slide with a finger, so it can't go off by accident (in a pocket, or a stray tap).
 * It is a real submit button: a mouse click or the keyboard submits straight away (and screen readers
 * hear an ordinary button). Only a finger has to slide the knob to the end.
 * Slid: the whole button turns dark with a spinner; saved: green with a tick, until the next page opens (owner, 28 Dec 2026).
 */
export function SlideSubmit({ children, pending: pendingLabel, saved: savedLabel, disabled, onClickInstead }: {
  children: React.ReactNode; pending?: string; saved?: string; disabled?: boolean;
  /** A mouse click or the keyboard does this instead of submitting (e.g. asks "Finalize this match?"). A slide still submits. */
  onClickInstead?: () => void;
}) {
  const { pending } = useFormStatus();
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState<{ from: number; max: number } | null>(null);
  const touch = useRef(false);
  const slid = useRef(false);
  const { saved, answer } = useContext(SavedContext);
  // Dark from the very moment the slide ends until the server has answered, without waiting for React to say a save is running
  // (Safari could skip that; 29 Dec 2026).
  const [sent, setSent] = useState(false);
  useEffect(() => { setSent(false); if (!saved) setX(0); }, [answer, saved]);
  const busy = pending || saved || sent;
  const off = busy || disabled;
  // Refused (no signal, say): the knob goes back, ready for another try.
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending) setX(0);
    was.current = pending;
  }, [pending]);

  return (
    <button type={onClickInstead ? "button" : "submit"} disabled={off} aria-busy={busy && !saved}
      onPointerDown={(e) => {
        touch.current = e.pointerType !== "mouse";
        slid.current = false;
        if (!touch.current || off) return;
        const track = e.currentTarget.getBoundingClientRect();
        setDrag({ from: e.clientX - x, max: track.width - 86 });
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
        if (done) {
          setX(drag.max);
          slid.current = true;
          setSent(!!e.currentTarget.form?.checkValidity());
          e.currentTarget.form?.requestSubmit(onClickInstead ? undefined : e.currentTarget);
        } else {
          setX(0);
        }
      }}
      onPointerCancel={() => { setDrag(null); setX(0); }}
      onClick={(e) => {
        // A finger tap without sliding does nothing (the slide submits); mouse and keyboard submit as usual.
        if (touch.current && !slid.current) e.preventDefault();
        else if (onClickInstead && !touch.current) onClickInstead();
        touch.current = false;
      }}
      className={`relative flex h-16 w-full touch-none select-none items-center justify-center overflow-hidden rounded-full border transition active:opacity-100 disabled:opacity-100 ${
        saved ? "border-transparent bg-pitch text-card" : busy ? "border-transparent bg-cta text-cta-ink" : "border-line bg-card text-ink disabled:cursor-not-allowed disabled:text-muted"}`}>
      {busy ? (
        <span aria-live="polite" className="flex items-center gap-2.5 px-4 text-[17px] font-semibold normal-case leading-tight">
          {saved ? <Tick /> : <Spinner size={20} />} {saved ? (savedLabel ?? "Saved") : (pendingLabel ?? "Saving…")}
        </span>
      ) : (
        <>
          <span aria-hidden className={`absolute left-[5px] top-[5px] grid h-[calc(100%-10px)] w-[4.75rem] place-items-center rounded-full bg-cta text-cta-ink ${disabled ? "opacity-40" : ""}`}
            style={{ transform: `translateX(${x}px)`, transition: drag ? "none" : "transform 260ms cubic-bezier(.2,.8,.2,1)" }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </span>
          <span className={`${disabled ? "" : "slide-sheen"} ${onClickInstead ? "pl-16" : "pl-20 pr-3"} text-[17px] font-semibold normal-case leading-tight`}>{children}</span>
        </>
      )}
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
