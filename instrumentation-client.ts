import * as Sentry from '@sentry/nextjs';

import {
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from '@/lib/observability/scrub-activation-token';

/**
 * Browser Sentry bootstrap (card #156). A silent no-op when
 * NEXT_PUBLIC_SENTRY_DSN is unset — local dev and CI stay completely
 * unaffected. No session replay, no performance tracing: error capture only.
 */
const TRACES_SAMPLE_RATE = 0;
const REPLAY_SAMPLE_RATE = 0;

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: TRACES_SAMPLE_RATE,
    replaysSessionSampleRate: REPLAY_SAMPLE_RATE,
    replaysOnErrorSampleRate: REPLAY_SAMPLE_RATE,
    beforeSend: scrubSentryEvent,
    beforeBreadcrumb: scrubSentryBreadcrumb,
  });
}
