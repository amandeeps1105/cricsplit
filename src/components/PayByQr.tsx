"use client";

import { useEffect, useState } from "react";
import { ui } from "@/components/ui";
import { detectPlatform, upiLink, type Platform, type UpiPayment } from "@/lib/upi";
import { formatRupees } from "@/lib/money/split";

/*
 * Paying by QR (owner, 28 Nov 2026). On the first real match every UPI app refused
 * CricSplit's "Make Payment" links to a personal UPI ID ("You've exceeded the bank limit"):
 * UPI apps no longer let another app start a payment to a person. Scanning a QR code works,
 * because the player starts the payment himself (tested with ₹1 in PhonePe, Google Pay, CRED).
 * So the QR comes first: on a phone the player saves it to his photos and scans it from the
 * gallery in his UPI app; on a laptop he scans it with his phone.
 */

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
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
 * The QR code with a caption under it ("₹273 to Amandeep", the reference), so it's easy to
 * find among the photos. Scanners find the code inside the picture, caption and all.
 */
async function qrImage(payment: UpiPayment, caption: string[]): Promise<{ url: string; blob: Blob | null }> {
  const q = await import("qrcode");
  const size = 640;
  const pad = 48;
  const lineH = 44;
  const canvas = document.createElement("canvas");
  canvas.width = size + pad * 2;
  canvas.height = size + pad * 2 + caption.length * lineH + 24;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const code = document.createElement("canvas");
  await q.toCanvas(code, upiLink(payment), { margin: 0, width: size, errorCorrectionLevel: "M", color: { dark: "#0b0f14", light: "#ffffff" } });
  ctx.drawImage(code, pad, pad, size, size);
  ctx.fillStyle = "#0b0f14";
  ctx.textAlign = "center";
  caption.forEach((line, i) => {
    ctx.font = i === 0 ? "600 34px system-ui, sans-serif" : "26px ui-monospace, monospace";
    ctx.fillText(line, canvas.width / 2, size + pad * 2 + i * lineH + 12);
  });
  // The file for "Save QR to Photos" is made here, straight from the drawing, so the tap can open the
  // share sheet at once: iPhone only allows it right after a tap, and reading a data: address back with
  // fetch is blocked by our security rules (connect-src). Both broke the button on iPhone (29 Nov 2026).
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  return { url: canvas.toDataURL("image/png"), blob };
}

