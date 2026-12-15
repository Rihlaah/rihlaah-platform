'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

import * as Sentry from '@sentry/nextjs';

/**
 * Shared fallback UI for dashboard segment error boundaries (card #156).
 * Reports the error to Sentry (a silent no-op when SENTRY_DSN is unset —
 * see src/instrumentation.ts) before rendering a generic Dutch retry prompt.
 */

interface DashboardErrorFallbackProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export function DashboardErrorFallback({ error, reset }: DashboardErrorFallbackProps) {
  const translate = useTranslations('common');
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-8 text-center">
      <h2 className="text-lg font-semibold text-gray-900">{translate('errors.title')}</h2>
      <p className="max-w-md text-sm text-gray-600">{translate('errors.reloadOrSupport')}</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
      >
        {translate('actions.retry')}
      </button>
    </div>
  );
}
