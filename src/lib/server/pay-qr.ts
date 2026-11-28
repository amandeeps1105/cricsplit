import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { upiLink } from "@shared/upi";

/**
 * The QR code image sent in the "match finalized" WhatsApp message (paying by QR, 28 Nov 2026).
 * Meta fetches the image from /api/qr/<token>.png when it sends the message. The token carries
 * the payment details, signed with a key made from CRON_SECRET, so nobody can make a QR that
 * looks like CricSplit's, and it expires after a week. The UPI ID is inside the token (Meta and
 * the player see it in their UPI app anyway) but is never shown as text on our pages.
 */
export type PayQrData = {
  /** The collector's real UPI ID. */
  upiId: string;
  payeeName: string;
  amountPaise: number;
  /** The UPI note, reference first (payNote). */
  note: string;
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function signingKey(secret = process.env.CRON_SECRET): Buffer | null {
  if (!secret) return null;
  return createHmac("sha256", secret).update("cricsplit:pay-qr:v1").digest();
}

const b64 = (b: Buffer) => b.toString("base64url");

/** "<details>.<signature>", or null when the server key isn't set. */
export function payQrToken(d: PayQrData, now = Date.now(), secret?: string): string | null {
  const key = signingKey(secret);
  if (!key) return null;
  const body = b64(Buffer.from(JSON.stringify({ u: d.upiId, n: d.payeeName, a: d.amountPaise, t: d.note, e: now + WEEK_MS })));
  return `${body}.${b64(createHmac("sha256", key).update(body).digest())}`;
}

/** The details in a token, or null if it was changed, has expired or isn't ours. */
export function readPayQrToken(token: string, now = Date.now(), secret?: string): PayQrData | null {
  const key = signingKey(secret);
  if (!key || token.length > 2000) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const want = createHmac("sha256", key).update(body).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const d = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { u?: unknown; n?: unknown; a?: unknown; t?: unknown; e?: unknown };
    if (typeof d.e !== "number" || d.e < now) return null;
    if (typeof d.u !== "string" || typeof d.n !== "string" || typeof d.t !== "string") return null;
    if (typeof d.a !== "number" || !Number.isInteger(d.a) || d.a <= 0) return null;
    return { upiId: d.u, payeeName: d.n, amountPaise: d.a, note: d.t };
  } catch {
    return null;
  }
}

/** The public address of the QR image, for the WhatsApp message header. */
export function payQrUrl(baseUrl: string, d: PayQrData, now = Date.now(), secret?: string): string | null {
  const token = payQrToken(d, now, secret);
  return token ? `${baseUrl.replace(/\/$/, "")}/api/qr/${token}.png` : null;
}

/** The QR code as an SVG (for the wide WhatsApp picture). */
export async function payQrSvg(d: PayQrData): Promise<string> {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toString(upiLink({ upiId: d.upiId, payeeName: d.payeeName, amountPaise: d.amountPaise, note: d.note }), {
    type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#0b0f14", light: "#ffffff" },
  });
}

/** The QR code as a square PNG: the same UPI details as the Pay screen's QR. */
export async function payQrPng(d: PayQrData): Promise<Buffer> {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toBuffer(upiLink({ upiId: d.upiId, payeeName: d.payeeName, amountPaise: d.amountPaise, note: d.note }), {
    type: "png", margin: 4, width: 720, errorCorrectionLevel: "M", color: { dark: "#0b0f14", light: "#ffffff" },
  });
}
