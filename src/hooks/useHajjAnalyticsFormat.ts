'use client';

import { useTranslations } from 'next-intl';

import { formatCount, formatDay, formatPercent } from '@/lib/utils/hajj-analytics-format';
import { useAppLocale } from '@/hooks/useAppLocale';

// Card #703: the number, percentage, date and visitor texts of the analytics page in the
// viewer's language.
export function useHajjAnalyticsFormat() {
  const locale = useAppLocale();
  const translate = useTranslations('hajj.analytics');
  return {
    count: (value: number) => formatCount(value, locale),
    percent: (value: number) => formatPercent(value, locale),
    day: (value: string) => formatDay(value, locale),
    visitors: (value: number) =>
      translate('visitors', { count: value, formatted: formatCount(value, locale) }),
  };
}
