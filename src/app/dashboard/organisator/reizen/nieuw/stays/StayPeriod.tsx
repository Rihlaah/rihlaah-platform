import { useTranslations } from 'next-intl';

import { useDayLabel } from '../hooks/use-day-label';

import type { CityStay } from '../domain/wizard-data';

/**
 * "za 16 jan tot wo 20 jan". A later city starts on the previous check-out; it says so when the
 * guests only arrive the next day (card #854). For the first city the checkbox says that.
 */
export function StayPeriod({ stay, isFirst }: { stay: CityStay; isFirst: boolean }) {
  const translate = useTranslations('trips.create.stays');
  const dayLabel = useDayLabel();
  const { first_night_date: firstNight, check_in_date: arrival } = stay;
  if (!firstNight || stay.nights <= 0) {
    return null;
  }
  const arrivesLater = !isFirst && Boolean(arrival) && arrival !== firstNight;
  return (
    <div className="text-gray-600 sm:text-end">
      <p>
        {translate('period', { from: dayLabel(firstNight), until: dayLabel(stay.check_out_date) })}
      </p>
      {arrivesLater && (
        <p className="text-sm">
          {translate('following', { day: dayLabel(firstNight), arrival: dayLabel(arrival) })}
        </p>
      )}
    </div>
  );
}
