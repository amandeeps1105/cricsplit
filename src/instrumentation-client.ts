import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/error-reporting";

// Browser error alerts. Off unless the Sentry key is set. No screen recordings, no tracking.
if (sentryOptions.enabled) Sentry.init(sentryOptions);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
