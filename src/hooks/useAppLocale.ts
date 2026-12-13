'use client';

import { useLocale } from 'next-intl';

import { type EnabledLocale, toEnabledLocale } from '@/lib/i18n/locale-registry';

/** Card #703: the active app locale ("nl", "en", "ar") in a client component. */
export function useAppLocale(): EnabledLocale {
  return toEnabledLocale(useLocale());
}
