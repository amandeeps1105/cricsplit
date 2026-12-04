"use client";

import { useEffect, useState } from "react";
import { androidHandOff, handOffAllowed, inAppBrowser, type InApp } from "@shared/in-app";

const TRIED = "cricsplit-handoff-tried";

/**
 * Opened from WhatsApp (or Facebook/Instagram)? On Android, pass the page to the phone once:
 * the CricSplit app opens it if installed, otherwise the phone's own browser. If that doesn't
 * happen (or on iPhone, where a page can't leave by itself), a strip says how. See shared/in-app.ts.
 */
export function InAppBrowser() {
  const [inApp, setInApp] = useState<InApp>(null);
  const [link, setLink] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!handOffAllowed(window.location.pathname)) return;
    const found = inAppBrowser(navigator.userAgent);
    if (!found) return;
    // Read after the first paint, as the page's server copy can't know the browser.
    setInApp(found);
    if (found.os !== "android") return;
    const to = androidHandOff(window.location.href);
    setLink(to);
    let tried = false;
    try { tried = sessionStorage.getItem(TRIED) === "1"; sessionStorage.setItem(TRIED, "1"); } catch { /* private mode */ }
    if (!tried) window.location.href = to;
  }, []);

  if (!inApp || hidden) return null;
  return (
    <div role="note" data-testid="in-app-strip" className="relative z-30 flex items-center justify-center gap-3 bg-wash px-3 py-2 text-center text-xs font-semibold text-ink">
      {inApp.os === "android" && link ? (
        <span>
          You&apos;re inside {inApp.app}.{" "}
          <a href={link} className="underline">Open in your browser</a> to stay logged in.
        </span>
      ) : (
        <span>You&apos;re inside {inApp.app}. To stay logged in, tap ⋯ (or the compass) and choose Open in Safari.</span>
      )}
      <button type="button" onClick={() => setHidden(true)} aria-label="Hide this" className="px-1 text-base leading-none text-muted">×</button>
    </div>
  );
}
