"use client";

import { useState } from "react";
import { ui } from "@/components/ui";

/**
 * Download the match PDF (owner, 12 Dec 2026). On a phone (CricSplit added to the home screen has
 * no browser bar, so an opened PDF had no Back, Share or Save) it opens the phone's Share sheet:
 * Save to Files, WhatsApp, Print, AirDrop. On a computer it downloads. If the phone wants a second
 * tap before sharing (iPhones do after a wait), the button turns into "Save or share the PDF".
 */
export function DownloadPdfButton({ matchId }: { matchId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<File | null>(null);

  const phone = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  async function share(file: File) {
    try {
      await navigator.share({ files: [file], title: file.name });
      setReady(null);
    } catch (e) {
      const name = (e as Error)?.name;
      if (name === "AbortError") { setReady(null); return; }
      if (name === "NotAllowedError") { setReady(file); return; }
      throw e;
    }
  }

  function download(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function go() {
    if (ready) { await share(ready).catch(() => setError("Couldn't open the share options. Try again.")); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/statements/${matchId}`, { method: "POST", headers: { "x-cricsplit-fetch": "1" } });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(j?.error ?? "Couldn't make the PDF. Try again.");
        return;
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "CricSplit-match.pdf";
      const file = new File([await res.blob()], name, { type: "application/pdf" });
      if (phone() && navigator.canShare?.({ files: [file] })) await share(file);
      else download(file);
    } catch {
      setError("Couldn't make the PDF. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <button type="button" onClick={go} disabled={busy} className={ready ? ui.buttonSmallPrimary : ui.buttonSmall} data-testid="download-pdf">
        {busy ? "Making the PDF…" : ready ? "Save or share the PDF" : "Download match PDF"}
      </button>
      {error && <p className={`${ui.error} mt-2`} role="alert">{error}</p>}
    </div>
  );
}
