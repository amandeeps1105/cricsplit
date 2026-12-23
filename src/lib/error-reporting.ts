import type { ErrorEvent, Log } from "@sentry/nextjs";

/**
 * Error alerts (Sentry). Off unless NEXT_PUBLIC_SENTRY_DSN is set.
 * Only errors and the server's own messages (serverLog) are sent, never page views or screen recordings, and personal
 * details are stripped before anything leaves the app.
 */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

import { scrubText } from "@shared/scrub";

export { scrubText };

/** A team's join link is the key to asking to join it: error reports never carry one. */
const hideJoinCode = (url: string) => url.replace(/\/join\/[^/?#]+/, "/join/[code]");

/** A masked number (91******3210) still shows four digits; the Privacy notice says numbers are removed, so those go too. */
const hideAll = (text: string) => scrubText(text).replace(/\d{0,2}\*{3,}\d{0,4}/g, "[number]");

/** Remove anything personal: cookies, headers, the address's search part, the user, and numbers or IDs in messages. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.url) event.request.url = hideJoinCode(event.request.url.split("?")[0]);
  }
  if (event.message) event.message = hideAll(event.message);
  for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = hideAll(ex.value);
  for (const b of event.breadcrumbs ?? []) {
    if (b.message) b.message = hideAll(b.message);
    if (b.data?.url) b.data.url = hideJoinCode(String(b.data.url).split("?")[0]);
    if (b.data?.to) b.data.to = hideJoinCode(String(b.data.to).split("?")[0]);
    if (b.data?.from) b.data.from = hideJoinCode(String(b.data.from).split("?")[0]);
  }
  return event;
}

/** The same for log lines (serverLog): never who the person is, and numbers or IDs hidden in every text. */
export function scrubLog(log: Log): Log {
  const attributes: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(log.attributes ?? {})) {
    if (name.startsWith("user.")) continue;
    attributes[name] = typeof value === "string" ? hideAll(value) : value;
  }
  return { ...log, message: hideAll(String(log.message)), attributes };
}

export const sentryOptions = {
  dsn: SENTRY_DSN,
  enabled: Boolean(SENTRY_DSN) && process.env.NODE_ENV === "production",
  environment: process.env.NEXT_PUBLIC_APP_ENV === "beta" ? "beta" : "live",
  sendDefaultPii: false,
  tracesSampleRate: 0,
  beforeSend: scrubEvent,
  beforeSendLog: scrubLog,
};

/** The Sentry address the browser may send errors to (for the security rules). */
export function sentryOrigin(dsn = SENTRY_DSN) {
  try {
    return dsn ? new URL(dsn).origin : "";
  } catch {
    return "";
  }
}
