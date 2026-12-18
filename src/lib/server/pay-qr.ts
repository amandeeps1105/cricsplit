import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { upiLink } from "@shared/upi";

/**
 * The QR code image sent in the "match finalized" WhatsApp message (paying by QR, 28 Nov 2026).
 * Meta fetches the image from /api/qr/<token>.png when it sends the message. The token carries
 * the payment details, encrypted and sealed (AES-256-GCM) with a key made from CRON_SECRET: nobody
 * can read the UPI ID from the link (it lands in Vercel's logs and at Meta), nobody can make a QR
 * that looks like CricSplit's, and it expires after a week (code review finding 6, 18 Dec 2026).
 * The player still sees the UPI ID in his UPI app after scanning, as with any UPI QR.
 *
 * Old links (before 18 Dec) were only signed ("<details>.<signature>", readable). They are still
 * accepted until they expire on their own, a week after they were made; after 26 Dec 2026 the
 * old reader (readSignedToken) can be deleted.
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

/** A separate key for encrypting (never the same key for two jobs). */
function sealingKey(secret = process.env.CRON_SECRET): Buffer | null {
  if (!secret) return null;
  return createHmac("sha256", secret).update("cricsplit:pay-qr:v2-seal").digest();
}

const b64 = (b: Buffer) => b.toString("base64url");
/** New tokens start with this; old signed ones start with base64 JSON ("eyJ…"), so they can't clash. */
const SEALED = "q2";

/** "q2.<iv + encrypted details + seal>", or null when the server key isn't set. */
export function payQrToken(d: PayQrData, now = Date.now(), secret?: string): string | null {
  const key = sealingKey(secret);
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plain = Buffer.from(JSON.stringify({ u: d.upiId, n: d.payeeName, a: d.amountPaise, t: d.note, e: now + WEEK_MS }));
  const sealed = Buffer.concat([iv, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
  return `${SEALED}.${b64(sealed)}`;
}

/** The details in a token, or null if it was changed, has expired or isn't ours. */
export function readPayQrToken(token: string, now = Date.now(), secret?: string): PayQrData | null {
  if (token.length > 2000) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const raw = parts[0] === SEALED ? openSealedToken(parts[1], secret) : readSignedToken(parts[0], parts[1], secret);
  return raw ? checkDetails(raw, now) : null;
}

function openSealedToken(body: string, secret?: string): string | null {
  const key = sealingKey(secret);
  if (!key) return null;
  const buf = Buffer.from(body, "base64url");
  if (buf.length < 12 + 16 + 1) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(buf.length - 16));
    return Buffer.concat([decipher.update(buf.subarray(12, buf.length - 16)), decipher.final()]).toString("utf8");
  } catch {
    return null; // changed, or sealed with another key
  }
}

/** Old links (signed, not encrypted). Delete after 26 Dec 2026: none can still be valid by then. */
function readSignedToken(body: string, sig: string, secret?: string): string | null {
  const key = signingKey(secret);
  if (!key) return null;
  const want = createHmac("sha256", key).update(body).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  return Buffer.from(body, "base64url").toString("utf8");
}

function checkDetails(json: string, now: number): PayQrData | null {
  try {
    const d = JSON.parse(json) as { u?: unknown; n?: unknown; a?: unknown; t?: unknown; e?: unknown };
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
