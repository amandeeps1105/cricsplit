import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies a Standard Webhooks signature (https://www.standardwebhooks.com),
 * which is how Supabase Auth signs its hook calls.
 *
 *   signed content = "<webhook-id>.<webhook-timestamp>.<raw body>"
 *   signature      = base64(HMAC-SHA256(secret, signed content))
 *   header         = "v1,<signature>" (several may be space-separated)
 *
 * The secret looks like "v1,whsec_<base64>".
 */

const TOLERANCE_SECONDS = 5 * 60;

export class WebhookVerificationError extends Error {}

export function verifyWebhook(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): void {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) throw new WebhookVerificationError("Missing signature headers");

  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > TOLERANCE_SECONDS) {
    throw new WebhookVerificationError("Timestamp outside the allowed window");
  }

  const key = Buffer.from(secret.replace(/^v1,/, "").replace(/^whsec_/, ""), "base64");
  if (key.length === 0) throw new WebhookVerificationError("Hook secret is not configured correctly");

  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest();

  const match = signature
    .split(" ")
    .map((part) => part.split(","))
    .some(([version, value]) => {
      if (version !== "v1" || !value) return false;
      const given = Buffer.from(value, "base64");
      return given.length === expected.length && timingSafeEqual(given, expected);
    });

  if (!match) throw new WebhookVerificationError("Signature does not match");
}

/** Signs a payload the same way (used by tests). */
export function signWebhook(rawBody: string, id: string, timestamp: number, secret: string): string {
  const key = Buffer.from(secret.replace(/^v1,/, "").replace(/^whsec_/, ""), "base64");
  return "v1," + createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest("base64");
}
