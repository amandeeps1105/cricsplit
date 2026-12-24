"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A payment screenshot (section T): a small thumbnail or a "View screenshot" link that opens
 * it full screen (pinch to zoom, tap to zoom in, close button). The link is a 5-minute signed
 * link made on the server; `load` fetches a fresh one when it's needed later (admin view).
 */
export function ProofView({
  url, load, variant = "thumb", label = "View screenshot",
}: {
  url?: string | null;
  load?: () => Promise<{ url?: string; error?: string }>;
  variant?: "thumb" | "link";
  label?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [open]);

  async function show() {
    setError(null);
    if (url && !load) return setOpen(url);
    if (!load) return;
    setBusy(true);
    const r: { url?: string; error?: string } = await load().catch(() => ({ error: "The screenshot couldn't be opened. Try again." }));
    setBusy(false);
    if (r.url) setOpen(r.url);
    else setError(r.error ?? "The screenshot couldn't be opened. Try again.");
  }

  return (
    <>
      {variant === "thumb" && url ? (
        <button type="button" onClick={show} aria-label={label} data-testid="proof-thumb"
          className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-line bg-wash active:scale-95">
          {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link */}
          <img src={url} alt="" className="h-full w-full object-cover" />
        </button>
      ) : (
        <button type="button" onClick={show} disabled={busy} data-testid="proof-link"
          className="text-xs font-semibold text-ink underline underline-offset-2 disabled:opacity-60">
          {busy ? "Opening…" : label}
        </button>
      )}
      {error && <span className="ml-2 text-xs text-owe" role="alert">{error}</span>}
      {open && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Payment screenshot" data-testid="proof-full"
          className="fixed inset-0 z-[80] flex flex-col bg-black/95">
          <div className="flex items-center justify-between px-4 pb-2 pt-[max(env(safe-area-inset-top),12px)] text-white">
            <span className="text-sm text-white/70">Pinch or tap to zoom</span>
            <button type="button" onClick={() => setOpen(null)} autoFocus
              className="min-h-11 rounded-full bg-white/15 px-4 text-sm font-semibold">Close</button>
          </div>
          <div className="flex-1 overflow-auto [touch-action:pinch-zoom_pan-x_pan-y]">
            {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link */}
            <img src={open} alt="Payment screenshot" onClick={() => setZoom((z) => !z)}
              className={zoom ? "max-w-none w-[220%] cursor-zoom-out" : "mx-auto max-h-full w-auto max-w-full cursor-zoom-in object-contain"} />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
