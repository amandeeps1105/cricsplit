"use client";

import { useEffect, useRef, useState } from "react";
import { ui } from "@/components/ui";
import { discardPaymentProof } from "@/lib/actions/payments";
import { PROOF_MAX_INPUT_BYTES, PROOF_MAX_UPLOAD_BYTES, PROOF_TEXT, shrunkSize, sniffImage } from "@shared/proof";

export interface PickedProof {
  path: string;
  preview: string;
}

/** SHA-256 of the original file (the same screenshot can't prove two payments). */
async function sha256(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Shrunk on the phone before upload: longest side 1600 px, JPG (text stays readable). */
async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = shrunkSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/jpeg", 0.88));
}

/**
 * "Add payment screenshot" (section T): picks a PNG or JPG from the gallery (camera not
 * offered), shrinks it, uploads it through CricSplit's server and reports the file name.
 * A small preview with Change and Remove once it's up.
 */
export function ProofPicker({
  teamId, forPlayer, value, onChange, onUploading, compact = false, label = PROOF_TEXT.add,
}: {
  teamId: string;
  /** Captain/treasurer recording a payment: the player the screenshot belongs to (section T2). */
  forPlayer?: string;
  value: PickedProof | null;
  onChange: (proof: PickedProof | null, removed?: boolean) => void;
  onUploading?: (busy: boolean) => void;
  compact?: boolean;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (value?.preview) URL.revokeObjectURL(value.preview); }, [value?.preview]);

  function setUploading(b: boolean) {
    setBusy(b);
    onUploading?.(b);
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > PROOF_MAX_INPUT_BYTES) return setError(PROOF_TEXT.tooBig);
    const original = await file.arrayBuffer();
    if (!sniffImage(new Uint8Array(original.slice(0, 16)))) return setError(PROOF_TEXT.wrongType);
    setUploading(true);
    try {
      const [hash, small] = await Promise.all([sha256(original), shrink(file).catch(() => null)]);
      if (!small) return setError(PROOF_TEXT.unreadable);
      if (small.size > PROOF_MAX_UPLOAD_BYTES) return setError(PROOF_TEXT.tooBig);
      const body = new FormData();
      body.set("file", small, "screenshot.jpg");
      body.set("team", teamId);
      body.set("hash", hash);
      if (forPlayer) body.set("player", forPlayer);
      const res = await fetch("/api/payments/screenshot", { method: "POST", body, credentials: "same-origin" });
      const json = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
      if (!res.ok || !json.path) return setError(json.error ?? PROOF_TEXT.failed);
      const old = value;
      onChange({ path: json.path, preview: URL.createObjectURL(small) });
      if (old) void discardPaymentProof(old.path).catch(() => {});
    } catch {
      setError(navigator.onLine === false ? "You're offline. Connect and try again." : PROOF_TEXT.failed);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  function remove() {
    const old = value;
    onChange(null, true);
    if (old) void discardPaymentProof(old.path).catch(() => {});
  }

  return (
    <div data-testid="proof-picker">
      <input ref={input} type="file" accept="image/png,image/jpeg" className="sr-only" tabIndex={-1} aria-hidden
        data-testid="proof-input" onChange={(e) => void pick(e.target.files?.[0])} />
      {value ? (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-wash/60 p-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob:) */}
          <img src={value.preview} alt="Your payment screenshot" className="h-16 w-12 shrink-0 rounded-lg object-cover" />
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-pitch" data-testid="proof-done">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            Screenshot added
          </p>
          <button type="button" className={ui.buttonSmall} onClick={() => input.current?.click()} disabled={busy}>Change</button>
          <button type="button" className={`${ui.buttonSmall} text-owe`} onClick={remove} disabled={busy}>Remove</button>
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} disabled={busy}
          className={compact ? ui.buttonSmall
            : "flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/25 bg-wash/60 px-4 text-[15px] font-semibold text-ink transition active:scale-[0.99] disabled:opacity-70"}>
          {!compact && (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="8.5" cy="9.5" r="1.8" /><path d="M21 15.5l-5-5L6 20" /></svg>
          )}
          {busy ? "Uploading…" : label}
        </button>
      )}
      {value && busy && <p className={`${ui.hint} mt-1.5`}>Uploading…</p>}
      {error && <p className={`${ui.error} mt-1.5`} role="alert">{error}</p>}
    </div>
  );
}
