import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Error alerts (Sentry). Off unless NEXT_PUBLIC_SENTRY_DSN is set.
 * Only errors are sent, never page views or screen recordings, and personal
 * details are stripped before anything leaves the app.
 */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

const PHONE = /(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g;
const EMAIL = /[\w.+-]{1,64}@[\w.-]{1,255}/g; // also catches UPI IDs (name@bank); bounded so long text stays fast
const UTR = /\b\d{12}\b/g;

export function scrubText(text: string) {
  // Error text is never this long in practice; cutting it keeps scrubbing quick.
  const s = text.length > 4000 ? text.slice(0, 4000) + "…" : text;
  return s.replace(EMAIL, "[hidden]").replace(PHONE, "[number]").replace(UTR, "[utr]");
}

/** Remove anything personal: cookies, headers, the address's search part, the user, and numbers or IDs in messages. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.url) event.request.url = event.request.url.split("?")[0];
  }
  if (event.message) event.message = scrubText(event.message);
  for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = scrubText(ex.value);
  for (const b of event.breadcrumbs ?? []) {
    if (b.message) b.message = scrubText(b.message);
    if (b.data?.url) b.data.url = String(b.data.url).split("?")[0];
    if (b.data?.to) b.data.to = String(b.data.to).split("?")[0];
    if (b.data?.from) b.data.from = String(b.data.from).split("?")[0];
  }
  return event;
}

export const sentryOptions = {
  dsn: SENTRY_DSN,
  enabled: Boolean(SENTRY_DSN) && process.env.NODE_ENV === "production",
  environment: process.env.NEXT_PUBLIC_APP_ENV === "beta" ? "beta" : "live",
  sendDefaultPii: false,
  tracesSampleRate: 0,
  beforeSend: scrubEvent,
};

/** The Sentry address the browser may send errors to (for the security rules). */
export function sentryOrigin(dsn = SENTRY_DSN) {
  try {
    return dsn ? new URL(dsn).origin : "";
  } catch {
    return "";
  }
}
