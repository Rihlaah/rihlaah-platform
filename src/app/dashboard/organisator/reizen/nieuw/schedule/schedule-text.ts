import { useTranslations } from 'next-intl';

import { useLeftToRight } from '@/hooks/useMoney';

import type { ScheduleText } from '../domain/schedule';

/** "Van Medina naar Mekka": what happens on a row of the schedule. */
export function useScheduleText(): (text: ScheduleText) => string {
  const translate = useTranslations('trips.create.schedule.texts');
  const isolate = useLeftToRight();
  return (text) => {
    if (text.key === 'between') {
      return translate('between', { from: isolate(text.from), to: isolate(text.to) });
    }
    const place = isolate(text.place);
    return text.key === 'departure'
      ? translate('departure', { place, flightNumber: isolate(text.flightNumber) })
      : translate(text.key, { place });
  };
}
