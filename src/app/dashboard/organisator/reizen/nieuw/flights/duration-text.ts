import { useTranslations } from 'next-intl';

import { MINUTES_PER_HOUR } from '@/lib/utils/time-zone/time-constants';

/** "2 uur en 15 minuten". */
export function useDurationText(): (totalMinutes: number) => string {
  const translate = useTranslations('trips.create.flights');
  return (totalMinutes) => {
    const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
    const minutes = totalMinutes % MINUTES_PER_HOUR;
    if (hours === 0) {
      return translate('minutes', { minutes });
    }
    return minutes === 0
      ? translate('hours', { hours })
      : translate('hoursAndMinutes', { hours, minutes });
  };
}
