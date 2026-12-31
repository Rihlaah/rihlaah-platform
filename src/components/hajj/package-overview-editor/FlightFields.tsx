'use client';

import { useTranslations } from 'next-intl';

import { errorsBelow } from '@/lib/utils/field-errors';
import { airlineOptions, withPlaceholderOption } from '@/lib/utils/flight-options';
import { HajjSelectField, HajjTextField } from '@/components/hajj/seasons/HajjFormField';

import FlightLegFields from './FlightLegFields';
import FlightPriceFields from './FlightPriceFields';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { OverviewCatalog } from '@/hooks/useOverviewCatalog';
import type { OverviewFlightValues } from '@/lib/services/hajj-overview-editor/overview-form-values';
import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';

interface FlightFieldsProps {
  id: string;
  flight: OverviewFlightValues;
  catalog: OverviewCatalog;
  roomTypes: HajjRoomType[];
  errors: HajjFieldErrors;
  onChange: (patch: Partial<OverviewFlightValues>) => void;
}

function AirlineFields({ id, flight, catalog, errors, onChange }: FlightFieldsProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.flights');
  const current = { id: flight.airlineId, label: flight.airlineName };
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <HajjSelectField
        id={`${id}-airline`}
        label={translate('airline')}
        value={flight.airlineId}
        errors={errors.airlineId}
        options={withPlaceholderOption(
          airlineOptions(catalog.airlines, current),
          translate('chooseAirline'),
        )}
        onChange={(airlineId) => onChange({ airlineId })}
      />
      <HajjTextField
        id={`${id}-price`}
        inputMode="decimal"
        label={translate('flightPrice')}
        help={translate('flightPriceHelp')}
        value={flight.flightPrice}
        errors={errors.flightPrice}
        onChange={(flightPrice) => onChange({ flightPrice })}
      />
    </div>
  );
}

function Legs({ id, flight, catalog, errors, onChange }: FlightFieldsProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.flights');
  return (
    <>
      <FlightLegFields
        id={`${id}-outbound`}
        legend={translate('outbound')}
        leg={flight.outbound}
        airports={catalog.airports}
        errors={errorsBelow(errors, 'outbound')}
        onChange={(patch) => onChange({ outbound: { ...flight.outbound, ...patch } })}
      />
      <FlightLegFields
        id={`${id}-return`}
        legend={translate('return')}
        leg={flight.return}
        airports={catalog.airports}
        errors={errorsBelow(errors, 'return')}
        onChange={(patch) => onChange({ return: { ...flight.return, ...patch } })}
      />
    </>
  );
}

export default function FlightFields(props: FlightFieldsProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.flights');
  const { id, flight, roomTypes, errors, onChange } = props;
  return (
    <div className="flex flex-col gap-4">
      <AirlineFields {...props} />
      <FlightPriceFields
        id={id}
        prices={flight.prices}
        roomTypes={roomTypes}
        errors={errorsBelow(errors, 'prices')}
        onChange={(prices) => onChange({ prices })}
      />
      <Legs {...props} />
      <HajjTextField
        id={`${id}-note`}
        label={translate('note')}
        help={translate('noteHelp')}
        value={flight.note}
        errors={errors.note}
        onChange={(note) => onChange({ note })}
      />
    </div>
  );
}
