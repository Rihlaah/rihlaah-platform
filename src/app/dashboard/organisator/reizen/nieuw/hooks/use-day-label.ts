import { formatDateOnly } from '@/lib/utils/time-zone/date-only';
import { useAppLocale } from '@/hooks/useAppLocale';

const WEEKDAY: Intl.DateTimeFormatOptions = { weekday: 'short' };
const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };

/** "za 16 jan" for a calendar day, '' for an unknown one. */
export function useDayLabel(): (date: string) => string {
  const locale = useAppLocale();
  return (date) => {
    const parts = [WEEKDAY, DAY].map((options) => formatDateOnly(date, options, locale));
    return parts.filter(Boolean).join(' ').replace(/\./g, '');
  };
}
