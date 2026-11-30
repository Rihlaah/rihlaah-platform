import * as Sentry from '@sentry/nextjs';

import {
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from '@/lib/observability/scrub-activation-token';

/**
 * Server/edge Sentry bootstrap (card #156). A silent no-op when SENTRY_DSN
 * is unset — local dev and CI stay completely unaffected. No source-map
 * upload wiring and no tunnel route: this only calls the runtime SDK.
 */
const TRACES_SAMPLE_RATE = 0;

export async function register(): Promise<void> {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) {
    return;
  }

  if (process.env.NEXT_RUNTIME === 'nodejs' || process.env.NEXT_RUNTIME === 'edge') {
    Sentry.init({
      dsn,
      tracesSampleRate: TRACES_SAMPLE_RATE,
      beforeSend: scrubSentryEvent,
      beforeBreadcrumb: scrubSentryBreadcrumb,
    });
  }
}

export const onRequestError = Sentry.captureRequestError;
