import { useTranslations } from 'next-intl';

import { airportOptions, withPlaceholderOption } from '@/lib/utils/flight-options';
import FlightZoneField from '@/components/organizer/FlightZoneField';
import { useActiveAirports } from '@/hooks/queries/useReferenceData';

import { airportPatch } from '../domain/flight-lookup';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';
import { FIELD } from '../ui/styles';

import type { AirportEnd } from '../domain/flight-lookup';
import type { FlightSegmentData } from '@/lib/types';

interface AirportFieldsProps {
  end: AirportEnd;
  segment: FlightSegmentData;
  date: string;
  onChange: (patch: Partial<FlightSegmentData>) => void;
}

/** The airport of one end of a flight, its clock time and, when unknown, its time zone. */
export function AirportFields({ end, segment, date, onChange }: AirportFieldsProps) {
  const translate = useTranslations('trips.create.flights');
  const { data: airports = [], isLoading } = useActiveAirports();
  const airportId = segment[`${end}_airport_id`];
  const current = { id: airportId, label: segment[`${end}_airport`] };
  const isDeparture = end === 'departure';
  return (
    <div className="space-y-4">
      <SelectField
        label={isDeparture ? translate('departureAirport') : translate('arrivalAirport')}
        value={airportId}
        disabled={isLoading}
        options={withPlaceholderOption(
          airportOptions(airports, current),
          translate(isLoading ? 'loading' : 'selectAirport'),
        )}
        onChange={(chosenId) => onChange(airportPatch(end, chosenId, airports))}
      />
      <Field label={isDeparture ? translate('departureTime') : translate('arrivalTime')}>
        {(ids) => (
          <input
            {...ids}
            type="time"
            value={segment[`${end}_time`]}
            onChange={(event) => onChange({ [`${end}_time`]: event.target.value })}
            className={FIELD}
          />
        )}
      </Field>
      {airportId && (
        <FlightZoneField
          end={end}
          airportZone={airports.find((airport) => airport.id === airportId)?.time_zone}
          value={segment[`${end}_time_zone`] ?? ''}
          date={date}
          onChange={(zone) => onChange({ [`${end}_time_zone`]: zone })}
        />
      )}
    </div>
  );
}
