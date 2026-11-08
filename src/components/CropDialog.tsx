"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ui } from "./ui";

const MAX_ZOOM = 4;

/**
 * Square crop with a round preview: drag to move, pinch / slider / wheel to
 * zoom. Returns a small WebP of exactly what's inside the circle's square.
 * Re-drawing on a canvas also drops photo metadata such as GPS location.
 */
export function CropDialog({
  file,
  title,
  outputSize = 400,
  onCancel,
  onDone,
}: {
  file: File;
  title: string;
  outputSize?: number;
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [view] = useState(() => (typeof window === "undefined" ? 300 : Math.min(320, window.innerWidth - 64)));
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const scaleFor = useCallback(
    (z: number) => (natural ? (view / Math.min(natural.w, natural.h)) * z : 1),
    [natural, view],
  );

  const clamp = useCallback(
    (x: number, y: number, z: number) => {
      if (!natural) return { x, y };
      const s = scaleFor(z);
      return {
        x: Math.min(0, Math.max(view - natural.w * s, x)),
        y: Math.min(0, Math.max(view - natural.h * s, y)),
      };
    },
    [natural, scaleFor, view],
  );

  // Centre the image once it has loaded.
  function onLoad() {
    const img = imgRef.current;
    if (!img) return;
    const n = { w: img.naturalWidth, h: img.naturalHeight };
    setNatural(n);
    const s = view / Math.min(n.w, n.h);
    setZoom(1);
    setPos({ x: (view - n.w * s) / 2, y: (view - n.h * s) / 2 });
  }

  // Zoom around the centre of the circle so the face stays put.
  const zoomTo = useCallback(
    (next: number) => {
      const z = Math.min(MAX_ZOOM, Math.max(1, next));
      setPos((p) => {
        const s0 = scaleFor(zoom);
        const s1 = scaleFor(z);
        const cx = (view / 2 - p.x) / s0;
        const cy = (view / 2 - p.y) / s0;
        return clamp(view / 2 - cx * s1, view / 2 - cy * s1, z);
      });
      setZoom(z);
    },
    [clamp, scaleFor, view, zoom],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
      const step = 12;
      if (e.key === "ArrowLeft") setPos((p) => clamp(p.x + step, p.y, zoom));
      if (e.key === "ArrowRight") setPos((p) => clamp(p.x - step, p.y, zoom));
      if (e.key === "ArrowUp") setPos((p) => clamp(p.x, p.y + step, zoom));
      if (e.key === "ArrowDown") setPos((p) => clamp(p.x, p.y - step, zoom));
      if (e.key === "+" || e.key === "=") zoomTo(zoom + 0.2);
      if (e.key === "-") zoomTo(zoom - 0.2);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clamp, onCancel, zoom, zoomTo]);

  function onPointerDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      zoomTo(pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist));
      return;
    }
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    setPos((p) => clamp(p.x + dx, p.y + dy, zoom));
  }

  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  }

  async function done() {
    const img = imgRef.current;
    if (!img || !natural) return;
    setBusy(true);
    try {
      const s = scaleFor(zoom);
      const canvas = document.createElement("canvas");
      canvas.width = outputSize;
      canvas.height = outputSize;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, -pos.x / s, -pos.y / s, view / s, view / s, 0, 0, outputSize, outputSize);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
      if (!blob) throw new Error("encode failed");
      onDone(blob);
    } catch {
      setError("That image couldn't be cropped. Try another one.");
      setBusy(false);
    }
  }

  const s = scaleFor(zoom);
  // Rendered at the top of the page so cards with animations can't trap it.
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      role="dialog" aria-modal="true" aria-labelledby="crop-title">
      <div className="w-full max-w-sm rounded-[1.6rem] bg-card p-5 shadow-2xl">
        <p id="crop-title" className="font-display text-lg font-extrabold capitalize">{title}</p>
        <p className="mt-0.5 text-sm text-muted">Drag to move. Pinch or use the slider to zoom.</p>

        <div
          className="relative mx-auto mt-4 touch-none select-none overflow-hidden rounded-2xl bg-panel"
          style={{ width: view, height: view, cursor: "grab" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={(e) => zoomTo(zoom - e.deltaY / 500)}
        >
          {src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img ref={imgRef} src={src} alt="" onLoad={onLoad} draggable={false}
              className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
              style={natural ? { width: natural.w * s, height: natural.h * s, transform: `translate(${pos.x}px, ${pos.y}px)` } : { opacity: 0 }} />
          )}
          {/* Round guide: what shows on the app; the corners are kept too. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl"
            style={{ boxShadow: "inset 0 0 0 9999px rgb(0 0 0 / 0.45)", WebkitMaskImage: "radial-gradient(circle at center, transparent 49.5%, black 50%)", maskImage: "radial-gradient(circle at center, transparent 49.5%, black 50%)" }} />
          <div aria-hidden className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/80" />
        </div>

        <label className="mt-4 flex items-center gap-3 normal-case">
          <span className="text-sm font-semibold text-muted">Zoom</span>
          <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom}
            onChange={(e) => zoomTo(Number(e.target.value))} className="w-full accent-[var(--color-outfield)]"
            aria-label="Zoom" />
        </label>

        {error && <p className={`${ui.error} mt-3`} role="alert">{error}</p>}

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className={ui.buttonGhost} disabled={busy}>Cancel</button>
          <button type="button" onClick={done} className={ui.button} disabled={busy || !natural}>
            {busy ? "Saving…" : "Use photo"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
