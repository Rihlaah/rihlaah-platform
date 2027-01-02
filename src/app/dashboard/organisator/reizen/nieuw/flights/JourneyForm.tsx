import { useTranslations } from 'next-intl';

import { hasFlights, journeyOf, withDepartureDate } from '../domain/flight-journey';
import { withJourney } from '../domain/flight-lookup';
import { DateField } from '../ui/DateField';
import { Field } from '../ui/Field';
import { FIELD, OUTLINED_BUTTON } from '../ui/styles';

import type { Direction, TripCreationData } from '../domain/wizard-data';
import type { useJourneyLookup } from '../hooks/use-journey-lookup';
import type { UpdateTrip } from '../hooks/use-trip-wizard';

interface JourneyFormProps {
  direction: Direction;
  data: TripCreationData;
  update: UpdateTrip;
  lookup: ReturnType<typeof useJourneyLookup>;
}

function useLookupLabel({ direction, data, lookup }: JourneyFormProps): string {
  const translate = useTranslations('trips.create.flights');
  if (lookup.isFetching) {
    return translate('fetching');
  }
  return hasFlights(journeyOf(data, direction)) ? translate('fetchAgain') : translate('fetch');
}

/** The departure date and flight numbers of one direction. */
export function JourneyForm(props: JourneyFormProps) {
  const { direction, data, update, lookup } = props;
  const translate = useTranslations('trips.create.flights');
  const label = useLookupLabel(props);

  const changeDate = (date: string) =>
    update((trip) =>
      withJourney(trip, direction, withDepartureDate(journeyOf(trip, direction), date)),
    );
  const changeNumbers = (text: string) =>
    update((trip) => ({
      ...trip,
      flight_numbers: { ...trip.flight_numbers, [direction]: text },
    }));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void lookup.fetchJourney();
      }}
      className="grid items-end gap-4 md:grid-cols-[17fr_27.5fr_auto]"
    >
      <DateField
        label={translate('departureDate')}
        value={journeyOf(data, direction)[0]?.flight_date ?? ''}
        disabled={lookup.isFetching}
        onChange={changeDate}
      />
      <Field label={translate('numbers')}>
        {(ids) => (
          <input
            {...ids}
            type="text"
            dir="ltr"
            autoComplete="off"
            value={data.flight_numbers[direction]}
            disabled={lookup.isFetching}
            onChange={(event) => changeNumbers(event.target.value)}
            className={`${FIELD} rtl:text-right`}
          />
        )}
      </Field>
      <button type="submit" disabled={lookup.isBusy} className={OUTLINED_BUTTON}>
        {label}
      </button>
    </form>
  );
}
