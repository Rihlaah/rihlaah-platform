'use client';

import { useEffect, useState } from 'react';
import { createTranslator } from 'next-intl';

import * as Sentry from '@sentry/nextjs';

import { detectBrowserLocale } from '@/lib/i18n/browser-locale';
import { DEFAULT_TIME_ZONE } from '@/lib/i18n/format';
import { directionOf, type EnabledLocale, FALLBACK_LOCALE } from '@/lib/i18n/locale-registry';
import arCommon from '@/lib/i18n/messages/ar/common.json';
import enCommon from '@/lib/i18n/messages/en/common.json';
import nlCommon from '@/lib/i18n/messages/nl/common.json';

// Root-level error boundary (card #156). Catches errors thrown in the root
// layout itself, which no per-segment error.tsx can reach. Reports to
// Sentry — a silent no-op when SENTRY_DSN is unset (src/instrumentation.ts).
// Card #703: it renders outside the i18n provider, so it reads the language
// itself and translates from the common catalogs, which are imported statically.

const COMMON_BY_LOCALE = { en: enCommon, nl: nlCommon, ar: arCommon };

function translatorFor(locale: EnabledLocale) {
  return createTranslator({
    locale,
    messages: { common: COMMON_BY_LOCALE[locale] },
    namespace: 'common.errors',
    timeZone: DEFAULT_TIME_ZONE,
  });
}

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [locale, setLocale] = useState<EnabledLocale>(FALLBACK_LOCALE);

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  useEffect(() => {
    setLocale(detectBrowserLocale());
  }, []);

  const translate = translatorFor(locale);
  return (
    <html lang={locale} dir={directionOf(locale)}>
      <body>
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
          <h2 className="text-lg font-semibold text-gray-900">{translate('title')}</h2>
          <p className="max-w-md text-sm text-gray-600">{translate('unexpected')}</p>
        </div>
      </body>
    </html>
  );
}
