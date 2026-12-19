import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@/lib/sentry-options";

// No replayIntegration: session replay would record screens full of bills and balances.
Sentry.init(baseSentryOptions);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
