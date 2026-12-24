"use client";

import { copyText } from "@/lib/copy";
import { useEffect, useState } from "react";
import { Ticket, TicketStub } from "@/components/Ticket";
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
  ticket,
}: {
  payment: UpiPayment;
  /** First name of who gets the money, for the caption and buttons. */
  payTo: string;
  /** Start folded behind one button (lists of people to pay back). */
  compactLabel?: string;
  /** The player saved or shared the QR (so the next step can say "Paid?"). */
  onSaved?: () => void;
  /** The Pay screen's look: the masked UPI ID under the ticket, and the button beside Save QR. */
  ticket?: { upiMasked: string | null; role: string; next: React.ReactNode };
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
      <button type="button" onClick={() => setOpen(true)} aria-expanded="false" className={ui.button}>
        {compactLabel}
      </button>
    );
  }

  const phone = platform === "android" || platform === "ios";
  const ios = platform === "ios";
  const saveLabel = saved === "yes" ? "Saved. Now scan it in your UPI app"
    : saved === "no" ? (ios ? "Couldn't save. Press and hold the QR instead" : "Couldn't save. Take a screenshot instead")
    : ios ? "Save QR to Photos" : "Save QR to gallery";
  const fills = `The amount${payment.payRef ? " and reference" : ""} fill${payment.payRef ? "" : "s"} in by ${payment.payRef ? "themselves" : "itself"}.`;
  const onStub = formatRupees(payment.amountPaise);
  const alt = `UPI QR code: ${formatRupees(payment.amountPaise)} to ${payTo}`;

  // The QR code on a ticket, the amount and reference on its stub. On Pay (`ticket`) also the masked UPI ID and the next step.
  return (
      <div className="w-full" data-testid="pay-qr" data-upi-link={link ?? undefined}>
        <Ticket className="qr-ticket" stub={
          <>
            <TicketStub amount top="Amount" main={<span className={onStub.length > 8 ? "text-base font-medium" : onStub.length > 6 ? "text-xl" : ""}>{onStub}</span>} />
            {payment.payRef && (
              <div className="mt-3.5" data-testid="pay-ref">
                <p className="text-[13px] text-white/85">Reference</p>
                <p className="numerals text-[14px] font-semibold">{payment.payRef}</p>
              </div>
            )}
          </>
        }>
          {!ready ? <span className="grid min-h-44 place-items-center text-center">Enter the amount first.</span>
            : failed ? <span className="grid min-h-44 place-items-center text-center">Couldn&apos;t make the QR code. Copy the UPI ID instead.</span>
            : (
              // Always black on white, so every UPI app can read it. The saved picture also has the amount and reference under the code.
              <span className="mx-auto grid aspect-square w-full max-w-[13rem] items-start justify-items-center overflow-hidden rounded-[1.125rem] bg-white sm:max-w-[15rem]">
                {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made in the browser */}
                {src ? <img src={src} alt={alt} className="aspect-[736/708] w-full object-cover object-top" /> : <span className="self-center text-sm text-[#4d5966]">Making QR code…</span>}
              </span>
            )}
        </Ticket>
        {ticket && <div className="mt-3 flex min-h-11 items-center justify-between gap-3 px-2 text-[15px] text-muted">
          <span className="min-w-0 break-words">{ticket.role}&apos;s UPI ID <b className="font-semibold text-ink">{ticket.upiMasked}</b></span>
          <button type="button" onClick={copy} aria-label={copied === "yes" ? "UPI ID copied" : copied === "no" ? "Couldn't copy" : "Copy the UPI ID"}
            className="min-h-11 shrink-0 font-semibold text-muted underline underline-offset-[3px]">
            {copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy" : "Copy"}
          </button>
        </div>}
        {phone ? (
          <ol className={`mx-2 mb-4 grid gap-[0.4375rem] text-[15px] text-muted ${ticket ? "mt-1.5" : "mt-4"}`} aria-label="How to pay with the QR code">
            <li>1. Save the QR code{ios ? " (or press and hold it, then tap Save to Photos)" : " to your gallery"}.</li>
            <li>2. In any UPI app, tap Scan, then the gallery icon, and pick it.</li>
            <li>3. {fills} Pay with your PIN, then come back here.</li>
          </ol>
        ) : (
          <p className={`mx-2 mb-4 text-[15px] text-muted ${ticket ? "mt-1.5" : "mt-4"}`}>
            Scan with Google Pay, PhonePe, Paytm or any UPI app on your phone. {fills}
          </p>
        )}
        <div className="flex gap-2.5">
          {phone && ready && !failed && (
            <button type="button" onClick={save} disabled={!src || (ios && !file)} aria-label={saveLabel}
              className={ticket ? `${ui.buttonGhost} !w-auto shrink-0` : `${ui.button} !w-auto flex-1`}>
              {saved === "yes" ? "Saved" : "Save QR"}
            </button>
          )}
          {ticket ? ticket.next : (
            <button type="button" onClick={copy} className={`${ui.buttonGhost} !w-auto flex-1`}>
              {copied === "yes" ? "UPI ID copied" : copied === "no" ? "Couldn't copy" : "Copy UPI ID"}
            </button>
          )}
        </div>
        {saved && <p className={`${ui.hint} mt-2 text-center`} role="status">{saveLabel}.</p>}
      </div>
  );
}
