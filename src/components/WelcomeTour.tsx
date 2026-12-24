"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ui } from "./ui";

const KEY = "cs-tour-done";
const SLIDES = [
  { img: "/guide/player-owe.webp", title: "This is what you owe", text: "Each team shows what you owe in total, and your share for every match." },
  { img: "/guide/player-pay.webp", title: "Tap Pay, save the QR code", text: "In any UPI app tap Scan, then the gallery icon, and pick it. The amount fills in by itself." },
  { img: "/guide/player-utr.webp", title: "Then tell the captain", text: "Then add the screenshot and submit. The captain approves it." },
];

/** Three quick slides for a new player, shown once on this phone. */
export function WelcomeTour() {
  const [step, setStep] = useState<number | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setStep(0);
    } catch {}
  }, []);
  useEffect(() => {
    if (step === null) return;
    first.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") done(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [step]);
  function done() {
    try { localStorage.setItem(KEY, "1"); } catch {}
    setStep(null);
  }
  if (step === null) return null;
  const s = SLIDES[step];
  const last = step === SLIDES.length - 1;
  // On <body>, so it stands above the bottom bar.
  return createPortal(
    <div className="fixed inset-0 z-[90] grid place-items-end bg-black/50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:place-items-center" role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby="tour-title"
        className="w-full max-w-sm overflow-hidden rounded-[2.125rem] border border-line bg-card text-ink shadow-[0_24px_60px_-12px_rgb(8_16_28/0.6)]">
        <div className="bg-wash px-5 pt-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.img} alt="" width={380} height={300} className="mx-auto max-h-60 w-auto rounded-t-xl border border-b-0 border-line object-cover object-top" />
        </div>
        <div className="p-5">
          <p className="text-sm text-muted">{step + 1} of {SLIDES.length}</p>
          <h2 id="tour-title" className="mt-0.5 font-display text-[1.375rem] font-[550] leading-tight tracking-[-0.02em]">{s.title}</h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{s.text}</p>
          <div className="mt-5 flex items-center justify-between gap-3">
            {last ? <span /> : (
              <button type="button" onClick={done} className="min-h-12 px-3 text-[15px] font-semibold text-muted">
                Skip
              </button>
            )}
            <button ref={first} type="button" onClick={() => (last ? done() : setStep(step + 1))}
              className={`${ui.button} !min-h-12 !w-auto px-8`}>
              {last ? "Got it" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
