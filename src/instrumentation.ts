import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/error-reporting";

/** Server-side error alerts (pages, server actions, the middleware). Off unless the Sentry key is set. */
export function register() {
  // Vercel picks the exact Node release itself, so write it in the logs at each server start
  // (how to check a Node security fix is really in use, e.g. CVE-2026-143945 needs 26.15.1+).
  if (process.env.NEXT_RUNTIME === "nodejs") console.info(`node-version ${process.version}`);
  if (sentryOptions.enabled) Sentry.init(sentryOptions);
}

export const onRequestError = Sentry.captureRequestError;
