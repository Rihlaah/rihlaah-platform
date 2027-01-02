import { Fragment } from 'react';
import { useTranslations } from 'next-intl';

import { withAddedCity } from '../domain/stays';
import { CityCard } from './CityCard';
import { NightsCard } from './NightsCard';
import { TransportQuestion } from './TransportQuestion';

import type { TripWizard } from '../hooks/use-trip-wizard';

/** Step 2: the nights over the cities, the hotels and the way in between (card #853). */
export function StaysStep({ wizard }: { wizard: TripWizard }) {
  const translate = useTranslations('trips.create.stays');
  const { trip, schedule, update } = wizard;
  return (
    <div className="space-y-5">
      <NightsCard trip={trip} settings={schedule} update={update} />
      {trip.cities.map((_, index) => (
        <Fragment key={index}>
          {index > 0 && <TransportQuestion trip={trip} index={index - 1} update={update} />}
          <CityCard trip={trip} index={index} update={update} />
        </Fragment>
      ))}
      <button
        type="button"
        onClick={() => update(withAddedCity)}
        className="w-full rounded-xl border border-dashed border-yellow-700 p-3.5 font-bold text-yellow-700 transition-colors hover:bg-yellow-50"
      >
        {translate('addCity')}
      </button>
    </div>
  );
}
