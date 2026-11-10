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
          className="pointer-events-auto max-w-sm rounded-xl bg-turf px-4 py-2.5 text-sm font-medium text-pitch shadow-lg ring-1 ring-outfield/20">
          {message}
        </button>
      )}
    </div>
  );
}