export function PayByQr({
  payment,
  payTo,
  compactLabel,
  onSaved,
}: {
  payment: UpiPayment;
  /** First name of who gets the money, for the caption and buttons. */
  payTo: string;
  /** Start folded behind one button (lists of people to pay back). */
  compactLabel?: string;
  /** The player saved or shared the QR (so the next step can say "Paid?"). */
  onSaved?: () => void;
}) {
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [open, setOpen] = useState(!compactLabel);
  const [src, setSrc] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState<"yes" | "no" | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const ready = payment.amountPaise > 0;
  const link = ready ? upiLink(payment) : null;
  const fileName = `CricSplit-pay-${payment.payRef ?? payTo}-${Math.round(payment.amountPaise / 100)}.png`.replace(/[^A-Za-z0-9.-]/g, "-");

  useEffect(() => {
    setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0));
  }, []);

  useEffect(() => {
    if (!open || !link) return;
    let live = true;
    const caption = [`${formatRupees(payment.amountPaise)} to ${payTo}`, ...(payment.payRef ? [payment.payRef] : [])];
    qrImage(payment, caption)
      .then(({ url, blob }) => {
        if (!live) return;
        setSrc(url);
        setFile(blob ? new File([blob], fileName, { type: "image/png" }) : null);
        setFailed(false);
      })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
    // The image depends only on what's in the link and the caption.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, link, payTo, payment.payRef, fileName]);

  async function save() {
    if (!src) return;
    // iPhone: the share sheet's "Save Image" puts it in Photos, where UPI apps look. Nothing is awaited
    // before share(), so Safari still counts it as the tap.
    if (platform === "ios") {
      if (file && typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        try {
          await navigator.share({ files: [file] });
          setSaved("yes");
          onSaved?.();
        } catch (e) {
          // Closing the share sheet isn't a failure.
          if (!(e instanceof DOMException && e.name === "AbortError")) setSaved("no");
        }
      } else {
        setSaved("no");
      }
      return;
    }
    // Android (and anything else): a download, which shows up in the gallery.
    try {
      const a = document.createElement("a");
      a.href = src;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setSaved("yes");
      onSaved?.();
    } catch {
      setSaved("no");
    }
  }

  async function copy() {
    const ok = await copyText(payment.upiId);
    setCopied(ok ? "yes" : "no");
    setTimeout(() => setCopied(null), 3000);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-expanded="false" className={ui.buttonSmallPrimary}>
        {compactLabel}
      </button>
    );
  }

  const phone = platform === "android" || platform === "ios";
  const small = !!compactLabel;
  const ios = platform === "ios";
  const saveLabel = saved === "yes" ? "Saved. Now scan it in your UPI app"
    : saved === "no" ? (ios ? "Couldn't save. Press and hold the QR instead" : "Couldn't save. Take a screenshot instead")
    : ios ? "Save QR to Photos" : "Save QR to gallery";

  return (
    <div className={small ? "w-full space-y-2.5" : "mt-4 space-y-2.5"} data-testid="pay-qr" data-upi-link={link ?? undefined}>
      <div className="rounded-2xl border border-line bg-card p-4 text-center">
        {!ready ? (
          <p className={ui.hint}>Enter the amount first.</p>
        ) : failed ? (
          <p className={ui.hint}>Couldn&apos;t make the QR code. Copy the UPI ID instead.</p>
        ) : (
          <div className={`mx-auto grid min-h-40 w-full place-items-center rounded-xl bg-white p-1 ${small ? "max-w-[11rem]" : "max-w-[15rem]"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made in the browser */}
            {src ? <img src={src} alt={`UPI QR code: ${formatRupees(payment.amountPaise)} to ${payTo}`} className="h-full w-full" />
              : <span className={ui.hint}>Making QR code…</span>}
          </div>
        )}
        {phone ? (
          <ol className="mx-auto mt-3 max-w-xs space-y-1 text-left text-sm text-muted" aria-label="How to pay with the QR code">
            <li><span className="font-semibold text-ink">1.</span> Save the QR code{ios ? <> (or press and hold it, then tap <span className="font-semibold text-ink">Save to Photos</span>)</> : null}.</li>
            <li><span className="font-semibold text-ink">2.</span> In Google Pay, PhonePe, Paytm or any UPI app, tap <span className="font-semibold text-ink">Scan</span>, then the <span className="font-semibold text-ink">gallery</span> icon, and pick it.</li>
            <li><span className="font-semibold text-ink">3.</span> The amount{payment.payRef ? " and reference" : ""} fill in by themselves. Pay with your PIN.</li>
          </ol>
        ) : (
          <p className={`${ui.hint} mt-3`}>
            Scan with Google Pay, PhonePe, Paytm or any UPI app on your phone. The amount{payment.payRef ? " and reference" : ""} fill in by themselves.
          </p>
        )}
      </div>
      {phone && ready && !failed && (
        <button type="button" onClick={save} disabled={!src || (ios && !file)} className={`${small ? `${ui.buttonSmallPrimary} min-h-11 w-full` : ui.button} normal-case`}>
          {saveLabel}
        </button>
      )}
      <button type="button" onClick={copy} className={small ? `${ui.buttonSmall} w-full` : `${ui.buttonGhost} min-h-11 py-2 text-sm`}>
        {copied === "yes" ? "UPI ID copied" : copied === "no" ? "Couldn't copy" : "Or copy the UPI ID"}
      </button>
    </div>
  );
}
