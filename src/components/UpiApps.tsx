"use client";

import { useEffect, useRef, useState } from "react";
import { ui } from "@/components/ui";
import { PayQr } from "@/components/PayQr";
import { appPayLink, appsFor, detectPlatform, upiLink, type PayApp, type Platform, type UpiPayment } from "@/lib/upi";
import { formatRupees } from "@/lib/money/split";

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

/** Logo files in public/upi-apps, sized so the four look the same size on their white tiles. */
const LOGO: Partial<Record<PayApp, { src: string; h: number }>> = {
  gpay: { src: "/upi-apps/gpay.svg", h: 28 },
  phonepe: { src: "/upi-apps/phonepe.svg", h: 30 },
  paytm: { src: "/upi-apps/paytm.svg", h: 24 },
  cred: { src: "/upi-apps/cred.svg", h: 30 },
};

/**
 * Pay by UPI: pick an app (Google Pay, PhonePe, Paytm, CRED), then Make Payment opens that
 * app with the amount and note filled in, so the phone's default UPI app (often WhatsApp)
 * doesn't take over. The last app used on this phone starts picked. Says so if the app
 * didn't open, and can copy the UPI ID without ever showing it. On a laptop: a QR code.
 */
export function UpiApps({
  payment,
  compactLabel,
  payTo,
  onPick,
}: {
  payment: UpiPayment;
  /** Show a single "Pay by UPI" button that opens the app list (for lists of people). */
  compactLabel?: string;
  /** First name on the Make Payment button ("Make Payment ₹450 to Rahul"). */
  payTo?: string;
  onPick?: (app: PayApp) => void;
}) {
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [chosen, setChosen] = useState<PayApp | null>(null);
  const [open, setOpen] = useState(!compactLabel);
  const [missing, setMissing] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = payment.amountPaise > 0;

  useEffect(() => {
    const p = detectPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0);
    setPlatform(p);
    const last = readLast();
    setChosen(last && appsFor(p).some((a) => a.id === last) ? last : null);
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
  const here = () => (typeof location === "undefined" ? undefined : location.origin + location.pathname + location.search);
  const hrefFor = (app: PayApp) =>
    platform && platform !== "other" ? appPayLink(app, platform, payment, `${here()}${MISSING}${app}`) : upiLink(payment);
  const chosenApp = apps.find((a) => a.id === chosen) ?? null;
  const canPay = ready && !!chosenApp;

  function choose(app: PayApp) {
    setChosen(app);
    setMissing(null);
    onPick?.(app);
  }

  function paid() {
    if (!chosenApp) return;
    saveLast(chosenApp.id);
    setMissing(null);
    onPick?.(chosenApp.id);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (document.visibilityState === "visible") setMissing(chosenApp.label);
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

  const small = !!compactLabel;
  const makeClass = `${small ? `${ui.buttonSmallPrimary} min-h-11 w-full disabled:opacity-50` : ui.button} normal-case`;
  const makeLabel = `Make Payment${ready ? ` ${formatRupees(payment.amountPaise)}` : ""}${payTo ? ` to ${payTo}` : ""}`;
  return (
    <div className={small ? "w-full space-y-2.5" : "mt-4 space-y-2.5"}>
      <p className={small ? "text-xs font-semibold text-muted" : "text-sm font-semibold text-muted"} id={undefined}>Pay with</p>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pay with">
        {apps.map((a) => {
          const on = a.id === chosen;
          const logo = LOGO[a.id];
          return (
            <button key={a.id} type="button" role="radio" aria-checked={on} aria-label={a.label} onClick={() => choose(a.id)}
              className={`relative grid place-items-center rounded-2xl border bg-white px-3 transition active:scale-[0.97] ${
                small ? "h-14" : "h-[4.5rem]"} ${on ? "border-pitch ring-2 ring-pitch" : "border-line hover:border-ink/40"}`}>
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- small local SVG logos
                <img src={logo.src} alt="" aria-hidden draggable={false}
                  style={{ height: small ? Math.round(logo.h * 0.8) : logo.h }} className="pointer-events-none max-w-[80%] select-none object-contain" />
              ) : (
                <span className="text-sm font-semibold text-[#0b0f14]">{a.label}</span>
              )}
              {on && (
                <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-pitch text-white">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7" /></svg>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {canPay && chosenApp ? (
        <a href={hrefFor(chosenApp.id)} onClick={paid} className={makeClass}>{makeLabel}</a>
      ) : (
        <button type="button" disabled className={makeClass}>{makeLabel}</button>
      )}
      {!chosenApp && <p className={`${ui.hint} text-center ${small ? "text-xs" : ""}`}>Pick the app you&apos;ll pay with.</p>}
      {missing && (
        <p role="status" className="rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm text-gold-ink">
          {missing} didn&apos;t open? It may not be on this phone. Pick another app, or copy the UPI ID and pay in any UPI app.
        </p>
      )}
      <div className={small ? "flex flex-wrap gap-2" : "grid gap-2"}>{copyButton}</div>
      {!small && <PayQr payment={payment} collapsed />}
    </div>
  );
}
