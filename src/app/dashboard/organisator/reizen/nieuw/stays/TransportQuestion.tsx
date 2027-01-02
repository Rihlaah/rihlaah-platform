import { useTranslations } from 'next-intl';

import { withTransportChoice } from '../domain/schedule';
import { ChoiceCard } from '../ui/ChoiceCard';
import { useCityName } from './use-city-name';

import type { TransportMode, TripCreationData } from '../domain/wizard-data';
import type { UpdateTrip } from '../hooks/use-trip-wizard';

interface TransportQuestionProps {
  trip: TripCreationData;
  /** Position of the city the group leaves. */
  index: number;
  update: UpdateTrip;
}

/** Bus or train between two cities; the yellow frame stays until it is answered. */
export function TransportQuestion({ trip, index, update }: TransportQuestionProps) {
  const translate = useTranslations('trips.create.transport');
  const cityName = useCityName(trip);
  const chosen = trip.transportModes[index]?.mode;
  const choose = (mode: TransportMode['mode']) =>
    update((data) => withTransportChoice(data, index, mode));
  const choices = [
    { mode: 'bus' as const, label: translate('bus') },
    { mode: 'train' as const, label: translate('train') },
  ];
  return (
    <fieldset
      className={`rounded-xl px-4 pt-3 pb-5 sm:px-6 ${chosen ? 'border border-gray-200 bg-white' : 'border-2 border-yellow-500 bg-white'}`}
    >
      <legend className="px-2 font-bold text-gray-900">
        {translate('question', { from: cityName(index), to: cityName(index + 1) })}
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {choices.map(({ mode, label }) => (
          <ChoiceCard
            key={mode}
            name={`transport-${index}`}
            checked={chosen === mode}
            onChange={() => choose(mode)}
            className="text-center font-bold"
          >
            {label}
          </ChoiceCard>
        ))}
      </div>
    </fieldset>
  );
}
