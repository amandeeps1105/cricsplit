"use client";

import { useEffect, useState } from "react";
import { ui } from "./ui";
import { BrandMark } from "./Brand";

const HIDE_KEY = "cs-install-hidden-until";
const HIDE_DAYS = 30;

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Kind = "android-button" | "android-menu" | "ios-safari" | "ios-other";

declare global {
  interface Window { __csInstall?: InstallEvent | null }
}

/** Which way of adding to the Home Screen this phone needs, or null when it doesn't apply. */
function detect(): Kind | null {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia("(display-mode: standalone)").matches || nav.standalone) return null; // already installed
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|Line\/|WhatsApp/.test(ua) ? "ios-other" : "ios-safari";
  if (/Android/.test(ua)) return window.__csInstall ? "android-button" : "android-menu";
  return null; // computers: not needed
}

function hidden() {
  try {
    return Number(localStorage.getItem(HIDE_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

/**
 * "Add CricSplit to your Home Screen", on the Home page. Android gets a button
 * that opens the phone's own install box; iPhone gets the two Safari steps
 * (Apple doesn't let websites offer it). Gone once installed; "Not now" hides it for 30 days.
 */
export function InstallCard() {
  const [kind, setKind] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (hidden()) return;
    setKind(detect());
    const ready = () => setKind((k) => (k === "android-menu" ? "android-button" : k));
    const installed = () => setKind(null);
    window.addEventListener("cs-installable", ready);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("cs-installable", ready);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  if (!kind) return null;

  function notNow() {
    try { localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_DAYS * 24 * 3600 * 1000)); } catch {}
    setKind(null);
  }

  async function install() {
    const e = window.__csInstall;
    if (!e) return setKind("android-menu");
    setBusy(true);
    await e.prompt();
    const { outcome } = await e.userChoice;
    window.__csInstall = null; // Chrome offers it once per page
    setBusy(false);
    setKind(outcome === "accepted" ? null : "android-menu");
  }

  return (
    <section aria-labelledby="install-title" className={`${ui.card} mt-4 flex gap-3.5 p-4`}>
      <BrandMark size={44} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 id="install-title" className="font-semibold">Add CricSplit to your Home Screen</h2>
        {kind === "android-button" && (
          <p className="mt-0.5 text-sm text-muted">Open it in one tap, full screen, like an app.</p>
        )}
        {kind === "android-menu" && (
          <p className="mt-0.5 text-sm text-muted">
            Tap your browser&apos;s menu <Dots /> and choose <b className="text-ink">Add to Home screen</b> or <b className="text-ink">Install app</b>.
          </p>
        )}
        {kind === "ios-safari" && (
          <ol className="mt-1 space-y-1 text-sm text-muted">
            <li>1. Tap <b className="text-ink">Share</b> <ShareIcon /> at the bottom of Safari.</li>
            <li>2. Scroll down and tap <b className="text-ink">Add to Home Screen</b>.</li>
          </ol>
        )}
        {kind === "ios-other" && (
          <p className="mt-0.5 text-sm text-muted">
            On iPhone this works from <b className="text-ink">Safari</b>. Open {location.host} in Safari, then tap Share and <b className="text-ink">Add to Home Screen</b>.
          </p>
        )}
        <div className="mt-3 flex items-center gap-3">
          {kind === "android-button" && (
            <button type="button" onClick={install} disabled={busy} className={ui.buttonSmallPrimary}>{busy ? "Opening…" : "Install CricSplit"}</button>
          )}
          <button type="button" onClick={notNow} className="text-sm font-semibold text-muted hover:text-ink">Not now</button>
        </div>
      </div>
    </section>
  );
}

function ShareIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-label="the Share icon" role="img" className="inline -translate-y-0.5 text-[#0a84ff]">
      <path d="M12 3v12M8 7l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Dots() {
  return <b aria-label="(three dots)" className="text-ink">⋮</b>;
}
