import "server-only";
import { after } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { scrubText } from "@shared/scrub";

/**
 * A message about something that went wrong on the server and was handled (a refused login code, a
 * failed upload). Written to the Vercel logs, which the free plan keeps for about an hour, and to
 * Sentry's Logs, which keep it 30 days. Not an error alert: it never sends an email.
 *
 * Mask numbers before calling (maskPhone; Sentry doesn't get the masked number either). Whatever still slips through (a full number, an email, a
 * UPI ID, a UTR, say inside another service's error text) is hidden here, and once more in
 * scrubLog just before it leaves for Sentry.
 */
export function serverLog(message: string) {
  const text = scrubText(message);
  console.error(text);
  Sentry.logger.error(text);
  try {
    // Sentry sends logs in batches; Vercel can freeze the server as soon as the answer is out, so
    // send now, after the answer (never slows the player down).
    after(async () => { await Sentry.flush(2_000); });
  } catch {
    // Not inside a request (tests, server start): the batch goes out by itself.
  }
}
