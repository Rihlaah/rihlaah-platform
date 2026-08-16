'use client';

import { useEffect } from 'react';

import * as Sentry from '@sentry/nextjs';

// Root-level error boundary (card #156). Catches errors thrown in the root
// layout itself, which no per-segment error.tsx can reach. Reports to
// Sentry — a silent no-op when SENTRY_DSN is unset (src/instrumentation.ts).
export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
          <h2 className="text-lg font-semibold text-gray-900">Er is iets misgegaan</h2>
          <p className="max-w-md text-sm text-gray-600">
            Er is een onverwachte fout opgetreden. Probeer de pagina opnieuw te laden.
          </p>
        </div>
      </body>
    </html>
  );
}
