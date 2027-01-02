import { useTranslations } from 'next-intl';

import type { TripCreationData } from '../domain/wizard-data';

/** The name of a city, or "Stad 2" while none is chosen. */
export function useCityName(trip: TripCreationData): (index: number) => string {
  const translate = useTranslations('trips.create.stays');
  return (index) => trip.cities[index]?.city || translate('cityNumber', { number: index + 1 });
}
