'use client';

import { useTranslations } from 'next-intl';

import { airportOptions, withPlaceholderOption } from '@/lib/utils/flight-options';
import { HajjSelectField, HajjTextField } from '@/components/hajj/seasons/HajjFormField';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { OverviewLegValues } from '@/lib/services/hajj-overview-editor/overview-form-values';
import type { Airport } from '@/lib/types';

// One way of a flight: from which airport at what time, to which one, and how many days later.

interface LegProps {
  id: string;
  legend: string;
  leg: OverviewLegValues;
  airports: Airport[];
  errors: HajjFieldErrors;
  onChange: (patch: Partial<OverviewLegValues>) => void;
}

const WAY_ENDS = {
  departure: { airportId: 'departureAirportId', label: 'departureAirportLabel' },
  arrival: { airportId: 'arrivalAirportId', label: 'arrivalAirportLabel' },
} as const;

function EndFields({ end, ...props }: LegProps & { end: keyof typeof WAY_ENDS }) {
  const translate = useTranslations('hajjSeasons.packages.overview.flights');
  const { airportId, label } = WAY_ENDS[end];
  const time = `${end}Time` as const;
  const current = { id: props.leg[airportId], label: props.leg[label] };
  const options = airportOptions(props.airports, current);
  return (
    <>
      <HajjSelectField
        id={`${props.id}-${end}-airport`}
        label={end === 'departure' ? translate('from') : translate('to')}
        value={props.leg[airportId]}
        errors={props.errors[airportId]}
        options={withPlaceholderOption(options, translate('noAirport'))}
        onChange={(value) => props.onChange({ [airportId]: value })}
      />
      <HajjTextField
        id={`${props.id}-${end}-time`}
        type="time"
        label={end === 'departure' ? translate('departureTime') : translate('arrivalTime')}
        value={props.leg[time]}
        errors={props.errors[time]}
        onChange={(value) => props.onChange({ [time]: value })}
      />
    </>
  );
}

export default function FlightLegFields(props: LegProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.flights');
  const days = [
    { value: '0', label: translate('sameDay') },
    { value: '1', label: translate('nextDay') },
    { value: '2', label: translate('twoDays') },
  ];
  return (
    <fieldset className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-semibold text-gray-900">{props.legend}</legend>
      <EndFields {...props} end="departure" />
      <EndFields {...props} end="arrival" />
      <HajjSelectField
        id={`${props.id}-day`}
        label={translate('dayOffset')}
        value={props.leg.arrivalDayOffset}
        errors={props.errors.arrivalDayOffset}
        options={days}
        onChange={(arrivalDayOffset) => props.onChange({ arrivalDayOffset })}
      />
    </fieldset>
  );
}
