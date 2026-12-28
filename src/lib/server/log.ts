import "server-only";
import { after } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { scrubText } from "@shared/scrub";

/** Where in the app it happened. Sentry -> Logs can filter by it: `area:login`. */
export type LogArea = "login" | "whatsapp" | "reminders" | "uploads" | "database" | "app-api" | "health";

export interface LogLabels {
  area: LogArea;
  /** "warn": refused or slowed on purpose, or something that puts itself right. "error" (the usual): it should have worked. */
  level?: "warn" | "error";
  /** More labels, e.g. the database function and its error code. Never a name, an amount, an ID or anything typed. */
  [label: string]: string | number | undefined;
}

/**
 * A message about something that went wrong on the server and was handled (a refused login code, a
 * failed upload). Written to the Vercel logs, which the free plan keeps for about an hour, and to
 * Sentry's Logs, which keep it 30 days. Not an error alert: it never sends an email.
 *
 * Mask numbers before calling (maskPhone; Sentry doesn't get the masked number either). Whatever still slips through (a full number, an email, a
 * UPI ID, a UTR, say inside another service's error text) is hidden here, and once more in
 * scrubLog just before it leaves for Sentry.
 *
 * Structured (owner, 28 Dec 2026): in Vercel one line of JSON, in Sentry the same labels to filter and count by.
 */
export function serverLog(message: string, { level = "error", ...labels }: LogLabels) {
  const text = scrubText(message);
  const clean = Object.fromEntries(Object.entries(labels).filter(([, v]) => v !== undefined)
    .map(([k, v]) => [k, typeof v === "string" ? scrubText(v) : v]));
  console[level](JSON.stringify({ level, message: text, ...clean }));
  Sentry.logger[level](text, clean);
  try {
    // Sentry sends logs in batches; Vercel can freeze the server as soon as the answer is out, so
    // send now, after the answer (never slows the player down).
    after(async () => { await Sentry.flush(2_000); });
  } catch {
    // Not inside a request (tests, server start): the batch goes out by itself.
  }
}
