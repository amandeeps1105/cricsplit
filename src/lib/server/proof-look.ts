import "server-only";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import sharp from "sharp";

/**
 * Whether two payment screenshots look the same (owner, 2 Jan 2027). The same picture from another phone or through WhatsApp is a
 * different file, so the exact check (proofFingerprint) misses it. Each screenshot gets a tiny grey copy, 96 by 192, and two are
 * "the same" when no single point differs by more than SAME. Measured on made-up receipts: re-saved and WhatsApp copies differ by 21 at
 * most, a real second payment (one digit of the UTR, or a minute later) by 29 or more. A cropped or edited picture isn't noticed.
 * It only ever warns: nothing is refused because of it.
 */
const W = 96, H = 192;
const SAME = 24;

export async function proofLook(clean: Uint8Array): Promise<Buffer> {
  return sharp(clean).greyscale().resize(W, H, { fit: "fill", kernel: "lanczos3" }).raw().toBuffer();
}

export function looksSame(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== W * H || b.length !== W * H) return false;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > SAME) return false;
  return true;
}

/** To and from the database (bytea as "\x..."), squeezed: a receipt is mostly empty, so about 1.5 KB. */
export const packLook = (look: Uint8Array) => `\\x${deflateRawSync(look, { level: 9 }).toString("hex")}`;
export function unpackLook(hex: string): Uint8Array {
  try { return inflateRawSync(Buffer.from(hex.replace(/^\\x/, ""), "hex"), { maxOutputLength: W * H }); } catch { return new Uint8Array(); }
}
