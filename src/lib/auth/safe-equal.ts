import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compares two secrets in the same time whatever they hold, so a wrong guess
 * can't learn the real secret from how long the answer takes. Both sides are
 * hashed first, which also hides the secret's length.
 */
export function safeEqual(given: string | null | undefined, expected: string): boolean {
  const a = createHash("sha256").update(given ?? "").digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b) && expected.length > 0;
}
