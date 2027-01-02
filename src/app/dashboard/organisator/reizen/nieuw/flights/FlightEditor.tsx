import { useTranslations } from 'next-intl';

import { airlineOptions, withPlaceholderOption } from '@/lib/utils/flight-options';
import { useActiveAirlines } from '@/hooks/queries/useReferenceData';

import { journeyOf, tripDateOf, withFollowingSegmentDates } from '../domain/flight-journey';
import { withJourney, withNumbersOfJourney } from '../domain/flight-lookup';
import { DateField } from '../ui/DateField';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';
import { FIELD } from '../ui/styles';
import { AirportFields } from './AirportFields';

import type { Direction, TripCreationData } from '../domain/wizard-data';
import type { UpdateTrip } from '../hooks/use-trip-wizard';
import type { FlightSegmentData } from '@/lib/types';

interface FlightEditorProps {
  direction: Direction;
  index: number;
  data: TripCreationData;
  update: UpdateTrip;
}

function withSegmentPatch(
  trip: TripCreationData,
  { direction, index }: Pick<FlightEditorProps, 'direction' | 'index'>,
  patch: Partial<FlightSegmentData>,
): TripCreationData {
  const before = journeyOf(trip, direction);
  const after = before.map((segment, position) =>
    position === index ? { ...segment, ...patch } : segment,
  );
  const followed = withFollowingSegmentDates(before, after, tripDateOf(trip, direction));
  const edited = withJourney(trip, direction, followed);
  return 'flight_number' in patch ? withNumbersOfJourney(edited, direction) : edited;
}

/** Every field of a flight, for what the lookup did not find or got wrong. */
export function FlightEditor({ direction, index, data, update }: FlightEditorProps) {
  const translate = useTranslations('trips.create.flights');
  const { data: airlines = [], isLoading } = useActiveAirlines();
  const segment = journeyOf(data, direction)[index];
  const date = segment.flight_date || tripDateOf(data, direction);
  const change = (patch: Partial<FlightSegmentData>) =>
    update((trip) => withSegmentPatch(trip, { direction, index }, patch));
  const changeAirline = (airlineId: string) => {
    const airline = airlines.find((candidate) => candidate.id === airlineId);
    change({ airline_id: airlineId, airline: airline?.name ?? '' });
  };
  const current = { id: segment.airline_id, label: segment.airline };

  return (
    <div className="mt-4 grid gap-4 border-t border-gray-200 pt-4 sm:grid-cols-2">
      <Field label={translate('flightNumber')}>
        {(ids) => (
          <input
            {...ids}
            type="text"
            dir="ltr"
            value={segment.flight_number}
            onChange={(event) => change({ flight_number: event.target.value })}
            className={`${FIELD} rtl:text-right`}
          />
        )}
      </Field>
      <SelectField
        label={translate('airline')}
        value={segment.airline_id}
        disabled={isLoading}
        options={withPlaceholderOption(
          airlineOptions(airlines, current),
          translate(isLoading ? 'loading' : 'selectAirline'),
        )}
        onChange={changeAirline}
      />
      <DateField
        label={translate('date')}
        value={date}
        onChange={(day) => change({ flight_date: day })}
      />
      <div className="hidden sm:block" />
      <AirportFields end="departure" segment={segment} date={date} onChange={change} />
      <AirportFields end="arrival" segment={segment} date={date} onChange={change} />
    </div>
  );
}
