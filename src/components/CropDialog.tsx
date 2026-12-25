"use client";

import { Pending } from "./forms";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Cropper, { type Area } from "react-easy-crop";
import { ui } from "./ui";

const MAX_ZOOM = 4;

/**
 * Square crop with a round guide (react-easy-crop): drag in any direction,
 * pinch, scroll or use the slider to zoom, Reset to start again. Returns a
 * small WebP of exactly the square behind the circle. Re-drawing on a canvas
 * also drops photo metadata such as GPS location.
 */
export function CropDialog({
  file,
  title,
  outputSize = 400,
  onCancel,
  onDone,
  shape = "round",
}: {
  file: File;
  title: string;
  outputSize?: number;
  /** The guide drawn over the picture: a circle for profile photos, a rounded square for team logos. */
  shape?: "round" | "square";
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const onCropComplete = useCallback((_: Area, pixels: Area) => setArea(pixels), []);

  function reset() {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  }

  async function done() {
    if (!src || !area) return;
    setBusy(true);
    try {
      const img = await loadImage(src);
      const canvas = document.createElement("canvas");
      canvas.width = outputSize;
      canvas.height = outputSize;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, outputSize, outputSize);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
      if (!blob) throw new Error("encode failed");
      onDone(blob);
    } catch {
      setError("That image couldn't be cropped. Try another one.");
      setBusy(false);
    }
  }

  // Rendered at the top of the page so cards with animations can't trap it.
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      role="dialog" aria-modal="true" aria-labelledby="crop-title">
      <div className="w-full max-w-sm rounded-[1.75rem] bg-card p-5 shadow-2xl">
        <p id="crop-title" className="font-display text-lg font-semibold capitalize">{title}</p>
        <p className="mt-0.5 text-sm text-muted">Drag to move. Pinch or use the slider to zoom.</p>

        <div className="relative mx-auto mt-4 aspect-square w-full max-w-[320px] touch-none select-none overflow-hidden rounded-2xl bg-panel"
          data-testid="crop-area">
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              minZoom={1}
              maxZoom={MAX_ZOOM}
              aspect={1}
              cropShape={shape === "round" ? "round" : "rect"}
              showGrid={false}
              objectFit="cover"
              zoomSpeed={0.4}
              keyboardStep={12}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
              style={{ cropAreaStyle: { border: "2px solid rgb(255 255 255 / 0.85)", color: "rgb(0 0 0 / 0.45)", ...(shape === "square" ? { borderRadius: "32%" } : {}) } }}
            />
          )}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <label htmlFor="crop-zoom" className="text-sm font-semibold text-muted">Zoom</label>
          <input id="crop-zoom" type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))} className="min-w-0 flex-1 accent-[var(--color-outfield)]"
            aria-label="Zoom" />
          <button type="button" onClick={reset} className="text-sm font-semibold text-pitch underline-offset-2 hover:underline"
            disabled={busy}>Reset</button>
        </div>

        {error && <p className={`${ui.error} mt-3`} role="alert">{error}</p>}

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className={ui.buttonGhost} disabled={busy}>Cancel</button>
          <button type="button" onClick={done} className={ui.button} disabled={busy || !area}>
            {busy ? <Pending>Saving…</Pending> : "Use photo"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
