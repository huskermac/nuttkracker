/**
 * Shared Sentry settings for the web app (server, edge, browser) and the worker.
 *
 * Sentry stays off until NEXT_PUBLIC_SENTRY_DSN is set, so local runs, CI and
 * any environment without a DSN send nothing. The DSN is not a secret: it only
 * lets a client submit events, which is why the browser bundle can carry it.
 *
 * Privacy: this app holds household financial data, so we never send personal
 * data (sendDefaultPii false), never record session replays, and strip request
 * bodies, cookies and query strings before an event leaves the server.
 */
import type { ErrorEvent } from "@sentry/core";

export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

export const SENTRY_ENVIRONMENT =
  process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ||
  process.env.RAILWAY_ENVIRONMENT_NAME ||
  process.env.NODE_ENV;

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;
    if (event.request.headers) {
      const { "user-agent": ua } = event.request.headers;
      event.request.headers = ua ? { "user-agent": ua } : {};
    }
    if (event.request.url) event.request.url = event.request.url.split("?")[0];
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  return event;
}

export const baseSentryOptions = {
  dsn: SENTRY_DSN,
  enabled: Boolean(SENTRY_DSN),
  environment: SENTRY_ENVIRONMENT,
  sendDefaultPii: false,
  tracesSampleRate: 0.1,
  beforeSend: scrubEvent,
};
