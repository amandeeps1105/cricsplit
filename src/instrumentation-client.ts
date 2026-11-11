import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/error-reporting";

// Browser error alerts. Off unless the Sentry key is set. No screen recordings, no tracking.
// Reports go through our own address (/monitoring) so ad blockers don't drop them.
if (sentryOptions.enabled) Sentry.init({ ...sentryOptions, tunnel: "/monitoring" });

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
