"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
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
 * A button that asks "Are you sure?" inline before submitting, for actions
 * that are hard to undo (remove a player, hand over captaincy, finalize).
 */
export function ConfirmSubmit({
  label,
  confirmLabel,
  question,
  className = ui.buttonSmall,
  confirmClassName = ui.buttonDanger,
}: {
  label: string;
  confirmLabel: string;
  question: string;
  className?: string;
  confirmClassName?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={className} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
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
 * A submit button you slide with a finger, so it can't go off by accident (in a pocket, or a stray tap).
 * It is a real submit button: a mouse click or the keyboard submits straight away (and screen readers
 * hear an ordinary button). Only a finger has to slide the knob to the end.
 */
export function SlideSubmit({ children, pending: pendingLabel, disabled }: {
  children: React.ReactNode; pending?: string; disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState<{ from: number; max: number } | null>(null);
  const touch = useRef(false);
  const slid = useRef(false);
  const off = pending || disabled;

  return (
    <button type="submit" disabled={off}
      onPointerDown={(e) => {
        touch.current = e.pointerType !== "mouse";
        slid.current = false;
        if (!touch.current || off) return;
        const track = e.currentTarget.getBoundingClientRect();
        setDrag({ from: e.clientX - x, max: track.width - 60 });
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
          e.currentTarget.form?.requestSubmit(e.currentTarget);
        } else {
          setX(0);
        }
      }}
      onPointerCancel={() => { setDrag(null); setX(0); }}
      onClick={(e) => {
        // A finger tap without sliding does nothing (the slide submits); mouse and keyboard submit as usual.
        if (touch.current && !slid.current) e.preventDefault();
        touch.current = false;
      }}
      className="relative flex h-16 w-full touch-none select-none items-center justify-center overflow-hidden rounded-full bg-cta text-cta-ink shadow-[0_16px_30px_-18px_rgb(11_15_20/0.7)] transition disabled:cursor-not-allowed disabled:opacity-50">
      <span aria-hidden className="absolute left-1.5 top-1.5 grid h-[3.25rem] w-[3.25rem] place-items-center rounded-full bg-cta-ink text-cta"
        style={{ transform: `translateX(${x}px)`, transition: drag ? "none" : "transform 260ms cubic-bezier(.2,.8,.2,1)" }}>
        {pending ? (
          <span className="h-5 w-5 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />
        ) : (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        )}
      </span>
      <span className="slide-sheen pl-12 text-[15.5px] font-semibold normal-case">{pending ? (pendingLabel ?? "Saving…") : children}</span>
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
