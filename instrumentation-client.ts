import * as Sentry from '@sentry/nextjs';

import { releaseName } from '@/lib/observability/deploy-environment';
import { isForeignScriptError } from '@/lib/observability/foreign-script-error';
import {
  browserDeployEnvironment,
  currentPosthogReplayUrl,
  initPosthog,
} from '@/lib/observability/posthog/posthog-client';
import { attachPosthogReplay } from '@/lib/observability/posthog/sentry-replay-link';
import {
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from '@/lib/observability/scrub-activation-token';

import type { ErrorEvent } from '@sentry/nextjs';

/**
 * Browser Sentry bootstrap (card #156). A silent no-op when
 * NEXT_PUBLIC_SENTRY_DSN is unset — local dev and CI stay completely
 * unaffected. No Sentry session replay, no performance tracing: error capture
 * only. The replay lives in PostHog (card #667); each event links to it.
 */
const TRACES_SAMPLE_RATE = 0;
const REPLAY_SAMPLE_RATE = 0;

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Card #667: PostHog session replay and exception capture. A no-op without
// NEXT_PUBLIC_POSTHOG_KEY and outside staging/production builds.
initPosthog();

function prepareSentryEvent(event: ErrorEvent): ErrorEvent | null {
  if (isForeignScriptError(event)) {
    return null;
  }
  return attachPosthogReplay(scrubSentryEvent(event), currentPosthogReplayUrl());
}

if (dsn) {
  Sentry.init({
    dsn,
    environment: browserDeployEnvironment(),
    release: releaseName(process.env.NEXT_PUBLIC_APP_VERSION, process.env.NEXT_PUBLIC_APP_BUILD),
    tracesSampleRate: TRACES_SAMPLE_RATE,
    replaysSessionSampleRate: REPLAY_SAMPLE_RATE,
    replaysOnErrorSampleRate: REPLAY_SAMPLE_RATE,
    beforeSend: prepareSentryEvent,
    beforeBreadcrumb: scrubSentryBreadcrumb,
  });
}
