"use client";

import { useEffect, useRef, useState } from "react";
import { ui } from "@/components/ui";
import { PayQr } from "@/components/PayQr";
import { appPayLink, appsFor, detectPlatform, upiLink, type PayApp, type Platform, type UpiPayment } from "@/lib/upi";

const LAST_APP = "cs-upi-app";
const MISSING = "#no-upi-app-";

function readLast(): PayApp | null {
  try {
    return (localStorage.getItem(LAST_APP) as PayApp | null) ?? null;
  } catch {
    return null;
  }
}
function saveLast(app: PayApp) {
  try {
    localStorage.setItem(LAST_APP, app);
  } catch {}
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older phones: copy through a hidden text box.
    const box = document.createElement("textarea");
    box.value = text;
    box.setAttribute("readonly", "");
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.appendChild(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}

/**
 * Pay by UPI: one button per app (Google Pay, PhonePe, Paytm, CRED, BHIM), so the
 * phone's default UPI app (often WhatsApp) doesn't take over. Remembers the last
 * app on this phone, says so if an app didn't open, and can copy the UPI ID
 * without ever showing it.
 */
export function UpiApps({
  payment,
  compactLabel,
  onPick,
}: {
  payment: UpiPayment;
  /** Show a single "Pay by UPI" button that opens the app list (for lists of people). */
  compactLabel?: string;
  onPick?: (app: PayApp) => void;
}) {
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [last, setLast] = useState<PayApp | null>(null);
  const [open, setOpen] = useState(!compactLabel);
  const [missing, setMissing] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = payment.amountPaise > 0;

  useEffect(() => {
    setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0));
    setLast(readLast());
    // If the app opened, this page went to the background: no "didn't open" message.
    const away = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
    // Android sends us back here (with a #no-upi-app-… mark) when the app isn't installed.
    const back = () => {
      if (location.hash.startsWith(MISSING)) {
        const id = location.hash.slice(MISSING.length);
        setMissing(appsFor("android").find((a) => a.id === id)?.label ?? "That app");
        history.replaceState(null, "", location.pathname + location.search);
      }
    };
    document.addEventListener("visibilitychange", away);
    window.addEventListener("pagehide", away);
    window.addEventListener("hashchange", back);
    back();
    return () => {
      away();
      document.removeEventListener("visibilitychange", away);
      window.removeEventListener("pagehide", away);
      window.removeEventListener("hashchange", back);
    };
  }, []);

  const apps = appsFor(platform ?? "android");
  const ordered = last ? [...apps.filter((a) => a.id === last), ...apps.filter((a) => a.id !== last)] : apps;
  const here = () => (typeof location === "undefined" ? undefined : location.origin + location.pathname + location.search);
  const hrefFor = (app: PayApp) =>
    platform && platform !== "other" ? appPayLink(app, platform, payment, `${here()}${MISSING}${app}`) : upiLink(payment);

  function picked(app: PayApp, label: string) {
    saveLast(app);
    setLast(app);
    setMissing(null);
    onPick?.(app);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (document.visibilityState === "visible") setMissing(label);
    }, 2500);
  }

  async function copy() {
    const ok = await copyText(payment.upiId);
    setCopied(ok ? "yes" : "no");
    setTimeout(() => setCopied(null), 3000);
  }

  const copyButton = (
    <button type="button" onClick={copy} className={compactLabel ? ui.buttonSmall : `${ui.buttonGhost} min-h-11 py-2 text-sm`}>
      {copied === "yes" ? "UPI ID copied" : copied === "no" ? "Couldn't copy" : "Copy UPI ID"}
    </button>
  );

  // Laptop or desktop: UPI apps can't open here, so scan the QR code with a phone.
  if (platform === "other") {
    return (
      <div className={compactLabel ? "w-full space-y-2" : "mt-4 space-y-2"}>
        <p className={`${ui.hint} ${compactLabel ? "" : "rounded-2xl bg-wash px-3.5 py-2.5"}`}>
          UPI apps open only on a phone. Scan this QR code with your phone, or copy the UPI ID.
        </p>
        <PayQr payment={payment} collapsed={!!compactLabel} label="Show QR code" />
        {copyButton}
      </div>
    );
  }

  if (compactLabel && !open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={ui.buttonSmallPrimary} aria-expanded="false">
        {compactLabel}
      </button>
    );
  }

  // Even rows: iPhone shows 4 apps (2 x 2); Android shows 5 plus "Other UPI app" (3 x 2).
  const otherInGrid = !compactLabel && ordered.length % 3 === 2;
  const otherLink = (
    <a href={ready ? upiLink(payment) : undefined} aria-disabled={!ready} onClick={() => picked("other_upi", "Your UPI app")}
      className={`${compactLabel ? ui.buttonSmall : otherInGrid
        ? "flex min-h-16 items-center justify-center rounded-2xl border border-line bg-card px-2 py-2 text-center text-sm font-semibold text-ink transition hover:bg-wash active:scale-[0.97]"
        : `${ui.buttonGhost} min-h-11 py-2 text-sm`} ${ready ? "" : "pointer-events-none opacity-60"}`}>
      Other UPI app
    </a>
  );

  return (
    <div className={compactLabel ? "w-full space-y-2" : "mt-4 space-y-2.5"}>
      <p className={compactLabel ? "text-xs font-semibold text-muted" : "text-sm font-semibold text-muted"}>Pay with</p>
      <div className={compactLabel ? "flex flex-wrap gap-2" : `grid gap-2 ${ordered.length === 4 ? "grid-cols-2" : "grid-cols-3"}`}
        role="group" aria-label="Pay with">
        {ordered.map((a) => {
          const isLast = a.id === last;
          return (
            <a key={a.id} href={ready ? hrefFor(a.id) : undefined} aria-disabled={!ready} onClick={() => picked(a.id, a.label)}
              className={
                compactLabel
                  ? `${isLast ? ui.buttonSmallPrimary : ui.buttonSmall} ${ready ? "" : "pointer-events-none opacity-60"}`
                  : `relative flex min-h-[5.5rem] flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-2.5 text-center text-[13px] font-semibold transition active:scale-[0.97] ${
                      isLast ? "border-ink bg-card text-ink ring-1 ring-ink" : "border-line bg-card text-ink hover:bg-wash"
                    } ${ready ? "" : "pointer-events-none opacity-60"}`
              }>
              {!compactLabel && (
                <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-wash font-display text-[15px] font-bold">
                  {a.label.split(/\s+/).length > 1 ? a.label.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() : a.label.slice(0, 2)}
                </span>
              )}
              {a.label}
              {isLast && !compactLabel && (
                <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-cta text-cta-ink">
                  <span className="sr-only">Last used</span>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7" /></svg>
                </span>
              )}
            </a>
          );
        })}
        {otherInGrid && otherLink}
      </div>
      <div className={compactLabel ? "flex flex-wrap gap-2" : otherInGrid ? "grid" : "grid grid-cols-2 gap-2"}>
        {!otherInGrid && otherLink}
        {copyButton}
      </div>
      {!compactLabel && <PayQr payment={payment} collapsed />}
      {missing && (
        <p role="status" className="rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm text-gold-ink">
          {missing} didn&apos;t open? It may not be on this phone. Try another app, or copy the UPI ID and pay in any UPI app.
        </p>
      )}
    </div>
  );
}
