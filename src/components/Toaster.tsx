"use client";

import { useEffect, useState } from "react";

const EVENT = "cs-toast";

/** Show a short confirmation at the top of the screen (survives the button's row disappearing). */
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

/** Rendered once in the layout. Shows the latest confirmation for a few seconds. */
export function Toaster() {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setMessage((e as CustomEvent<string>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[96] flex justify-center px-4">
      {message && (
        <button type="button" role="status" onClick={() => setMessage(null)}
          className="pointer-events-auto max-w-sm rounded-full bg-cta px-5 py-3 text-sm font-semibold text-cta-ink shadow-[0_16px_32px_-14px_rgb(11_15_20/0.55)]">
          {message}
        </button>
      )}
    </div>
  );
}
