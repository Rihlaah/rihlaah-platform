'use client';

import { useTranslations } from 'next-intl';

import { localizeExportText } from '@/lib/exports/export-text';

/** Card #703: `translate` reads `bookings.exports`; `localize` shows a known Dutch sentence in the active language. */
export function useExportText() {
  const translate = useTranslations('bookings.exports');
  return { translate, localize: (text: string) => localizeExportText(text, translate) };
}
