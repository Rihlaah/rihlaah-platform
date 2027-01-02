import { useTranslations } from 'next-intl';

import { formatList } from '@/lib/i18n/format';
import { useAppLocale } from '@/hooks/useAppLocale';

import { ChoiceCard } from '../ui/ChoiceCard';
import { LINK_BUTTON } from '../ui/styles';

import type { useCopyableTrips } from '../hooks/use-trip-copy';
import type { CopyableTrip } from '@/lib/repositories/new-trip-repository';

interface CopyableTripListProps {
  trips: ReturnType<typeof useCopyableTrips>;
  chosenId: string | undefined;
  onChoose: (tripId: string) => void;
}

function TripChoice({
  trip,
  ...choice
}: {
  trip: CopyableTrip;
  checked: boolean;
  onChange: () => void;
}) {
  const translate = useTranslations('trips.create.start');
  const locale = useAppLocale();
  const cities = [...new Set(trip.cities)];
  return (
    <ChoiceCard name="copy-trip" {...choice}>
      <span className="block font-bold">{trip.trip_name}</span>
      <span className="mt-0.5 block text-sm text-gray-600">
        {translate('tripLine', {
          cities: cities.length > 0 ? formatList(cities, locale) : translate('noCities'),
          flights: trip.flightCount,
        })}
      </span>
    </ChoiceCard>
  );
}

export function CopyableTripList({ trips, chosenId, onChoose }: CopyableTripListProps) {
  const translate = useTranslations('trips.create.start');
  if (trips.isError) {
    return (
      <p role="alert" className="text-gray-900">
        {translate('tripsFailed')}{' '}
        <button type="button" onClick={() => void trips.refetch()} className={LINK_BUTTON}>
          {translate('retry')}
        </button>
      </p>
    );
  }
  if (!trips.data?.length) {
    return (
      <p className="text-gray-600">{translate(trips.isPending ? 'loadingTrips' : 'noTrips')}</p>
    );
  }
  return (
    <fieldset className="space-y-3.5">
      <legend className="sr-only">{translate('copyTrips')}</legend>
      {trips.data.map((trip) => (
        <TripChoice
          key={trip.id}
          trip={trip}
          checked={trip.id === chosenId}
          onChange={() => onChoose(trip.id)}
        />
      ))}
    </fieldset>
  );
}
