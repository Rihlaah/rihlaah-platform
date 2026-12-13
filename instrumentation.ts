import * as Sentry from '@sentry/nextjs';

import { releaseName, resolveDeployEnvironment } from '@/lib/observability/deploy-environment';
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
      // Card #667: the same environment and release names as the browser.
      environment: resolveDeployEnvironment({
        vercelEnv: process.env.VERCEL_ENV,
        gitBranch: process.env.VERCEL_GIT_COMMIT_REF,
      }),
      release: releaseName(process.env.NEXT_PUBLIC_APP_VERSION, process.env.NEXT_PUBLIC_APP_BUILD),
      tracesSampleRate: TRACES_SAMPLE_RATE,
      beforeSend: scrubSentryEvent,
      beforeBreadcrumb: scrubSentryBreadcrumb,
    });
  }
}

export const onRequestError = Sentry.captureRequestError;
