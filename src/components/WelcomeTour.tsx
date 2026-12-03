"use client";

import { useEffect, useRef, useState } from "react";

const KEY = "cs-tour-done";
const SLIDES = [
  { img: "/guide/player-owe.webp", title: "This is what you owe", text: "Each team shows what you owe in total, and your share for every match." },
  { img: "/guide/player-pay.webp", title: "Tap Pay, save the QR code", text: "In any UPI app tap Scan, then the gallery icon, and pick it. The amount fills in by itself." },
  { img: "/guide/player-utr.webp", title: "Then tell the captain", text: "Choose the app you used and submit (the UTR is optional). The captain approves it." },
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
  return (
    <div className="fixed inset-0 z-[60] grid place-items-end bg-black/45 p-3 sm:place-items-center" role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby="tour-title"
        className="w-full max-w-sm overflow-hidden rounded-[1.75rem] bg-card shadow-2xl">
        <div className="sky px-5 pt-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.img} alt="" width={380} height={300} className="mx-auto max-h-60 w-auto rounded-t-xl border border-b-0 border-line object-cover object-top" />
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold text-muted">{step + 1} of {SLIDES.length}</p>
          <h2 id="tour-title" className="mt-1 font-display text-xl font-semibold">{s.title}</h2>
          <p className="mt-1.5 text-sm text-muted">{s.text}</p>
          <div className="mt-5 flex items-center justify-between gap-3">
            {last ? <span /> : (
              <button type="button" onClick={done} className="min-h-11 rounded-full px-3 py-2 text-sm font-semibold capitalize text-muted hover:text-ink">
                Skip
              </button>
            )}
            <button ref={first} type="button" onClick={() => (last ? done() : setStep(step + 1))}
              className="min-h-11 rounded-full bg-cta px-5 py-2.5 text-sm font-semibold capitalize text-cta-ink transition hover:opacity-90">
              {last ? "Got it" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
