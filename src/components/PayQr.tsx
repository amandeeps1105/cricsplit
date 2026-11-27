"use client";

import { useEffect, useState } from "react";
import { ui } from "@/components/ui";
import { upiLink, type UpiPayment } from "@/lib/upi";

/**
 * A UPI QR code for this payment: scan it with any UPI app on a phone. For paying from
 * a laptop, or from a different phone. It holds the same details as the Pay buttons
 * (UPI ID, name, amount, note); the UPI ID is never shown as text here.
 * The QR library loads only when the code is first shown.
 */
export function PayQr({ payment, collapsed, label = "Paying from another phone? Show QR code" }: {
  payment: UpiPayment;
  /** Start hidden behind a button (phones, where the app buttons come first). */
  collapsed?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(!collapsed);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const ready = payment.amountPaise > 0;
  const link = ready ? upiLink(payment) : null;

  useEffect(() => {
    if (!open || !link) return;
    let live = true;
    import("qrcode")
      .then((q) => q.toDataURL(link, { margin: 1, width: 480, errorCorrectionLevel: "M", color: { dark: "#0b0f14", light: "#ffffff" } }))
      .then((url) => { if (live) { setSrc(url); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [open, link]);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-expanded="false" className={`${ui.buttonGhost} min-h-11 w-full py-2 text-sm`}>
        {label}
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4 text-center" data-testid="pay-qr">
      <p className="text-sm font-semibold">Scan with any UPI app</p>
      {!ready ? (
        <p className={`${ui.hint} mt-2`}>Enter the amount first.</p>
      ) : failed ? (
        <p className={`${ui.hint} mt-2`}>Couldn&apos;t make the QR code. Copy the UPI ID instead.</p>
      ) : (
        <div className="mx-auto mt-3 grid aspect-square w-full max-w-[13rem] place-items-center rounded-xl bg-white p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made in the browser */}
          {src ? <img src={src} alt="UPI QR code for this payment" className="h-full w-full [image-rendering:pixelated]" /> : <span className={ui.hint}>Making QR code…</span>}
        </div>
      )}
      <p className={`${ui.hint} mt-2`}>
        Open GPay, PhonePe, Paytm or any UPI app on your phone and scan. The amount{payment.payRef ? " and reference" : ""} fill in by themselves.
      </p>
      {collapsed && (
        <button type="button" onClick={() => setOpen(false)} className="mt-2 text-xs font-semibold text-muted underline underline-offset-2">
          Hide QR code
        </button>
      )}
    </div>
  );
}
