import * as Sentry from "@sentry/react-native";
import { scrubText } from "@shared/scrub";
import { CONFIG } from "./config";

/**
 * Error alerts to the same Sentry project as the website, tagged mobile-beta or
 * mobile-live. Off unless the build has a DSN. Only errors, no screen recordings,
 * and nothing personal: no user, IP, numbers, emails, UPI IDs or UTRs.
 */
export const SENTRY_ON = !!CONFIG.sentryDsn;

export function initSentry() {
  if (!SENTRY_ON) return;
  Sentry.init({
    dsn: CONFIG.sentryDsn,
    environment: `mobile-${CONFIG.variant}`,
    release: `cricsplit-mobile@${CONFIG.version}`,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    attachScreenshot: false,
    attachViewHierarchy: false,
    beforeSend(event) {
      delete event.user;
      if (event.message) event.message = scrubText(event.message);
      for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = scrubText(ex.value);
      for (const b of event.breadcrumbs ?? []) if (b.message) b.message = scrubText(b.message);
      return event;
    },
    beforeBreadcrumb(b) {
      // Network breadcrumbs carry addresses with ids in them; leave them out.
      return b.category === "fetch" || b.category === "xhr" ? null : b;
    },
  });
}

export { Sentry };
